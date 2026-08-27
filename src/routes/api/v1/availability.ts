import { createFileRoute } from "@tanstack/react-router";
import { retiredDeveloperPlatformResponse } from "@/lib/developer-platform-retirement";

/** Phase 8: public API availability reads are retired until endpoint authority is approved. */
export const Route = createFileRoute("/api/v1/availability")({
  server: { handlers: { GET: async () => retiredDeveloperPlatformResponse() } },
});
