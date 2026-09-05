import { createFileRoute } from '@tanstack/react-router'
import { createFileRoute } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireCapability } from "@/lib/require-capability.server";
import { BlockRenderer } from "@/cms/renderer";
import { createServerFn } from "@tanstack/react-start";

// TODO.md step 66 — draft preview inside the workspace shell.
// noindex is structural: this route must never enter a search index.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadPreview(context: any, companyId: string, pageId: string) {
  await requireCapability({
    supabase: context.supabase,
    userId: context.userId,
    companyId,
    capability: "pages.read",
  });
  const { data: page, error } = await context.supabase
    .from("pages")
    .select("id, company_id, slug, title, status, updated_at")
    .eq("id", pageId)
    .eq("company_id", companyId)
    .single();
  if (error) throw new Error("Preview not available for this page.");
  const { data: version } = await context.supabase
    .from("page_versions")
    .select("blocks")
    .eq("page_id", pageId)
    .order("version_no", { ascending: false })
    .limit(1)
    .single();
  const { data: company } = await context.supabase
    .from("companies")
    .select("slug, name")
    .eq("id", companyId)
    .single();
  return { page, blocks: version?.blocks ?? [], company: company ?? { slug: "", name: "" } };
}

const previewFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ companyId: z.string().uuid(), pageId: z.string().uuid() }).parse(d),
  )

  .handler(async ({ data, context }) => loadPreview(context, data.companyId, data.pageId));

export const Route = createFileRoute("/_authenticated/dashboard/pages/$id/preview")({
  head: () => ({
    meta: [{ title: "Draft preview | QUE" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: PreviewPage,
});

function PreviewPage() {
  const { id } = Route.useParams();
  const companyId = (Route.useSearch() as { company?: string }).company ?? "";
  const fn = useServerFn(previewFn);
  const preview = useQuery({
    queryKey: ["page-preview", id],
    queryFn: () => fn({ data: { companyId, pageId: id } }),
  });

  if (preview.isLoading) {
    return <p className="p-8 text-sm text-muted-foreground">Rendering preview…</p>;
  }
  if (preview.error instanceof Error) {
    return <div className="p-8 text-sm text-destructive">{preview.error.message}</div>;
  }

  const { page, blocks, company } = preview.data!;

  return (
    <div className="space-y-4">
      <div
        className="sticky top-0 z-40 flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm"
        role="status"
      >
        <span className="rounded bg-amber-500/20 px-2 py-0.5 font-semibold uppercase tracking-wider text-amber-700">
          Preview
        </span>
        <span className="font-medium">{page.title}</span>
        <span className="text-muted-foreground">
          Draft render — not published. noindex enforced.
        </span>
        <a
          href={`/dashboard/pages?open=${page.id}`}
          className="ml-auto rounded border border-border px-3 py-1 text-xs hover:bg-accent"
        >
          Back to editor
        </a>
      </div>
      <div className="rounded-lg border border-border bg-white p-6" data-preview-scope>
        <BlockRenderer
          blocks={blocks}
          tenant={{
            company: { slug: company.slug, name: company.name, accent_color: null },
            services: [],
            staff: [],
            gallery: [],
          }}
        />
      </div>
    </div>
  );
}
