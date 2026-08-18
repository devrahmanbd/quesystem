/**
 * Phase 22: Developer Abuse Pipeline.
 *
 * Detects API keys that repeatedly hit 429 (rate limit) or 403 (scope denied)
 * patterns, enters them into a review queue, notifies owners, and suspends
 * repeat offenders with a reactivation path.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } from "./security-events.server";

// --- Config ---

export const ABUSE_CONFIG = {
  /** 429 hits within window to trigger review */
  rateLimitHitsThreshold: 50,
  /** 403 hits within window to trigger review */
  scopeDeniedHitsThreshold: 20,
  /** Review window in seconds (1 hour) */
  reviewWindowSec: 3600,
  /** Suspensions before permanent ban */
  maxSuspensions: 3,
  /** Suspension duration in seconds (24 hours) */
  suspensionDurationSec: 86400,
};

// --- Types ---

export type AbuseStatus = "clean" | "review" | "suspended" | "banned";

export interface AbuseCheckResult {
  status: AbuseStatus;
  rateLimitHits: number;
  scopeDeniedHits: number;
  suspensionCount: number;
  shouldReview: boolean;
  shouldSuspend: boolean;
  suspensionExpiresAt: string | null;
}

// --- Functions ---

/**
 * Check abuse patterns for an API key over the review window.
 */
export async function checkDeveloperAbuse(
  apiKeyId: string,
  companyId: string,
): Promise<AbuseCheckResult> {
  const windowStart = new Date(
    Date.now() - ABUSE_CONFIG.reviewWindowSec * 1000,
  ).toISOString();

  // Count 429 hits (rate limited)
  const { count: rateLimitHits } = await supabaseAdmin
    .from("api_key_usage" as never)
    .select("id", { count: "exact", head: true })
    .eq("api_key_id" as never, apiKeyId)
    .eq("status_code" as never, 429)
    .gte("created_at" as never, windowStart);

  // Count 403 hits (scope denied)
  const { count: scopeDeniedHits } = await supabaseAdmin
    .from("api_key_usage" as never)
    .select("id", { count: "exact", head: true })
    .eq("api_key_id" as never, apiKeyId)
    .eq("status_code" as never, 403)
    .gte("created_at" as never, windowStart);

  // Count suspensions
  const { count: suspensionCount } = await supabaseAdmin
    .from("api_key_abuse_log" as never)
    .select("id", { count: "exact", head: true })
    .eq("api_key_id" as never, apiKeyId)
    .eq("action" as never, "suspended");

  const shouldReview =
    (rateLimitHits ?? 0) >= ABUSE_CONFIG.rateLimitHitsThreshold ||
    (scopeDeniedHits ?? 0) >= ABUSE_CONFIG.scopeDeniedHitsThreshold;

  const shouldSuspend =
    suspensionCount !== null &&
    suspensionCount >= ABUSE_CONFIG.maxSuspensions;

  // Determine current status
  let status: AbuseStatus = "clean";

  // Check if currently suspended (use limit(1) instead of .single() to avoid never type)
  const { data: suspensionRows } = await supabaseAdmin
    .from("api_key_abuse_log" as never)
    .select("expires_at")
    .eq("api_key_id" as never, apiKeyId)
    .eq("action" as never, "suspended")
    .is("expires_at" as never, null)
    .limit(1);

  if (suspensionRows && suspensionRows.length > 0) {
    const row = suspensionRows[0] as { expires_at: string | null };
    if (row.expires_at) {
      status = "suspended";
    }
  } else if (shouldSuspend) {
    status = "suspended";
  } else if (shouldReview) {
    status = "review";
  }

  return {
    status,
    rateLimitHits: rateLimitHits ?? 0,
    scopeDeniedHits: scopeDeniedHits ?? 0,
    suspensionCount: suspensionCount ?? 0,
    shouldReview,
    shouldSuspend,
    suspensionExpiresAt: (suspensionRows && suspensionRows.length > 0)
      ? (suspensionRows[0] as { expires_at: string | null }).expires_at
      : null,
  };
}

/**
 * Enter a key into review queue.
 */
export async function enterReviewQueue(
  apiKeyId: string,
  companyId: string,
  reason: string,
): Promise<void> {
  await supabaseAdmin
    .from("api_key_abuse_log" as never)
    .insert({
      api_key_id: apiKeyId,
      company_id: companyId,
      action: "review",
      reason,
      created_at: new Date().toISOString(),
    } as never);

  // Log security event
  void logSecurityEvent(supabaseAdmin, {
    tenantId: companyId,
    event: SECURITY_EVENTS.APIV1_KEY_ABUSE_REVIEW,
    severity: SECURITY_SEVERITY.WARNING,
    actor: { api_key_id: apiKeyId },
    payload: { reason, action: "review" },
  });
}

/**
 * Suspend an API key for abuse.
 */
export async function suspendApiKey(
  apiKeyId: string,
  companyId: string,
  reason: string,
): Promise<{ expiresAt: string }> {
  const expiresAt = new Date(
    Date.now() + ABUSE_CONFIG.suspensionDurationSec * 1000,
  ).toISOString();

  // Update key status
  await supabaseAdmin
    .from("api_keys" as never)
    .update({ status: "suspended" } as never)
    .eq("id" as never, apiKeyId)
    .eq("company_id" as never, companyId);

  // Log suspension
  await supabaseAdmin
    .from("api_key_abuse_log" as never)
    .insert({
      api_key_id: apiKeyId,
      company_id: companyId,
      action: "suspended",
      reason,
      expires_at: expiresAt,
      created_at: new Date().toISOString(),
    } as never);

  // Log security event
  void logSecurityEvent(supabaseAdmin, {
    tenantId: companyId,
    event: SECURITY_EVENTS.APIV1_KEY_ABUSE_SUSPENDED,
    severity: SECURITY_SEVERITY.HIGH,
    actor: { api_key_id: apiKeyId },
    payload: { reason, expires_at: expiresAt },
  });

  return { expiresAt };
}

/**
 * Reactivate a suspended key (manual action by admin).
 */
export async function reactivateApiKey(
  apiKeyId: string,
  companyId: string,
  adminUserId: string,
): Promise<void> {
  // Clear abuse log — mark expired
  await supabaseAdmin
    .from("api_key_abuse_log" as never)
    .update({ expires_at: new Date().toISOString() } as never)
    .eq("api_key_id" as never, apiKeyId)
    .is("expires_at" as never, null)
    .eq("action" as never, "suspended");

  // Reset key status
  await supabaseAdmin
    .from("api_keys" as never)
    .update({ status: "active" } as never)
    .eq("id" as never, apiKeyId)
    .eq("company_id" as never, companyId);

  // Log reactivation
  void logSecurityEvent(supabaseAdmin, {
    tenantId: companyId,
    event: SECURITY_EVENTS.APIV1_KEY_REACTIVATED,
    severity: SECURITY_SEVERITY.INFO,
    actor: { user_id: adminUserId, api_key_id: apiKeyId },
    payload: { action: "reactivated" },
  });
}

/**
 * Permanently ban a key (after max suspensions).
 */
export async function banApiKey(
  apiKeyId: string,
  companyId: string,
  reason: string,
): Promise<void> {
  await supabaseAdmin
    .from("api_keys" as never)
    .update({ status: "revoked" } as never)
    .eq("id" as never, apiKeyId)
    .eq("company_id" as never, companyId);

  await supabaseAdmin
    .from("api_key_abuse_log" as never)
    .insert({
      api_key_id: apiKeyId,
      company_id: companyId,
      action: "banned",
      reason,
      created_at: new Date().toISOString(),
    } as never);

  void logSecurityEvent(supabaseAdmin, {
    tenantId: companyId,
    event: SECURITY_EVENTS.APIV1_KEY_ABUSE_BANNED,
    severity: SECURITY_SEVERITY.CRITICAL,
    actor: { api_key_id: apiKeyId },
    payload: { reason, action: "banned" },
  });
}

/**
 * List keys in review/suspended state for admin dashboard.
 */
export async function listAbuseReviewQueue(
  companyId: string,
): Promise<unknown[]> {
  const { data } = await supabaseAdmin
    .from("api_key_abuse_log" as never)
    .select(`
      id,
      api_key_id,
      action,
      reason,
      expires_at,
      created_at
    `)
    .eq("company_id" as never, companyId)
    .in("action" as never, ["review", "suspended"])
    .order("created_at" as never, { ascending: false });

  return (data ?? []) as unknown[];
}
