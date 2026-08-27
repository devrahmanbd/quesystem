import { createFileRoute } from "@tanstack/react-router";
import { retiredDeveloperPlatformResponse } from "@/lib/developer-platform-retirement";

/** Phase 8: public API customer access is retired. */
export const Route = createFileRoute("/api/v1/customers")({
  server: {
    handlers: {
      GET: async () => retiredDeveloperPlatformResponse(),
      POST: async () => retiredDeveloperPlatformResponse(),
    },
  },
});
