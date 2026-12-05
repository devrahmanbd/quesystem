/** Map a schedule block to a decision run-sheet row (pure mapper). */
import type { DecisionRunSheetRow } from "@/lib/decision-deck";
import type { ScheduleBlock } from "@/lib/today-schedule";

export function scheduleBlockToBookingRow(block: ScheduleBlock): DecisionRunSheetRow {
  return {
    id: block.id,
    customerName: block.customerName,
    scheduledAt: block.startIso,
    status: block.status,
    operationVersion: block.operationVersion,
    serviceName: block.serviceName,
    durationMinutes: block.durationMinutes,
    staffDisplayName: block.staffDisplayName,
  };
}
