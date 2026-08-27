import { createFileRoute } from "@tanstack/react-router";
import { retiredDeveloperPlatformResponse } from "@/lib/developer-platform-retirement";

/** Phase 8: public API webhook configuration and delivery are retired. */
export const Route = createFileRoute("/api/v1/webhooks")({
  server: {
    handlers: {
      GET: async () => retiredDeveloperPlatformResponse(),
      POST: async () => retiredDeveloperPlatformResponse(),
      PATCH: async () => retiredDeveloperPlatformResponse(),
      DELETE: async () => retiredDeveloperPlatformResponse(),
    },
  },
});
