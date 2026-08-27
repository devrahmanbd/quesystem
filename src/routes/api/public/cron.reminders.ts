import { createFileRoute } from "@tanstack/react-router";

/**
 * Phase 7 retirement boundary. This historical bearer-token endpoint combined
 * page publication, reminder planning, provider dispatch, and retries. It is
 * intentionally no-store and fail-closed until separately governed workers,
 * consent, provider truth, abuse limits, and recovery controls exist.
 */
export const Route = createFileRoute("/api/public/cron/reminders")({
  server: {
    handlers: {
      POST: async () =>
        new Response(
          JSON.stringify({
            error: "reminder_delivery_retired",
            message: "Outbound reminder delivery is not enabled.",
          }),
          {
            status: 410,
            headers: {
              "Cache-Control": "no-store",
              "Content-Type": "application/json; charset=utf-8",
            },
          },
        ),
    },
  },
});
