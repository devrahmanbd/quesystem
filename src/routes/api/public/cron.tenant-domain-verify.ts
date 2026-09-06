import { createFileRoute } from "@tanstack/react-router";
import { checkOrigin, forbidden } from "@/lib/csrf.server";
import { timingSafeEqual } from "node:crypto";

/**
 * Cron: verify pending tenant_domains + reconcile the Redis edge allow-list.
 * Schedule with pg_cron every 5–15 minutes. Auth via `apikey: <publishable>`.
 */
export const Route = createFileRoute("/api/public/cron/tenant-domain-verify")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = checkOrigin(request, { allowNoOrigin: true });
        if (!origin.ok) return forbidden(origin.reason);
        // Must be a dedicated secret: the publishable/anon key ships in the
        // client bundle, so it is NOT an authentication factor for cron.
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
          const { verifyPendingTenantDomains } =
            await import("@/lib/tenant-domain-verifier.server");
          const results = await verifyPendingTenantDomains();
          const { scheduleMissingCertRetries, drainAcmeRetryQueue } =
            await import("@/lib/acme-retry.server");
          const queued = await scheduleMissingCertRetries();
          const acme = await drainAcmeRetryQueue();
          const { collectDomainMetrics } = await import("@/lib/tenant-domain-metrics.server");
          const metrics = await collectDomainMetrics();
          if (metrics.drift && metrics.drift > 0) {
            const { captureServerError } = await import("@/lib/adapters/errors");
            await captureServerError({
              message: `TLS allow-list drift: ${metrics.drift} hostname(s)`,
              level: "warning",
              path: "/api/public/cron/tenant-domain-verify",
              context: { verified: metrics.verifiedCount, allowList: metrics.allowListSize },
            });
          }
          return Response.json({
            ok: true,
            checked: results.length,
            results,
            queued,
            acme,
            metrics,
          });
        } catch (err) {
          return Response.json({ ok: false, error: (err as Error).message }, { status: 500 });
        }
      },
    },
  },
});
