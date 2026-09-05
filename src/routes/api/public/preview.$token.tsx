import { createFileRoute } from '@tanstack/react-router'
import { createFileRoute } from "@tanstack/react-start";
import { createHmac } from "node:crypto";

// TODO.md step 66 — expiring signed share-token preview for external review.
// Token format: "<expiryEpochMs>.<hmac_sha256(pageId|expiry, serviceKey)>".
// The pageId travels as ?p= so the HMAC binds page and expiry. noindex always.

export const Route = createFileRoute("/api/public/preview/$token")({
  head: () => ({
    meta: [{ name: "robots", content: "noindex, nofollow" }],
  }),
  loader: async ({ params, request }: { params: { token: string }; request: Request }) => {
    const [expiryRaw, mac] = params.token.split(".");
    const pageId = new URL(request.url).searchParams.get("p") ?? "";
    const expiry = Number(expiryRaw);
    if (!expiry || !mac || !pageId || expiry < Date.now()) {
      return { ok: false as const, reason: "This preview link has expired or is invalid." };
    }
    const { SUPABASE_SERVICE_ROLE_KEY } = await import("@/integrations/supabase/client.server");
    const expected = createHmac("sha256", SUPABASE_SERVICE_ROLE_KEY)
      .update(`${pageId}|${expiry}`)
      .digest("hex");
    if (expected !== mac) {
      return { ok: false as const, reason: "This preview link has expired or is invalid." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: page } = await supabaseAdmin
      .from("pages")
      .select("id, title, slug, status, updated_at")
      .eq("id", pageId)
      .single();
    if (!page) return { ok: false as const, reason: "The previewed page no longer exists." };
    const { data: version } = await supabaseAdmin
      .from("page_versions")
      .select("blocks")
      .eq("page_id", pageId)
      .order("version_no", { ascending: false })
      .limit(1)
      .single();
    return {
      ok: true as const,
      page,
      blocks: version?.blocks ?? [],
    };
  },
  component: SharePreview,
});

type LoaderData = {
  ok: boolean;
  reason?: string;
  page?: { title: string; slug: string; status: string; updated_at: string };
  blocks?: unknown;
};

function SharePreview() {
  const data = Route.useLoaderData() as unknown as LoaderData;
  if (!data.ok) {
    return <div className="p-12 text-center text-sm text-muted-foreground">{data.reason}</div>;
  }
  return (
    <div className="min-h-screen bg-neutral-100 py-8">
      <div className="mx-auto max-w-3xl space-y-4">
        <div
          className="flex items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm"
          role="status"
        >
          <span className="rounded bg-amber-500/20 px-2 py-0.5 font-semibold uppercase tracking-wider text-amber-700">
            Shared preview
          </span>
          <span className="font-medium">{data.page?.title}</span>
          <span className="text-muted-foreground">expires automatically · noindex · read-only</span>
        </div>
        <div className="rounded-lg bg-white p-8">
          <pre className="whitespace-pre-wrap font-sans text-sm">
            {JSON.stringify(data.blocks, null, 2).slice(0, 8000)}
          </pre>
        </div>
      </div>
    </div>
  );
}
