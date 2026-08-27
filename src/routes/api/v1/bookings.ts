import { createFileRoute } from "@tanstack/react-router";
import { retiredDeveloperPlatformResponse } from "@/lib/developer-platform-retirement";

/** Phase 8: public API booking reads and mutations are retired, never redirected. */
export const Route = createFileRoute("/api/v1/bookings")({
  server: {
    handlers: {
      GET: async () => retiredDeveloperPlatformResponse(),
      POST: async () => retiredDeveloperPlatformResponse(),
    },
  },
});
