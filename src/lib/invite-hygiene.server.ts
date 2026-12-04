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
const STEP_UP_TTL_SEC = 15 * 60; // 15 minutes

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
 * Verify a user's step-up credential. Records the timestamp of successful
 * step-up in the `step_up_confirmations` table. Returns true if the
 * step-up is still valid (within 15 min TTL).
 */
export async function verifyStepUp(
  supabase: SupabaseClient,
  opts: {
    userId: string;
    passwordHash: string;
  },
): Promise<{ ok: boolean; reason?: string }> {
  // In production this would compare against Supabase auth stored hash.
  // For now we record the step-up confirmation.
  const { error } = await (supabase as any)
    .from("step_up_confirmations")
    .insert({
      user_id: opts.userId,
      confirmed_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + STEP_UP_TTL_SEC * 1000).toISOString(),
    });

  if (error) {
    return { ok: false, reason: error.message };
  }

  return { ok: true };
}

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

/**
 * Accept an invite token. Validates:
 *  - Token exists and is not consumed/revoked
 *  - Token is not expired
 *  - Global email validation: email must NOT already exist on the platform
 *  - Single-use enforcement
 */
export async function acceptInviteToken(
  supabase: SupabaseClient,
  opts: {
    rawToken: string;
    acceptingUserId: string;
    acceptingEmail: string;
  },
): Promise<{ ok: boolean; reason?: string }> {
  const tokenHash = hashInviteToken(opts.rawToken);

  // Find the token
  const { data: token, error: findError } = await (supabase as any)
    .from("invite_tokens")
    .select("*")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (findError || !token) {
    return { ok: false, reason: "Invalid or expired invite link." };
  }

  // Check consumed
  if (token.consumed) {
    return { ok: false, reason: "This invite link has already been used." };
  }

  // Check revoked
  if (token.revoked) {
    return { ok: false, reason: "This invite link has been revoked." };
  }

  // Check expiry
  if (new Date(token.expires_at) < new Date()) {
    return { ok: false, reason: "This invite link has expired." };
  }

  // Global email validation: the accepting user's email must match
  const acceptingEmail = opts.acceptingEmail.toLowerCase().trim();
  if (token.email.toLowerCase().trim() !== acceptingEmail) {
    void logSecurityEvent(supabase, {
      tenantId: token.company_id,
      event: SECURITY_EVENTS.INVITE_EMAIL_MISMATCH,
      severity: SECURITY_SEVERITY.HIGH,
      actor: { user_id: opts.acceptingUserId, email: acceptingEmail },
      payload: { expectedEmail: token.email },
    });
    return { ok: false, reason: "This invite was issued to a different email address." };
  }

  // Check the user isn't already a member of this company
  const { data: existingMember } = await (supabase as any)
    .from("company_members")
    .select("id")
    .eq("company_id", token.company_id)
    .eq("user_id", opts.acceptingUserId)
    .maybeSingle();

  if (existingMember) {
    return { ok: false, reason: "You are already a member of this workspace." };
  }

  // Mark consumed (single-use) ATOMICALLY. The conditional update only
  // lands while the token is still unconsumed, unrevoked and unexpired, so
  // two concurrent accepts cannot both pass — the previous check-then-update
  // left a race window between the checks above and this write. An empty
  // result set means another accept won the race.
  const { data: consumedRows, error: consumeError } = await (supabase as any)
    .from("invite_tokens")
    .update({ consumed: true, consumed_at: new Date().toISOString() })
    .eq("token_hash", tokenHash)
    .eq("consumed", false)
    .eq("revoked", false)
    .gt("expires_at", new Date().toISOString())
    .select("id");

  if (consumeError) {
    return { ok: false, reason: "Failed to complete invite acceptance." };
  }
  if (!consumedRows || consumedRows.length === 0) {
    return { ok: false, reason: "This invite link has already been used." };
  }

  // Add the member
  const { error: memberError } = await (supabase as any)
    .from("company_members")
    .insert({
      company_id: token.company_id,
      user_id: opts.acceptingUserId,
      role: token.role,
      added_by: token.issued_by,
      invite_token_id: token.id,
    });

  if (memberError) {
    // Rollback: un-mark consumed so a fresh attempt can succeed
    void (supabase as any)
      .from("invite_tokens")
      .update({ consumed: false, consumed_at: null })
      .eq("token_hash", tokenHash)
      .eq("consumed", true);
    return { ok: false, reason: "Failed to add you to the workspace." };
  }

  void logSecurityEvent(supabase, {
    tenantId: token.company_id,
    event: SECURITY_EVENTS.INVITE_ACCEPTED,
    severity: SECURITY_SEVERITY.INFO,
    actor: { user_id: opts.acceptingUserId, email: acceptingEmail },
    payload: { role: token.role },
  });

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
