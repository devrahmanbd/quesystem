/**
 * P3 schedule authority — the single TypeScript call site for the
 * `availability_slots_authoritative` database evaluator (TODO 8.1).
 *
 * The evaluator is the only code that composes hours, overrides, buffers,
 * capacity, time off, calendar busy blocks, and booking limits. Both the
 * public booking flow (`getAvailableSlots` in booking.functions.ts) and the
 * agent tool (`check_availability_slots` in action-tools.server.ts) call
 * this module, so slot discovery can never drift between surfaces.
 *
 * The client is intentionally untyped (`any`): callers pass either the
 * request-scoped Supabase client or the agent loop's client, and the
 * generated RPC types model the return as `Record<string, unknown>[]`.
 * The envelope mapping below is the contract both callers rely on.
 */
import type { AvailabilityEnvelope } from "./availability-contract";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export interface AuthoritativeSlotsQuery {
  companyId: string;
  serviceId: string;
  staffId: string;
  /** Company-local calendar day, YYYY-MM-DD. */
  date: string;
  partySize?: number;
  /**
   * Location scope (20261215120000): when set, only slots offered at
   * this location are returned; when omitted the evaluator derives
   * the effective location from staff/service assignment or the sole
   * company location, exactly as admission does.
   */
  locationId?: string | null;
}

export async function queryAuthoritativeSlots(
  supabase: SupabaseClient<Database>,
  query: AuthoritativeSlotsQuery,
): Promise<AvailabilityEnvelope> {
  const { data: slots, error } = await supabase.rpc(
    "availability_slots_authoritative" as never,
    {
      _company_id: query.companyId,
      _service_id: query.serviceId,
      _staff_id: query.staffId,
      _local_date: query.date,
      _party_size: query.partySize ?? 1,
      // _location_id is absent from the generated Args (stale types);
      // SQL takes `_location_id uuid DEFAULT NULL` (20261215120000).
      _location_id: query.locationId ?? null,
    } as never,
  );
  if (error) throw error;
  const rows = (slots ?? []) as { start_at: string; schedule_version: number | null }[];
  const scheduleVersion = rows[0]?.schedule_version ?? null;
  return {
    slots: rows.map((slot) => slot.start_at),
    scheduleVersion,
  };
}
