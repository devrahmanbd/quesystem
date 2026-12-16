import type { SupabaseClient } from "@supabase/supabase-js";
import { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } from "@/lib/security-events.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export interface BlocklistHit {
  hit: boolean;
  scope: string | null;
  entryType: string | null;
  entryValue: string | null;
}

/**
 * Check whether an email is blocklisted (globally or for this tenant).
 * Uses the `is_email_blocklisted` RPC which runs a single query against
 * both global and org-scoped entries (email exact + domain suffix).
 *
 * On infra failure this fails CLOSED — treated as blocked to prevent abuse
 * during outages. The degradation is logged to security_events.
 */
export async function checkBlocklist(
  // Kept for call-site compatibility. The check itself must NOT run on
  // this client: public booking passes an anon/authenticated client, and
  // the migration chain grants is_email_blocklisted to service_role only
  // (20260818000001), so the RPC failed and fail-closed blocked every
  // email booking on a fresh chain. Granting anon EXECUTE instead would
  // expose a blocklist-enumeration oracle for arbitrary email/tenant
  // pairs, so the check runs server-side on the service-role client.
  _callerClient: SupabaseClient,
  tenantId: string,
  email: string,
  context: { ip?: string; userAgent?: string },
): Promise<BlocklistHit> {
  if (!email || email.length < 5 || email.length > 320) {
    // Invalid email = block (cannot be a legitimate booking)
    return { hit: true, scope: "global", entryType: "email", entryValue: email };
  }

  let data: unknown;
  let error: { message: string } | null = null;
  try {
    const result = await supabaseAdmin.rpc(
      "is_email_blocklisted" as never,
      { _email: email, _tenant_id: tenantId } as never,
    );
    data = result.data;
    error = result.error;
  } catch (err) {
    error = { message: err instanceof Error ? err.message : "service client unavailable" };
  }

  if (error) {
    // Fail closed: infra unavailable → treat as blocked.
    console.error("[blocklist] RPC failed — failing closed:", error.message);
    await logSecurityEvent(supabaseAdmin as unknown as SupabaseClient, {
      tenantId,
      event: SECURITY_EVENTS.BLOCKLIST_INFRA_FAILURE,
      severity: SECURITY_SEVERITY.HIGH,
      ip: context.ip ?? null,
      userAgent: context.userAgent ?? null,
      payload: { email: sanitizeEmail(email), error: error.message },
    });
    return { hit: true, scope: "global", entryType: "email", entryValue: "infra_fail" };
  }

  if (data) {
    // Log the hit for audit visibility (admin dashboard)
    await logSecurityEvent(supabaseAdmin as unknown as SupabaseClient, {
      tenantId,
      event: SECURITY_EVENTS.BLOCKLIST_HIT,
      severity: SECURITY_SEVERITY.WARNING,
      ip: context.ip ?? null,
      userAgent: context.userAgent ?? null,
      payload: { email: sanitizeEmail(email) },
    });
    return { hit: true, scope: null, entryType: null, entryValue: email };
  }

  return { hit: false, scope: null, entryType: null, entryValue: null };
}

/**
 * Report abuse for a booking. Creates an abuse_reports row.
 * Any authenticated user can report. Super-admin or org admin reviews later.
 */
export async function reportAbuse(params: {
  supabase: SupabaseClient;
  bookingId: string;
  tenantId: string;
  reportedByEmail: string;
  reportedByRole: "customer" | "host" | "staff" | "anonymous";
  reason: string;
}): Promise<{ success: boolean; error?: string }> {
  const { supabase, bookingId, tenantId, reportedByEmail, reportedByRole, reason } = params;
  const { error } = await supabase.from("abuse_reports").insert({
    booking_id: bookingId,
    tenant_id: tenantId,
    reported_by_email: sanitizeEmail(reportedByEmail),
    reported_by_role: reportedByRole,
    reason: reason.slice(0, 2000),
    status: "open",
  });
  if (error) {
    console.error("[blocklist] abuse report insert failed:", error.message);
    return { success: false, error: error.message };
  }
  return { success: true };
}

/**
 * Add a blocklist entry. Used by the admin moderation dashboard.
 * Scope: "global" (platform-wide, requires super_admin) or "org" (tenant-scoped).
 */
export async function addBlocklistEntry(params: {
  supabase: SupabaseClient;
  tenantId: string;
  scope: "global" | "org";
  entryType: "email" | "domain";
  entryValue: string;
  reason: string;
  createdBy: string;
}): Promise<{ success: boolean; error?: string }> {
  const { supabase, tenantId, scope, entryType, entryValue, reason, createdBy } = params;

  // Normalise: strip whitespace, lowercase
  const normalised = entryValue.trim().toLowerCase();

  // Validate email format if entry_type is email
  if (entryType === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalised)) {
    return { success: false, error: "Invalid email format" };
  }

  // Validate domain format if entry_type is domain
  if (entryType === "domain" && normalised.includes("@")) {
    return { success: false, error: "Domain entries must not contain @" };
  }

  const { error } = await supabase.from("tenant_blocklists").insert({
    tenant_id: tenantId,
    scope,
    entry_type: entryType,
    entry_value: normalised,
    reason: reason.slice(0, 2000),
    created_by: createdBy,
  });

  if (error) {
    // Unique constraint violation = already exists; not an error
    if (error.code === "23505") {
      return { success: true };
    }
    console.error("[blocklist] insert failed:", error.message);
    return { success: false, error: error.message };
  }

  await logSecurityEvent(supabase, {
    tenantId,
    event: SECURITY_EVENTS.BLOCKLIST_ENTRY_ADDED,
    severity: SECURITY_SEVERITY.WARNING,
    payload: { scope, entryType, entryValue: normalised, reason: reason.slice(0, 200) },
  });

  return { success: true };
}

function sanitizeEmail(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  // Cap at 320 chars (RFC 5321 max mailbox length)
  return cleaned.length > 320 ? cleaned.slice(0, 320) : cleaned;
}
