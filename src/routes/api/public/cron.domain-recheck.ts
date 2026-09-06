import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { checkOrigin, forbidden } from "@/lib/csrf.server";
import { timingSafeEqual } from "node:crypto";
/**
 * Cron: recheck ALREADY-VERIFIED domains and revoke any whose verification
 * record has been removed from DNS. Schedule with pg_cron every 15–30 min.
 *
 * Auth: `x-cron-secret` / `Authorization: Bearer <CRON_SECRET>` — the
 * publishable key is NOT accepted (it ships in the client bundle).
 */
export const Route = createFileRoute("/api/public/cron/domain-recheck")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = checkOrigin(request, { allowNoOrigin: true });
        if (!origin.ok) return forbidden(origin.reason);
        const expected = process.env.CRON_SECRET;
        const got =
          request.headers.get("x-cron-secret") ??
          request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
          "";

        const expectedBuf = expected ? Buffer.from(expected) : Buffer.from("");
        const gotBuf = Buffer.from(got);

        const ok =
          !!expected &&
          gotBuf.length === expectedBuf.length &&
          timingSafeEqual(gotBuf, expectedBuf);
        if (!ok) return new Response("unauthorized", { status: 401 });
        try {
          const { recheckVerifiedDomains } = await import("@/lib/domain-health.server");
          const { collectDomainMetrics } = await import("@/lib/tenant-domain-metrics.server");
          const results = await recheckVerifiedDomains();
          const metrics = await collectDomainMetrics();
          return Response.json({ ok: true, ...results, metrics });
        } catch (err) {
          return Response.json({ ok: false, error: (err as Error).message }, { status: 500 });
        }
      },
    },
  },
});
