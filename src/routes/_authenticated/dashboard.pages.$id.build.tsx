import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useEffect, useState } from "react";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireCapability } from "@/lib/require-capability.server";
import {
  saveGovernedPageDraft,
  transitionGovernedPage,
} from "@/lib/governed-page-publishing.functions";
import { publishGovernedPageBuilder } from "@/lib/builder-publish.server";
import { BuilderShell } from "@/components/builder/builder-shell";
import { buildInitialTree } from "@/components/builder/build-initial-tree";
import { usePermissions } from "@/hooks/use-permissions";
import type { TenantData } from "@/cms/renderer";
import type { Json } from "@/integrations/supabase/types";

// TODO.md steps 80–82 — the §U4 builder takeover for a governed page.
//
// Data flow (step 80): the loader returns the raw stored `blocks` blob; the
// client normalizes it into a typed BuilderTree (`buildInitialTree`) and the
// shell's save pipeline re-validates before every write. No component edits
// raw JSON. Saves/transitions delegate to the governed Phase D server fns
// (capability + rate limit + replay protection all inherited).

const BuilderContextInputSchema = z.object({ pageId: z.string().uuid() });

type BuilderContext = {
  page: {
    id: string;
    companyId: string;
    slug: string;
    title: string;
    status: string;
    operationVersion: number;
  };
  blocks: Json;
  seo: Json;
  tenant: TenantData;
};

const loadBuilderContext = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => BuilderContextInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: page, error: pageError } = await context.supabase
      .from("pages")
      .select("id, company_id, slug, title, status, operation_version")
      .eq("id", data.pageId)
      .single();
    if (pageError || !page) throw new Error("This page is not available in your workspace.");

    await requireCapability({
      supabase: context.supabase,
      userId: context.userId,
      companyId: page.company_id,
      capability: "pages.read",
    });

    const [versionRes, companyRes, servicesRes, staffRes, galleryRes] = await Promise.all([
      context.supabase
        .from("page_versions")
        .select("blocks, seo")
        .eq("page_id", data.pageId)
        .order("version_no", { ascending: false })
        .limit(1)
        .maybeSingle(),
      context.supabase
        .from("companies")
        .select("id, slug, name, accent_color")
        .eq("id", page.company_id)
        .maybeSingle(),
      context.supabase
        .from("services")
        .select("id, name, description, duration_minutes, price_cents")
        .eq("company_id", page.company_id)
        .eq("is_active", true)
        .order("sort_order")
        .limit(50),
      context.supabase
        .from("staff_members")
        .select("id, display_name, title, bio, avatar_url")
        .eq("company_id", page.company_id)
        .order("sort_order")
        .limit(50),
      context.supabase
        .from("gallery_items")
        .select("id, title, caption, image_url")
        .eq("company_id", page.company_id)
        .order("sort_order")
        .limit(50),
    ]);

    const ctx: BuilderContext = {
      page: {
        id: page.id,
        companyId: page.company_id,
        slug: page.slug,
        title: page.title,
        status: page.status,
        operationVersion: page.operation_version,
      },
      blocks: versionRes.data?.blocks ?? [],
      seo: versionRes.data?.seo ?? {},
      tenant: {
        company: companyRes.data ?? {
          id: page.company_id,
          slug: page.slug,
          name: page.title,
          accent_color: null,
        },
        services: servicesRes.data ?? [],
        staff: staffRes.data ?? [],
        gallery: galleryRes.data ?? [],
      },
    };
    return ctx;
  });

export const Route = createFileRoute("/_authenticated/dashboard/pages/$id/build")({
  head: () => ({
    meta: [{ title: "Builder | QUE" }, { name: "robots", content: "noindex, nofollow, noarchive" }],
  }),
  component: BuilderRoute,
});

function BuilderRoute() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const loadFn = useServerFn(loadBuilderContext);
  const saveFn = useServerFn(saveGovernedPageDraft);
  const transitionFn = useServerFn(transitionGovernedPage);
  const publishBuilderFn = useServerFn(publishGovernedPageBuilder);
  const { has } = usePermissions();
  const canEdit = has("pages.edit");
  const canPublish = has("pages.publish");

  const ctx = useQuery({
    queryKey: ["builder-page", id],
    queryFn: () => loadFn({ data: { pageId: id } }),
  });

  // Keep the latest operation_version for the governed save's optimistic
  // concurrency — refreshed whenever the context query revalidates.
  const [operationVersion, setOperationVersion] = useState<number | null>(null);
  useEffect(() => {
    if (ctx.data) setOperationVersion(ctx.data.page.operationVersion);
  }, [ctx.data]);

  const [transitionError, setTransitionError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async (payload: { blocks: unknown; seo: unknown; title: string }) => {
      if (operationVersion === null) throw new Error("Page version is still loading.");
      return saveFn({
        data: {
          pageId: id,
          expectedVersion: operationVersion,
          operationId: crypto.randomUUID(),
          title: payload.title,
          blocks: payload.blocks,
          seo: payload.seo,
        },
      });
    },
    onSuccess: (envelope) => {
      setOperationVersion(envelope.operation_version);
      void qc.invalidateQueries({ queryKey: ["my-pages"] });
    },
  });

  const transition = useMutation({
    mutationFn: async (command: "submit_for_review" | "publish_reviewed") => {
      if (operationVersion === null) throw new Error("Page version is still loading.");
      return transitionFn({
        data: {
          pageId: id,
          expectedVersion: operationVersion,
          operationId: crypto.randomUUID(),
          command,
        },
      });
    },
    onSuccess: () => {
      setTransitionError(null);
      void qc.invalidateQueries({ queryKey: ["builder-page", id] });
      void qc.invalidateQueries({ queryKey: ["my-pages"] });
    },
    onError: (e: Error) => setTransitionError(e.message),
  });

  if (ctx.isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-[60vh] items-center justify-center text-sm text-muted-foreground"
      >
        Loading builder…
      </div>
    );
  }
  if (ctx.error || !ctx.data) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-6 text-sm">
        <p className="font-medium text-destructive">The builder could not open this page.</p>
        <p className="mt-1 text-muted-foreground">{ctx.error?.message ?? "Unknown error."}</p>
      </div>
    );
  }

  const initial = buildInitialTree(ctx.data.blocks);
  if (!initial.ok) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-6 text-sm">
        <p className="font-medium text-destructive">This page's content failed validation.</p>
        <p className="mt-1 text-muted-foreground">{initial.detail}</p>
        <p className="mt-3 text-muted-foreground">
          The classic editor can still open it; the builder only accepts schema-valid content.
        </p>
      </div>
    );
  }

  const page = ctx.data.page;
  return (
    <>
      <BuilderShell
        page={{
          id: page.id,
          title: page.title,
          slug: page.slug,
          status: page.status,
          operationVersion: page.operationVersion,
        }}
        initialTree={initial.tree}
        previewHref={`/dashboard/pages/${page.id}/preview?company=${page.companyId}`}
        canEdit={canEdit}
        canPublish={canPublish}
        tenant={ctx.data.tenant}
        onSaveDraft={async (payload) => {
          await save.mutateAsync({
            blocks: payload.blocks,
            seo: payload.seo,
            title: payload.title,
          });
        }}
        onTransition={async (command) => {
          if (command === "publish_reviewed") {
            if (operationVersion === null) throw new Error("Page version is still loading.");
            try {
              const res = await publishBuilderFn({
                data: {
                  pageId: id,
                  expectedVersion: operationVersion,
                  operationId: crypto.randomUUID(),
                  title: page.title,
                  builderTree: initial.tree,
                  note: "Published from page builder",
                },
              });
              setOperationVersion(res.operation_version);
              setTransitionError(null);
              void qc.invalidateQueries({ queryKey: ["builder-page", id] });
              void qc.invalidateQueries({ queryKey: ["my-pages"] });
              return;
            } catch {
              // fallback to transition mutation
              await transition.mutateAsync(command);
              return;
            }
          }
          await transition.mutateAsync(command);
        }}
      />
      {transitionError && (
        <div
          role="alert"
          className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded border border-destructive/30 bg-background px-4 py-2 text-sm text-destructive shadow-lg"
        >
          {transitionError}
        </div>
      )}
    </>
  );
}
