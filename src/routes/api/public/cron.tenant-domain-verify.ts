import { createFileRoute } from "@tanstack/react-router";

/**
 * Cron: verify pending tenant_domains + reconcile the Redis edge allow-list.
 * Schedule with pg_cron every 5–15 minutes. Auth via `apikey: <publishable>`.
 */
export const Route = createFileRoute("/api/public/cron/tenant-domain-verify")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const expected = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY;
        const got =
          request.headers.get("apikey") ??
          request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
        if (!expected || got !== expected) return new Response("unauthorized", { status: 401 });
        try {
          const { verifyPendingTenantDomains } = await import(
            "@/lib/tenant-domain-verifier.server"
          );
          const results = await verifyPendingTenantDomains();
          return Response.json({ ok: true, checked: results.length, results });
        } catch (err) {
          return Response.json(
            { ok: false, error: (err as Error).message },
            { status: 500 },
          );
        }
      },
    },
  },
});
