import { createFileRoute } from "@tanstack/react-router";

/**
 * Phase 6 does not collect embed analytics. This explicit retirement response
 * prevents caller-reported origin and anonymous event collection from reviving.
 */
export const Route = createFileRoute("/api/public/embed/analytics")({
  server: {
    handlers: {
      GET: async () =>
        Response.json(
          {
            code: "embed_analytics_not_enabled",
            message: "Embed analytics are not enabled for this publication system.",
          },
          {
            status: 410,
            headers: {
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff",
            },
          },
        ),
    },
  },
});
