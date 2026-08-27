import { createFileRoute } from "@tanstack/react-router";
import { retiredDeveloperPlatformResponse } from "@/lib/developer-platform-retirement";

/** Phase 8: public API identity reads and mutations are retired. */
export const Route = createFileRoute("/api/v1/me")({
  server: {
    handlers: {
      GET: async () => retiredDeveloperPlatformResponse(),
      PATCH: async () => retiredDeveloperPlatformResponse(),
    },
  },
});
