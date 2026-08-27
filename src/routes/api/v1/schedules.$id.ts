import { createFileRoute } from "@tanstack/react-router";
import { retiredDeveloperPlatformResponse } from "@/lib/developer-platform-retirement";

/** Phase 8: public API schedule detail and mutation routes are retired. */
export const Route = createFileRoute("/api/v1/schedules/$id")({
  server: {
    handlers: {
      GET: async () => retiredDeveloperPlatformResponse(),
      PATCH: async () => retiredDeveloperPlatformResponse(),
      DELETE: async () => retiredDeveloperPlatformResponse(),
    },
  },
});
