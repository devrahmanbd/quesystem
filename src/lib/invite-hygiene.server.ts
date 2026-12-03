/**
 * Phase 17: Account Takeover and Invite-Safety Hardening
 *
 * This module implements:
 *
 * 1. **Invite token hygiene** — single-use tokens, 72h default expiry,
 *    revocation on member removal, per-org daily issuance ceilings.
 * 2. **Global email validation before org-scoped invite acceptance** —
 *    if an email already exists on the platform, the invite is rejected
 *    with a logged security event.
 * 3. **Step-up reauthentication** — sensitive writes require a fresh
 *    confirmation (password re-entry or MFA within last 15 min).
 * 4. **Session management** — concurrent session listing/revocation,
 *    absolute TTL enforcement, MFA enforcement toggle.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash, randomBytes } from "node:crypto";
import {
  logSecurityEvent,
  SECURITY_EVENTS,
  SECURITY_SEVERITY,
} from "@/lib/security-events.server";

// ── Types ──

export interface InviteToken {
  id: string;
  company_id: string;
  token_hash: string;
  email: string;
  role: string;
  single_use: boolean;
  consumed: boolean;
  revoked: boolean;
  expires_at: string;
  created_at: string;
}

export interface ActiveSession {
  id: string;
  user_id: string;
  company_id: string | null;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
  last_active_at: string | null;
  is_current: boolean;
}

export interface StepUpResult {
  ok: boolean;
  stepUpRequired: boolean;
  expiresAt: string | null;
  reason: string | null;
}

export interface SensitiveAction {
  action: "password_change" | "org_member_add" | "calendar_disconnect" | "billing_modify" | "api_key_create" | "email_change";
  companyId?: string;
}

// ── Constants ──

const DEFAULT_INVITE_TTL_SEC = 72 * 3600; // 72 hours
const DEFAULT_DAILY_INVITE_CEILING = 20;

// ── Invite token generation ──

/**
 * Generate a new invite token for an org member invitation.
 * Returns the raw token string (only shown to the inviter via email).
 */
export function generateInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// ── Step-up reauthentication ──

/**
 * Check if a user has a valid step-up confirmation (within TTL).
 */
export async function checkStepUpValid(
  supabase: SupabaseClient,
  opts: { userId: string },
): Promise<boolean> {
  const { data } = await (supabase as any)
    .from("step_up_confirmations")
    .select("expires_at")
    .eq("user_id", opts.userId)
    .gte("expires_at", new Date().toISOString())
    .order("confirmed_at", { ascending: false })
    .limit(1);

  if (!data || data.length === 0) return false;
  return true;
}

/**
 * Require step-up for a sensitive action. Throws if not confirmed.
 */
export async function requireStepUp(
  supabase: SupabaseClient,
  opts: { userId: string; action: SensitiveAction },
): Promise<void> {
  const valid = await checkStepUpValid(supabase, { userId: opts.userId });
  if (!valid) {
    // Log the attempted sensitive write without step-up
    void logSecurityEvent(supabase, {
      tenantId: opts.action.companyId ?? "platform",
      event: SECURITY_EVENTS.STEP_UP_REQUIRED,
      severity: SECURITY_SEVERITY.WARNING,
      actor: { user_id: opts.userId },
      payload: { action: opts.action.action },
    });
    throw new Error(
      "Re-authentication required. Please confirm your identity before performing this sensitive action.",
    );
  }
}

// ── Invite token lifecycle ──

/**
 * Issue a new invite token. Enforces per-org daily ceiling.
 * Returns the raw token string.
 */
export async function issueInviteToken(
  supabase: SupabaseClient,
  opts: {
    companyId: string;
    email: string;
    role: string;
    issuedBy: string;
  },
): Promise<{ token: string | null; reason?: string }> {
  // Check daily ceiling
  const { count: issuedToday } = await (supabase as any)
    .from("invite_tokens")
    .select("id", { count: "exact", head: true })
    .eq("company_id", opts.companyId)
    .gte("created_at", new Date(Date.now() - 86400000).toISOString());
  if (issuedToday >= DEFAULT_DAILY_INVITE_CEILING) {
    return {
      token: null,
      reason: `Daily invite ceiling (${DEFAULT_DAILY_INVITE_CEILING}) reached for this workspace.`,
    };
  }

  const rawToken = generateInviteToken();
  const tokenHash = hashInviteToken(rawToken);

  const { error } = await (supabase as any)
    .from("invite_tokens")
    .insert({
      company_id: opts.companyId,
      token_hash: tokenHash,
      email: opts.email.toLowerCase().trim(),
      role: opts.role,
      single_use: true,
      consumed: false,
      revoked: false,
      issued_by: opts.issuedBy,
      expires_at: new Date(Date.now() + DEFAULT_INVITE_TTL_SEC * 1000).toISOString(),
    });

  if (error) {
    return { token: null, reason: error.message };
  }

  void logSecurityEvent(supabase, {
    tenantId: opts.companyId,
    event: SECURITY_EVENTS.INVITE_TOKEN_ISSUED,
    severity: SECURITY_SEVERITY.INFO,
    actor: { user_id: opts.issuedBy },
    payload: { email: opts.email, role: opts.role },
  });

  return { token: rawToken };
}

/** Accept through the verified user's client. PostgreSQL owns identity and consumption. */
export async function acceptInviteToken(
  supabase: SupabaseClient,
  opts: { rawToken: string },
): Promise<{ ok: boolean; reason?: string }> {
  const { data, error } = await supabase.rpc("accept_account_invitation", {
    _hash: hashInviteToken(opts.rawToken),
  });
  if (error || data !== true) {
    return { ok: false, reason: "This invitation could not be accepted." };
  }
  return { ok: true };
}

/**
 * Revoke all un-consumed invite tokens for a company.
 * Called when a member is removed or an admin wants to invalidate pending invites.
 */
export async function revokeInviteTokens(
  supabase: SupabaseClient,
  opts: { companyId: string; email?: string },
): Promise<number> {
  if (opts.email) {
    const { data, error } = await (supabase as any)
      .from("invite_tokens")
      .update({ revoked: true, revoked_at: new Date().toISOString() })
      .eq("company_id", opts.companyId)
      .eq("consumed", false)
      .eq("revoked", false)
      .eq("email", opts.email.toLowerCase().trim());

    const count = (data ?? []).length ?? 0;
    if (count > 0) {
      void logSecurityEvent(supabase, {
        tenantId: opts.companyId,
        event: SECURITY_EVENTS.INVITE_TOKEN_REVOKED,
        severity: SECURITY_SEVERITY.WARNING,
        payload: { count, email: opts.email },
      });
    }
    return count;
  }

  const { data, error } = await (supabase as any)
    .from("invite_tokens")
    .update({ revoked: true, revoked_at: new Date().toISOString() })
    .eq("company_id", opts.companyId)
    .eq("consumed", false)
    .eq("revoked", false);

  const count = (data ?? []).length ?? 0;
  if (count > 0) {
    void logSecurityEvent(supabase, {
      tenantId: opts.companyId,
      event: SECURITY_EVENTS.INVITE_TOKEN_REVOKED,
      severity: SECURITY_SEVERITY.WARNING,
      payload: { count, email: opts.email ?? null },
    });
  }

  return count;
}

/**
 * Revoke a specific user's invite tokens when they are removed from an org.
 */
export async function revokeInvitesForMemberRemoval(
  supabase: SupabaseClient,
  opts: { companyId: string; email: string },
): Promise<void> {
  await revokeInviteTokens(supabase, opts);
}

// ── Session management ──

/**
 * List all active sessions for a user across companies.
 */
export async function listSessions(
  supabase: SupabaseClient,
  opts: { userId: string },
): Promise<ActiveSession[]> {
  const { data } = await (supabase as any)
    .from("user_sessions")
    .select("*")
    .eq("user_id", opts.userId)
    .gte("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });

  return (data ?? []) as ActiveSession[];
}

/**
 * Revoke a specific session by ID.
 */
export async function revokeSession(
  supabase: SupabaseClient,
  opts: { sessionId: string; requestingUserId: string },
): Promise<{ ok: boolean; reason?: string }> {
  // Verify ownership — can only revoke your own sessions
  const { data: session } = await (supabase as any)
    .from("user_sessions")
    .select("user_id")
    .eq("id", opts.sessionId)
    .maybeSingle();

  if (!session || session.user_id !== opts.requestingUserId) {
    return { ok: false, reason: "Session not found or not owned by you." };
  }

  const { error } = await (supabase as any)
    .from("user_sessions")
    .update({ revoked: true, revoked_at: new Date().toISOString() })
    .eq("id", opts.sessionId);

  if (error) {
    return { ok: false, reason: error.message };
  }

  void logSecurityEvent(supabase, {
    tenantId: "platform",
    event: SECURITY_EVENTS.SESSION_REVOKED,
    severity: SECURITY_SEVERITY.WARNING,
    actor: { user_id: opts.requestingUserId },
    payload: { sessionId: opts.sessionId },
  });

  return { ok: true };
}

/**
 * Revoke all sessions for a user except the current one.
 */
export async function revokeAllOtherSessions(
  supabase: SupabaseClient,
  opts: { userId: string; keepSessionId: string },
): Promise<number> {
  const { data } = await (supabase as any)
    .from("user_sessions")
    .update({ revoked: true, revoked_at: new Date().toISOString() })
    .eq("user_id", opts.userId)
    .neq("id", opts.keepSessionId)
    .eq("revoked", false);

  return (data ?? []).length ?? 0;
}

/**
 * Check if an absolute TTL has been exceeded for a session.
 */
export function isSessionExpired(
  createdAt: string,
  absoluteTtlSec: number = 30 * 24 * 3600, // 30 days default
): boolean {
  const created = new Date(createdAt).getTime();
  const now = Date.now();
  return now - created > absoluteTtlSec * 1000;
}

// ── MFA enforcement ──

/**
 * Check if MFA is enforced for an org.
 */
export async function isMfaEnforced(
  supabase: SupabaseClient,
  opts: { companyId: string },
): Promise<boolean> {
  const { data } = await (supabase as any)
    .from("company_settings")
    .select("mfa_required")
    .eq("company_id", opts.companyId)
    .maybeSingle();

  return data?.mfa_required ?? false;
}

/**
 * Toggle MFA enforcement for an org (admin only).
 */
export async function setMfaEnforcement(
  supabase: SupabaseClient,
  opts: { companyId: string; enabled: boolean; toggledBy: string },
): Promise<{ ok: boolean; reason?: string }> {
  // Upsert settings
  const { error } = await (supabase as any)
    .from("company_settings")
    .upsert(
      {
        company_id: opts.companyId,
        mfa_required: opts.enabled,
        updated_by: opts.toggledBy,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "company_id" },
    );

  if (error) {
    return { ok: false, reason: error.message };
  }

  void logSecurityEvent(supabase, {
    tenantId: opts.companyId,
    event: SECURITY_EVENTS.MFA_ENFORCEMENT_CHANGED,
    severity: SECURITY_SEVERITY.HIGH,
    actor: { user_id: opts.toggledBy },
    payload: { enabled: opts.enabled },
  });

  return { ok: true };
}
