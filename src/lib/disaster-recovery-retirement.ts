/** Phase 9 design reminder: no backup, restore, drill, WAL, alert, or cron action is enabled. */

export const DISASTER_RECOVERY_OPERATION_RETIRED =
  "Disaster-recovery operations are retired in this release. The governed reliability console is read-only.";

export function retiredDisasterRecoveryResponse() {
  return new Response(DISASTER_RECOVERY_OPERATION_RETIRED, {
    status: 410,
    headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
  });
}

export function retiredDisasterRecoveryOperation(): never {
  const error = new Error(DISASTER_RECOVERY_OPERATION_RETIRED);
  (error as Error & { status?: number }).status = 410;
  throw error;
}
