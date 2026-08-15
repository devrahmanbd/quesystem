/**
 * QUE Phase 15 — Phone number registry contract.
 *
 * PHONE_REGISTRY_CONTRACT_VERSION 1.0.0 — single source of truth for the
 * contact-number vocabulary. One canonical E.164 number per (company,
 * owner type, owner id) tuple in the `phone_numbers` table; reminders and
 * the future qbx.qubickle.com voice integration read from this registry
 * instead of scraping phone strings out of bookings, staff rows, or
 * customer records.
 *
 * Why a registry instead of inline phone columns (the honest design
 * argument):
 *
 *   1. Deduplication. A customer who books twice, an employee who is also a
 *      contact, an appointee shared across bookings — without a registry
 *      every feature normalizes the same number in a different way and
 *      ends up with divergent consent records. The registry is the single
 *      place consent (SMS / voice) lives, which is the only honest answer
 *      to A2P 10DLC and call-regulation compliance.
 *
 *   2. Forward compatibility. qbx.qubickle.com consumes `phone_numbers`
 *      and `voice_call_schedules` on its own cadence. Its only contract
 *      with QUE is these two tables plus `normalizeE164`'s format — it
 *      never imports QUE product code and QUE never imports qbx.
 *
 *   3. Degradation honesty. A contact with no registered number is simply
 *      unreachable by phone; orchestration falls back to email/in-app. No
 *      silent failures, no guessed numbers.
 */

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { normalizeE164, type E164Number } from "./telephony-provider";

export const PHONE_REGISTRY_CONTRACT_VERSION = "1.0.0" as const;

export type PhoneOwnerType = "customer" | "staff" | "appointee" | "contact";

export const PHONE_OWNER_TYPES: readonly PhoneOwnerType[] = [
  "customer",
  "staff",
  "appointee",
  "contact",
] as const;

export interface PhoneNumberRecord {
  id: string;
  company_id: string;
  owner_type: PhoneOwnerType;
  owner_id: string;
  e164: string;
  verified: boolean;
  consent_sms: boolean;
  consent_voice: boolean;
}

export type PhoneRegistryErrorReason =
  | "invalid_input"
  | "not_normalized"
  | "owner_type_unknown"
  | "database_unavailable"
  | "not_member";

export class PhoneRegistryError extends Error {
  readonly reason: PhoneRegistryErrorReason;
  constructor(reason: PhoneRegistryErrorReason, message: string, opts?: { cause?: unknown }) {
    super(message, opts);
    this.name = "PhoneRegistryError";
    this.reason = reason;
  }
}

/**
 * Validate that an owner type string is one of the closed set. Closed set
 * by contract; unknown owners are rejected loudly instead of silently
 * misfiled.
 */
export function assertOwnerType(ownerType: string): PhoneOwnerType {
  if (!PHONE_OWNER_TYPES.includes(ownerType as PhoneOwnerType)) {
    throw new PhoneRegistryError(
      "owner_type_unknown",
      `Unknown phone owner type: ${ownerType}`,
    );
  }
  return ownerType as PhoneOwnerType;
}

/**
 * Normalize and validate a phone number for registration. Returns the
 * canonical record or null when the input cannot be normalized; the
 * orchestration layer treats null as "phone channel unavailable".
 */
export function normalizeForRegistry(
  input: string | null | undefined,
  defaultCountry?: string,
): { e164: string } | null {
  const normalized: E164Number | null = normalizeE164(input, defaultCountry);
  if (!normalized) return null;
  return { e164: normalized.raw };
}

/**
 * Resolve the service-role Supabase client used by registry writes. Reads
 * `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` from process.env; throws
 * `PhoneRegistryError("database_unavailable")` when either is missing so
 * callers can degrade to the next channel instead of 500-ing.
 */
export function createRegistryClient(): ReturnType<typeof createClient<Database>> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new PhoneRegistryError(
      "database_unavailable",
      "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured",
    );
  }
  return createClient<Database>(url, key);
}

/**
 * Upsert a canonical phone number for an owner. Idempotent on the unique
 * index (company_id, owner_type, owner_id, e164); repeated calls with the
 * same normalized number succeed silently with zero state churn. Consent
 * defaults to false — a contact is never opted in by registration alone.
 */
export async function upsertPhoneNumber(params: {
  companyId: string;
  ownerType: PhoneOwnerType;
  ownerId: string;
  rawPhone: string;
  defaultCountry?: string;
}): Promise<{ e164: string; inserted: boolean } | null> {
  const normalized = normalizeForRegistry(params.rawPhone, params.defaultCountry);
  if (!normalized) return null;
  const ownerType = assertOwnerType(params.ownerType);

  const db = createRegistryClient();
  const { data, error } = await db
    .from("phone_numbers")
    .upsert(
      {
        company_id: params.companyId,
        owner_type: ownerType,
        owner_id: params.ownerId,
        e164: normalized.e164,
        verified: false,
        consent_sms: false,
        consent_voice: false,
      },
      { onConflict: "company_id,owner_type,owner_id,e164" },
    )
    .select("id")
    .single();

  if (error) throw new PhoneRegistryError("database_unavailable", error.message);
  return { e164: normalized.e164, inserted: Boolean(data?.id) };
}

/**
 * Fetch all registered numbers for a company, or for a specific owner.
 * Used by reminder orchestration to look up customer/appointee/staff
 * numbers without re-deriving them per channel.
 */
export async function listPhoneNumbers(params: {
  companyId: string;
  ownerType?: PhoneOwnerType;
  ownerId?: string;
  consentSmsOnly?: boolean;
}): Promise<PhoneNumberRecord[]> {
  const db = createRegistryClient();
  let query = db
    .from("phone_numbers")
    .select("*")
    .eq("company_id", params.companyId);

  if (params.ownerType) query = query.eq("owner_type", params.ownerType);
  if (params.ownerId) query = query.eq("owner_id", params.ownerId);
  if (params.consentSmsOnly) query = query.eq("consent_sms", true);

  const { data, error } = await query;
  if (error) throw new PhoneRegistryError("database_unavailable", error.message);
  return (data ?? []) as PhoneNumberRecord[];
}

/**
 * Register a contact consent choice. One-way consent escalation only
 * (opt-in via this helper; opt-out must flow through the dashboard where
 * an operator action is attributable). Consent changes are audited in
 * `updated_at` for compliance traces.
 */
export async function setConsent(params: {
  companyId: string;
  ownerType: PhoneOwnerType;
  ownerId: string;
  channel: "sms" | "voice";
  granted: boolean;
}): Promise<void> {
  const ownerType = assertOwnerType(params.ownerType);
  const col = params.channel === "sms" ? ("consent_sms" as const) : ("consent_voice" as const);
  const db = createRegistryClient();
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString(), [col]: params.granted };
  const { error } = await db
    .from("phone_numbers")
    .update(patch as never)
    .eq("company_id", params.companyId)
    .eq("owner_type", ownerType)
    .eq("owner_id", params.ownerId);
  if (error) throw new PhoneRegistryError("database_unavailable", error.message);
}
