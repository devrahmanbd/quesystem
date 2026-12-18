/**
 * QUE Platform Control Plane — the one super-admin boundary.
 *
 * Every control-plane server function must pass ALL of:
 *   1. requireSupabaseAuth      (verified token; auth-middleware)
 *   2. requireActiveSession     (session not revoked; session-guard.server)
 *   3. requireAal2              (native MFA step-up; session-guard.server)
 *   4. assertSuperAdmin(context) in the handler — DB role AND code allowlist
 *
 * (1)-(3) are middleware, declared on each server function so the chain is
 * visible at the definition site (and pinned by
 * tests/unit/auth-ingress-completion.test.ts). (4) is this module: before
 * Wave 1 each admin module hand-rolled its own has_role check and only
 * admin.functions.ts also enforced the email allowlist, so a stray
 * super_admin row would have opened observability, backups, platform
 * settings and more. New control-plane modules import from here; existing
 * modules migrate wave by wave (see docs/handoffs/control-plane-recon.md).
 *
 * The allowlist is defense in depth, not the primary control: has_role is
 * the DB authority, the allowlist bounds the blast radius of a bad role
 * assignment. Changing it is a code change + review, never a DB edit.
 * src/routes/auth.tsx carries a client-side copy for post-login routing
 * only; it grants nothing.
 */
import { assertAal2 } from "@/lib/session-guard.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const SUPER_ADMIN_EMAIL_ALLOWLIST: ReadonlySet<string> = new Set([
  "admin@qubickle.com",
  "devrahmanbd@gmail.com",
]);

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  return !!email && SUPER_ADMIN_EMAIL_ALLOWLIST.has(email.toLowerCase());
}

/** The server-function context this guard needs (auth-middleware shape). */
export interface SuperAdminContext {
  supabase: SupabaseClient<Database>;
  userId: string;
  claims?: { aal?: string; session_id?: string; role?: string } | null;
}

export interface SuperAdminAccess {
  /** Role + allowlist pass (regardless of assurance level). */
  eligible: boolean;
  /** Eligible AND AAL2 — may use control-plane surfaces now. */
  isAdmin: boolean;
  /** Eligible but AAL1 — direct to MFA enrollment/step-up, not a dead end. */
  mfaRequired: boolean;
}

/**
 * Non-throwing probe for UI gating (checkIsAdmin). Fails closed: any RPC
 * error, missing user, or non-allowlisted email reads as not eligible.
 * Never use this as the authorization check for a mutation — use
 * assertSuperAdmin, which throws.
 */
export async function getSuperAdminAccess(context: SuperAdminContext): Promise<SuperAdminAccess> {
  const denied: SuperAdminAccess = { eligible: false, isAdmin: false, mfaRequired: false };
  const { data: roleData, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "super_admin",
  });
  if (error || roleData !== true) return denied;

  const { data: userData } = await context.supabase.auth.getUser();
  if (!isSuperAdminEmail(userData?.user?.email)) return denied;

  const aal2 = context.claims?.aal === "aal2";
  return { eligible: true, isAdmin: aal2, mfaRequired: !aal2 };
}

/**
 * Throwing guard for control-plane handlers. Enforces AAL2 from the
 * verified claims (defense in depth behind the requireAal2 middleware),
 * the super_admin role, and the email allowlist. Active-session is the
 * requireActiveSession middleware's job and must precede this call.
 */
export async function assertSuperAdmin(context: SuperAdminContext): Promise<void> {
  assertAal2(context as { claims?: { aal?: string } | null });
  const access = await getSuperAdminAccess(context);
  if (!access.eligible) {
    console.error(
      `[SECURITY] Non-allowlisted or non-super-admin user attempted control-plane access. userId=${context.userId}`,
    );
    throw new Response("Forbidden", { status: 403 });
  }
}
