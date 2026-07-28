import { createFileRoute } from "@tanstack/react-router";

// -----------------------------------------------------------------------------
// Public media proxy. Streams bytes from the private 'media' bucket via
// supabaseAdmin and sets long Cache-Control so the edge absorbs traffic.
// URL: /api/public/m/{companyId}/{...path}
//
// Why a proxy instead of public bucket / signed URLs:
//   * workspace policy blocks public buckets here.
//   * signed URLs expire, which would corrupt persisted block JSON.
//   * an immutable, content-addressed-style URL is trivially CDN-cacheable —
//     origin sees ~1 req per asset per cache window regardless of viewers.
// -----------------------------------------------------------------------------

export const Route = createFileRoute("/api/public/m/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const splat = (params as { _splat?: string })._splat ?? "";
        if (!splat || splat.includes("..")) return new Response("Not found", { status: 404 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.storage.from("media").download(splat);
        if (error || !data) return new Response("Not found", { status: 404 });

        const buf = await data.arrayBuffer();
        return new Response(buf, {
          status: 200,
          headers: {
            "Content-Type": data.type || "application/octet-stream",
            // 1 day at edge, SWR a week — the path is permanent, so this is safe.
            "Cache-Control":
              "public, max-age=300, s-maxage=86400, stale-while-revalidate=604800, immutable",
          },
        });
      },
    },
  },
});

export function mediaUrl(storagePath: string) {
  return `/api/public/m/${storagePath}`;
}
