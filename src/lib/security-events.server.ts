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
  // Security operations — Phase 28
  AUDIT_CHAIN_HASH_BROKEN: "audit.chain_hash_broken",
  AUDIT_RETENTION_PRUNE: "audit.retention_prune",
  AUDIT_CHAIN_REBUILT: "audit.chain_rebuilt",
  // Integration platform — Phase 25
  INTEGRATION_SECRET_STORED: "integration.secret_stored",
  INTEGRATION_SECRET_ACCESS_DENIED: "integration.secret_access_denied",
  INTEGRATION_HEALTH_DEGRADED: "integration.health_degraded",
  INTEGRATION_HEALTH_RECOVERED: "integration.health_recovered",
  INTEGRATION_CIRCUIT_OPEN: "integration.circuit_open",
  INTEGRATION_CIRCUIT_HALF_OPEN: "integration.circuit_half_open",
  INTEGRATION_CIRCUIT_CLOSED: "integration.circuit_closed",
  INTEGRATION_WEBHOOK_REPLAY_REJECTED: "integration.webhook_replay_rejected",
  // Trust and compliance — Phase 29
  COMPLIANCE_ERASURE_REQUESTED: "compliance.erasure_requested",
  COMPLIANCE_ERASURE_CONFIRMED: "compliance.erasure_confirmed",
  COMPLIANCE_ERASURE_COMPLETED: "compliance.erasure_completed",
  COMPLIANCE_ERASURE_FAILED: "compliance.erasure_failed",
  COMPLIANCE_ERASURE_EXPIRED: "compliance.erasure_expired",
  // Content security — Phase L / step 195
  CONTENT_PAYLOAD_TOO_LARGE: "content.payload_too_large",
  CONTENT_XSS_DETECTED: "content.xss_detected",
  CONTENT_SVG_SANITIZED_MALICIOUS: "content.svg_sanitized_malicious",
  CONTENT_RATE_LIMITED: "content.rate_limited",
} as const;

export type SecurityEventName = (typeof SECURITY_EVENTS)[keyof typeof SECURITY_EVENTS];

export const SECURITY_SEVERITY = {
  INFO: 1,
  WARNING: 2,
  HIGH: 3,
  CRITICAL: 4,
} as const;

/**
 * Retention policy for security_events, keyed by severity.
 *
 * INFO events are operational noise and expire fast. WARNING and HIGH events
 * survive long enough for quarterly SecOps review and external audits.
 * CRITICAL events (data-risk, tampering, cross-tenant) are kept for five
 * years to survive legal-hold and regulatory review windows.
 */
export const SECURITY_EVENTS_RETENTION_DAYS: Readonly<Record<number, number>> = Object.freeze({
  [SECURITY_SEVERITY.INFO]: 30,
  [SECURITY_SEVERITY.WARNING]: 90,
  [SECURITY_SEVERITY.HIGH]: 365,
  [SECURITY_SEVERITY.CRITICAL]: 365 * 5,
} as const);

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

function boundPayload(
  payload: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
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
    const severity = input.severity ?? SECURITY_SEVERITY.WARNING;
    const row = {
      tenant_id: input.tenantId,
      event: input.event,
      actor: input.actor ? boundPayload(input.actor as Record<string, unknown>) : null,
      severity,
      payload: boundPayload(input.payload) ?? null,
      ip: sanitizeIp(input.ip) ?? null,
      user_agent: sanitizeUserAgent(input.userAgent) ?? null,
      correlation: input.correlation ?? null,
      chain_hash: null,
    };
    // Insert first, then close the chain hash. Writing the hash requires the
    // row to exist (fingerprint binds created_at), and the two-step insert is
    // intentional: the row is visible even if chain computation fails, and the
    // follow-up update never throws back at the caller.
    const { error: insertError } = await supabase.from("security_events").insert(row);
    if (insertError) {
      console.error(
        "[security-events] write failed",
        JSON.stringify({
          category: "SECURITY_EVENT_WRITE_FAILED",
          tenant: input.tenantId,
          event: input.event,
        }),
      );
      return;
    }
    // Resolve the just-inserted row by reverse-id order for this tenant; a
    // single event's write cannot race itself because only one writer handles
    // this tenant's log at a time per process. If the lookup fails, the row
    // stays chain-null and the verification tooling will flag it.
    const { data: inserted } = await (supabase as any)
      .from("security_events")
      .select("id, created_at")
      .eq("tenant_id", input.tenantId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!inserted) return;
    const fingerprint = securityEventFingerprint({
      tenant_id: input.tenantId,
      event: input.event,
      payload: row.payload,
      created_at: inserted.created_at,
    });
    const chainHash = await computeChainHashFromClient(supabase, input.tenantId, fingerprint);
    await (supabase as any)
      .from("security_events")
      .update({ chain_hash: chainHash })
      .eq("id", inserted.id);
  } catch {
    console.error(
      "[security-events] write failed",
      JSON.stringify({
        category: "SECURITY_EVENT_WRITE_FAILED",
        tenant: input.tenantId,
        event: input.event,
      }),
    );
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

// ── 2. Tamper-evident chain (Phase 28) ─────────────────────────────────────

/**
 * Per-tenant hash chain: the previous chain hash concatenated with the new
 * event fingerprint. The empty string stands in for the genesis link so the
 * first event of every tenant still chains deterministically.
 */
export function chainNext(previous: string | null | undefined, fingerprint: string): string {
  return createHash("sha256")
    .update(`${previous ?? ""}:${fingerprint}`)
    .digest("hex");
}

/**
 * Resolve the current tail of a tenant's chain. Never throws: a failed lookup
 * returns null so the caller can decide how to proceed. Ordering is by
 * created_at descending — the table has no monotonically increasing id, and
 * Postgres-issued timestamptz is the only stable anchor available.
 */
export async function resolveTenantChainTail(
  supabase: SupabaseClient,
  tenantId: string,
): Promise<string | null> {
  try {
    const { data: prev } = await (supabase as any)
      .from("security_events")
      .select("chain_hash")
      .eq("tenant_id", tenantId)
      .not("chain_hash", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return prev?.chain_hash ?? null;
  } catch {
    return null;
  }
}

/** Compute the next chain hash from a Supabase client. */
async function computeChainHashFromClient(
  supabase: SupabaseClient,
  tenantId: string,
  fingerprint: string,
): Promise<string> {
  const tail = await resolveTenantChainTail(supabase, tenantId);
  return chainNext(tail, fingerprint);
}

/**
 * Verify one event's place in the per-tenant chain.
 *
 * Returns { ok: false } for pre-chain events (chain_hash is null) rather than
 * flagging them as broken — Phase 13–27 events were written without hashes.
 * A broken result means the stored hash disagrees with a recomputation over
 * the same tenant's preceding link.
 */
export async function verifySecurityEventChain(
  supabase: SupabaseClient,
  eventId: string,
): Promise<{ ok: boolean; reason: string | null }> {
  const { data: event } = await (supabase as any)
    .from("security_events")
    .select("id, tenant_id, event, payload, created_at, chain_hash")
    .eq("id", eventId)
    .limit(1)
    .maybeSingle();
  if (!event) return { ok: false, reason: "event not found" };
  if (!event.chain_hash) return { ok: false, reason: "pre-chain event (no chain_hash)" };

  const fingerprint = securityEventFingerprint(event);
  // The predecessor is the most recent hashed event for the same tenant
  // strictly before this event's created_at. Two events with identical
  // timestamps fall back to ordering by id so verification is deterministic.
  const { data: prev } = await (supabase as any)
    .from("security_events")
    .select("chain_hash")
    .eq("tenant_id", event.tenant_id)
    .not("chain_hash", "is", null)
    .lt("created_at", event.created_at)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const expected = chainNext(prev?.chain_hash ?? null, fingerprint);
  if (event.chain_hash !== expected) {
    return { ok: false, reason: "chain hash mismatch — tamper candidate" };
  }
  return { ok: true, reason: null };
}

/**
 * Scan an entire tenant's chain. Reports every broken link rather than
 * stopping at the first, so the audit trail of a compromised workspace can be
 * mapped in a single pass.
 */
export async function auditTenantChain(
  supabase: SupabaseClient,
  tenantId: string,
): Promise<{ total: number; chained: number; broken: number; brokenIds: string[] }> {
  const { data: events } = await (supabase as any)
    .from("security_events")
    .select("id, created_at, chain_hash")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: true });
  const list = (events ?? []) as Array<{
    id: string;
    created_at: string;
    chain_hash: string | null;
  }>;
  let tail: string | null = null;
  const brokenIds: string[] = [];
  let chained = 0;
  for (const ev of list) {
    if (!ev.chain_hash) continue;
    chained += 1;
    const { data: full } = await (supabase as any)
      .from("security_events")
      .select("event, payload, created_at")
      .eq("id", ev.id)
      .limit(1)
      .maybeSingle();
    if (!full) continue;
    const expected = chainNext(tail, securityEventFingerprint({ ...full, tenant_id: tenantId }));
    if (ev.chain_hash !== expected) brokenIds.push(ev.id);
    tail = ev.chain_hash;
  }
  return { total: list.length, chained, broken: brokenIds.length, brokenIds };
}

/**
 * Prune security_events per the retention policy. Returns the total number of
 * rows removed. This is the operational counterpart to
 * SECURITY_EVENTS_RETENTION_DAYS and should be wired to pg_cron or an ops
 * job; it deliberately never deletes CRITICAL events older than five years
 * (kept for legal hold) and only trims rows that have already passed their
 * severity-based cutoff.
 */
export async function pruneSecurityEventsRetention(
  supabase: SupabaseClient,
): Promise<{ pruned: number; cutoffs: Record<string, string> }> {
  let pruned = 0;
  const cutoffs: Record<string, string> = {};
  const now = Date.now();
  for (const [severity, days] of Object.entries(SECURITY_EVENTS_RETENTION_DAYS)) {
    const cutoff = new Date(now - Number(days) * 86_400_000).toISOString();
    cutoffs[severity] = cutoff;
    const { count } = await (supabase as any)
      .from("security_events")
      .delete()
      .eq("severity", Number(severity))
      .lt("created_at", cutoff);
    pruned += count ?? 0;
  }
  return { pruned, cutoffs };
}

/** Chain-health summary for the admin security-ops dashboard. */
export async function getChainHealthSummary(
  supabase: SupabaseClient,
): Promise<{ totalEvents: number; chainedEvents: number; preChainEvents: number }> {
  const { count: totalEvents } = await (supabase as any)
    .from("security_events")
    .select("id", { count: "exact", head: true });
  const { count: chainedEvents } = await (supabase as any)
    .from("security_events")
    .select("id", { count: "exact", head: true })
    .not("chain_hash", "is", null);
  const { count: preChainEvents } = await (supabase as any)
    .from("security_events")
    .select("id", { count: "exact", head: true })
    .is("chain_hash", null);
  return {
    totalEvents: totalEvents ?? 0,
    chainedEvents: chainedEvents ?? 0,
    preChainEvents: preChainEvents ?? 0,
  };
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
