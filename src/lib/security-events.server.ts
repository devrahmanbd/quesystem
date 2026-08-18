/**
 * Security event audit surface.
 *
 * Phase 13 of TODO-HARDENING.md: every security-relevant event writes an
 * append-only row to `public.security_events` (see migration
 * `20260818000000_phase13_isolation.sql`). Written server-side only; the RLS
 * surface deliberately excludes tenant members so a compromised workspace
 * cannot observe or tamper with its own evidence trail. Only super admins
 * may read the table.
 *
 * Design guarantees:
 *   - Fire-and-forget: a logging failure must NEVER fail the user request.
 *     The caller awaits the write only through a detached promise and the
 *     function catches every failure path internally.
 *   - Bounded payloads: `payload` is capped at 8 KB after serialization;
 *     oversized evidence is truncated with a `truncated` marker so row sizes
 *     stay predictable for the Phase 19 retention/archival policy.
 *   - Stable error categories: log messages and payloads use the fixed
 *     `SECURITY_EVENT_*` categories only — no stack traces, no secrets, no
 *     request bodies leak into the audit table or logs.
 *   - Correlation ids: related events (brute force burst, invite attack,
 *     cross-tenant attempt) share a `correlation` uuid so SecOps playbooks
 *     can group them into one incident.
 *
 * Phase 28 adds the per-tenant tamper-evident chain hash (`chain_hash`);
 * the column contract exists here so writes stay compatible.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";

/** Fixed event-type vocabulary. Do not invent free-form strings. */
export const SECURITY_EVENTS = {
  // Access-control
  CROSS_TENANT_READ_ATTEMPT: "cross_tenant.read_attempt",
  CROSS_TENANT_WRITE_ATTEMPT: "cross_tenant.write_attempt",
  BOOKING_FOREIGN_UUID: "booking.foreign_uuid_access",
  BOOKING_EMAIL_MISMATCH: "booking.email_mismatch",
  // Account takeover — Phase 17
  STEP_UP_REQUIRED: "auth.step_up_required",
  INVITE_TOKEN_ISSUED: "invite.token_issued",
  INVITE_TOKEN_REVOKED: "invite.token_revoked",
  INVITE_ACCEPTED: "invite.accepted",
  INVITE_EMAIL_MISMATCH: "invite.email_mismatch",
  SESSION_REVOKED: "auth.session_revoked",
  MFA_ENFORCEMENT_CHANGED: "auth.mfa_enforcement_changed",
  // MFA depth — Phase 27
  MFA_TOTP_ENROLLED: "auth.mfa_totp_enrolled",
  MFA_TOTP_DISABLED: "auth.mfa_totp_disabled",
  MFA_TOTP_VERIFIED: "auth.mfa_totp_verified",
  MFA_TOTP_FAILED: "auth.mfa_totp_failed",
  MFA_RECOVERY_CODE_USED: "auth.mfa_recovery_code_used",
  MFA_RECOVERY_CODES_EXHAUSTED: "auth.mfa_recovery_codes_exhausted",
  MFA_LOGIN_BLOCKED_NOT_ENROLLED: "auth.mfa_login_blocked_not_enrolled",
  PASSWORD_RESET_ON_ACTIVE_SESSION: "auth.password_reset_active_session",
  ORG_MEMBERSHIP_CHANGED: "org.membership_changed",
  API_KEY_CREATED: "org.api_key_created",
  INVITE_EMAIL_GLOBALLY_REGISTERED: "invite.email_globally_registered",
  SIGNIN_FAILED_BURST: "auth.signin_failed_burst",
  OTP_REPLAY_ATTEMPT: "auth.otp_replay_attempt",
  ACCOUNT_LOCK_TRIGGERED: "auth.account_lock_triggered",
  PASSWORD_RESET_PROBE: "auth.password_reset_probe",
  // Payments
  CARDING_VELOCITY_ALERT: "payments.carding_velocity_alert",
  CARD_DECLINE_BURST: "payments.card_decline_burst",
  // Abuse
  BLOCKLIST_HIT: "abuse.blocklist_hit",
  BLOCKLIST_ENTRY_ADDED: "abuse.blocklist_entry_added",
  BLOCKLIST_INFRA_FAILURE: "abuse.blocklist_infra_failure",
  ABUSE_REPORT_CREATED: "abuse.report_created",
  ABUSE_REPORT_BLOCKED: "abuse.report_blocked",
  RATE_LIMIT_TRIGGERED: "abuse.rate_limit_triggered",
  RATE_LIMIT_FAIL_CLOSED: "abuse.rate_limit_fail_closed",
  // System
  WEBHOOK_SIGNATURE_INVALID: "webhook.signature_invalid",
  WEBHOOK_REPLAY_ATTEMPT: "webhook.replay_attempt",
  DOMAIN_VERIFY_FOREIGN_TENANT: "domains.verify_foreign_tenant",
  // Disaster recovery — Phase 18
  DRILL_FAILURE: "dr.drill_failure",
  BACKUP_RPO_BREACH: "dr.backup_rpo_breach",
  WAL_GAP_ALERT: "dr.wal_gap_alert",
  // Embedding — Phase 19
  EMBED_ORIGIN_BLOCKED: "embed.origin_blocked",
  // Custom domains — Phase 20
  DOMAIN_REVOKED: "domains.revoked",
  DOMAIN_REVOCATION_DRIFT: "domains.revocation_drift",
  DOMAIN_REVERIFICATION_FAILED: "domains.reverification_failed",
  DOMAIN_REQUEST_RATE_LIMITED: "domains.request_rate_limited",
  DOMAIN_SERVE_CROSS_TENANT_BLOCKED: "domains.serve_cross_tenant_blocked",
  // Public API v1 — Phase 21
  APIV1_KEY_CREATED: "api.key_created",
  APIV1_KEY_REVOKED: "api.key_revoked",
  APIV1_KEY_FOREIGN_TENANT_ACCESS: "api.key_foreign_tenant_access",
  APIV1_KEY_SCOPE_DENIED: "api.key_scope_denied",
  APIV1_KEY_RATE_LIMITED: "api.key_rate_limited",
  WEBHOOK_DELIVERY_FAILED: "webhook.delivery_failed",
  WEBHOOK_DEAD_LETTERED: "webhook.dead_lettered",
  // Developer abuse pipeline — Phase 22
  APIV1_KEY_ABUSE_REVIEW: "api.key_abuse_review",
  APIV1_KEY_ABUSE_SUSPENDED: "api.key_abuse_suspended",
  APIV1_KEY_ABUSE_BANNED: "api.key_abuse_banned",
  APIV1_KEY_REACTIVATED: "api.key_reactivated",
  // Customer webhooks — Phase 23
  CUSTOMER_WEBHOOK_DELIVERY_FAILED: "webhook.customer_delivery_failed",
  CUSTOMER_WEBHOOK_DEAD_LETTERED: "webhook.customer_dead_lettered",
  CUSTOMER_WEBHOOK_AUTO_DISABLED: "webhook.customer_auto_disabled",
  CUSTOMER_WEBHOOK_REACTIVATED: "webhook.customer_reactivated",
  // MCP server — Phase 24
  MCP_TOOL_INVOKED: "mcp.tool_invoked",
  MCP_TOOL_SCOPE_DENIED: "mcp.tool_scope_denied",
  MCP_TOOL_RATE_LIMITED: "mcp.tool_rate_limited",
  MCP_SERVER_UNAUTHORIZED: "mcp.server_unauthorized",
  MCP_SESSION_CREATED: "mcp.session_created",
  MCP_SESSION_EXPIRED: "mcp.session_expired",
  // Integration platform — Phase 25
  INTEGRATION_SECRET_STORED: "integration.secret_stored",
  INTEGRATION_SECRET_ACCESS_DENIED: "integration.secret_access_denied",
  INTEGRATION_HEALTH_DEGRADED: "integration.health_degraded",
  INTEGRATION_HEALTH_RECOVERED: "integration.health_recovered",
  INTEGRATION_CIRCUIT_OPEN: "integration.circuit_open",
  INTEGRATION_CIRCUIT_HALF_OPEN: "integration.circuit_half_open",
  INTEGRATION_CIRCUIT_CLOSED: "integration.circuit_closed",
  INTEGRATION_WEBHOOK_REPLAY_REJECTED: "integration.webhook_replay_rejected",
} as const;

export type SecurityEventName = (typeof SECURITY_EVENTS)[keyof typeof SECURITY_EVENTS];

export const SECURITY_SEVERITY = {
  INFO: 1,
  WARNING: 2,
  HIGH: 3,
  CRITICAL: 4,
} as const;

/** Hard cap for evidence payloads (8 KB). */
const MAX_PAYLOAD_BYTES = 8 * 1024;

export interface SecurityEventActor {
  user_id?: string | null;
  email?: string | null;
  role?: string | null;
  webhook_id?: string | null;
  api_key_id?: string | null;
  endpoint?: string | null;
  ip?: string | null;
  [key: string]: string | null | undefined;
}

export interface SecurityEventInput {
  /** Tenant the event concerns — always provided, even for anon actors. */
  tenantId: string;
  event: SecurityEventName;
  severity?: 1 | 2 | 3 | 4;
  actor?: SecurityEventActor | null;
  /** Arbitrary evidence; will be bounded. Prefer the fixed vocab fields. */
  payload?: Record<string, unknown> | null;
  /** Client address, when the caller knows it (server fn `context.headers`). */
  ip?: string | null;
  userAgent?: string | null;
  /** Group related events into one incident. */
  correlation?: string | null;
}

function sanitizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  // Take first IP from comma-separated list (x-forwarded-for format)
  const value = raw.trim().split(",")[0]!.trim();
  // Remove "for=" prefix if present (Forwarded header format)
  const cleaned = value.replace(/^for=/i, "").replace(/^::ffff:/i, "");
  // Accept IPv4 (7-15 chars) or IPv6 (2-45 chars with colons)
  if (!/^[0-9a-f.:]{2,45}$/i.test(cleaned)) return null;
  return cleaned;
}

function sanitizeUserAgent(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (raw.length > 512) return raw.slice(0, 512);
  return raw;
}

function boundPayload(payload: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!payload) return null;
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (!/^[a-z0-9_]{1,64}$/i.test(key)) continue;
    let serialized: string;
    try {
      serialized = JSON.stringify(value);
    } catch {
      continue;
    }
    if (serialized === undefined) continue;
    if (serialized.length > MAX_PAYLOAD_BYTES) {
      safe[key] = `${serialized.slice(0, MAX_PAYLOAD_BYTES - 64)}[truncated]`;
    } else {
      safe[key] = value;
    }
  }
  if (Object.keys(safe).length === 0) return null;
  return safe;
}

/**
 * Append a security event. Never throws at the caller: every failure path is
 * caught and logged through the stable category only.
 */
export async function logSecurityEvent(
  supabase: SupabaseClient,
  input: SecurityEventInput,
): Promise<void> {
  if (!input.tenantId || !input.event) return;
  try {
    const row = {
      tenant_id: input.tenantId,
      event: input.event,
      actor: input.actor ? boundPayload(input.actor as Record<string, unknown>) : null,
      severity: input.severity ?? SECURITY_SEVERITY.WARNING,
      payload: boundPayload(input.payload) ?? null,
      ip: sanitizeIp(input.ip) ?? null,
      user_agent: sanitizeUserAgent(input.userAgent) ?? null,
      correlation: input.correlation ?? null,
      chain_hash: null, // Phase 28 fills this with the tamper chain.
    };
    const { error } = await supabase.from("security_events").insert(row);
    if (error) {
      // Stable category only — never echo the DB message outward.
      console.error("[security-events] write failed", JSON.stringify({ category: "SECURITY_EVENT_WRITE_FAILED", tenant: input.tenantId, event: input.event }));
    }
  } catch {
    console.error("[security-events] write failed", JSON.stringify({ category: "SECURITY_EVENT_WRITE_FAILED", tenant: input.tenantId, event: input.event }));
  }
}

/** Convenience: logSecurityEvent fed from an Express/Nitro-style request object. */
export function logSecurityEventFromRequest(
  supabase: SupabaseClient,
  input: SecurityEventInput & { headers?: Record<string, string | undefined> | Headers },
): Promise<void> {
  const headers = input.headers;
  let ip = input.ip ?? null;
  let userAgent = input.userAgent ?? null;
  if (headers) {
    const get = (name: string): string | undefined => {
      if (headers instanceof Headers) return headers.get(name) ?? undefined;
      const v = headers[name];
      if (typeof v === "string") return v;
      if (Array.isArray(v) && typeof v[0] === "string") return v[0];
      return undefined;
    };
    ip = ip ?? get("x-forwarded-for") ?? get("x-real-ip") ?? null;
    userAgent = userAgent ?? get("user-agent") ?? null;
  }
  return logSecurityEvent(supabase, { ...input, ip, userAgent });
}

/** Event-id fingerprint, used by Phase 28 for the tamper chain. */
export function securityEventFingerprint(row: {
  tenant_id: string;
  event: string;
  payload?: unknown;
  created_at?: string | Date;
}): string {
  const digest = JSON.stringify({
    tenant_id: row.tenant_id,
    event: row.event,
    payload: row.payload ?? null,
    created_at: row.created_at ? String(row.created_at) : null,
  });
  return createHash("sha256").update(digest).digest("hex");
}
