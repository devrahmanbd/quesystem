import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { recheckPendingDomainsWithAdmin } from "@/lib/domain.functions";
import { checkOrigin, forbidden } from "@/lib/csrf.server";
import { timingSafeEqual } from "node:crypto";

/**
 * Cron endpoint — re-checks DNS for every company whose custom domain is
 * still `pending`, up to a per-domain attempt cap. Schedule with pg_cron,
 * e.g. every 15 minutes.
 *
 * Auth: requires `apikey: <SUPABASE_ANON_KEY>` header, same pattern as the
 * other public cron routes in this project.
 */
export const Route = createFileRoute("/api/public/cron/domain-verify")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = checkOrigin(request, { allowNoOrigin: true });
        if (!origin.ok) return forbidden(origin.reason);
        const expected = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY;
        const got =
          request.headers.get("apikey") ??
          request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

        let isAuthorized = false;
        if (expected && got) {
          const expectedBuffer = Buffer.from(expected);
          const gotBuffer = Buffer.from(got);
          if (expectedBuffer.length === gotBuffer.length) {
            isAuthorized = timingSafeEqual(expectedBuffer, gotBuffer);
          }
        }

        if (!isAuthorized) {
          return new Response("unauthorized", { status: 401 });
        }
        try {
          const results = await recheckPendingDomainsWithAdmin();
          return Response.json({ ok: true, checked: results.length, results });
        } catch (err) {
          return Response.json({ ok: false, error: (err as Error).message }, { status: 500 });
        }
      },
    },
  },
});
