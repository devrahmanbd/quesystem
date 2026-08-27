import { createFileRoute } from "@tanstack/react-router";
import { retiredDeveloperPlatformResponse } from "@/lib/developer-platform-retirement";

/** Phase 8: cron delivery is deliberately retired; no authentication is evaluated. */
export const Route = createFileRoute("/api/public/cron/webhooks")({
  server: {
    handlers: {
      GET: async () => retiredDeveloperPlatformResponse(),
      POST: async () => retiredDeveloperPlatformResponse(),
    },
  },
});
