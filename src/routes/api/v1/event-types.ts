import { createFileRoute } from "@tanstack/react-router";
import { retiredDeveloperPlatformResponse } from "@/lib/developer-platform-retirement";

/** Phase 8: public API event-type access is retired. */
export const Route = createFileRoute("/api/v1/event-types")({
  server: {
    handlers: {
      GET: async () => retiredDeveloperPlatformResponse(),
      POST: async () => retiredDeveloperPlatformResponse(),
    },
  },
});
