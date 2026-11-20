// @ts-nocheck
/**
 * Phase 2.2 — confirm / release / waitlist sweep trigger.
 *
 * Same bearer-secret pattern as cron.workflows (NOTIFICATIONS_CRON_SECRET,
 * timingSafeEqual, 503 when unconfigured, 401 on a wrong secret). The
 * retired cron.reminders route is NOT resurrected — this is the live
 * trigger for the 2.2 lifecycle (release overdue bookings, expire stale
 * offers, offer freed slots, dispatch due reminders).
 */
import { createFileRoute } from "@tanstack/react-router";
import { checkOrigin, forbidden } from "@/lib/csrf.server";
import { timingSafeEqual } from "node:crypto";

export const Route = createFileRoute("/api/public/cron/confirm-release")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = checkOrigin(request, { allowNoOrigin: true });
        if (!origin.ok) return forbidden(origin.reason);
        const secret = process.env.NOTIFICATIONS_CRON_SECRET;
        if (!secret) return new Response("Cron not configured", { status: 503 });
        const got = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
        const expectedBuf = Buffer.from(secret);
        const gotBuf = Buffer.from(got);
        const ok =
          expectedBuf.byteLength === gotBuf.byteLength &&
          timingSafeEqual(gotBuf, expectedBuf);
        if (!ok) {
          return new Response("Unauthorized", { status: 401 });
        }
        const { runConfirmReleaseSweep } = await import("@/lib/confirm-release.server");
        const outcome = await runConfirmReleaseSweep();
        return Response.json({ ok: true, ...outcome });
      },
    },
  },
});
