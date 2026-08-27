import { createFileRoute } from "@tanstack/react-router";
import { retiredDisasterRecoveryResponse } from "@/lib/disaster-recovery-retirement";

export const Route = createFileRoute("/api/public/hooks/backup")({
  server: {
    handlers: {
      POST: async () => retiredDisasterRecoveryResponse(),
    },
  },
});
