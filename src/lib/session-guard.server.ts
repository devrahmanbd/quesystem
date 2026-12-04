/**
 * Session revocation + assurance guards (auth & session enforcement round).
 *
 * Background: access tokens are stateless. `requireSupabaseAuth` validates a
 * token's signature and expiry (getClaims) but cannot see revocation: a
 * logged-out, admin-signed-out, session-deleted or post-issuance-banned
 * user's token kept passing until expiry. The database half of the fix is
 * migration 20261204140000 (public.current_session_active() +
 * the PostgREST db_pre_request hook public.enforce_active_session()).
 *
 * This module is the server-function half:
 *
 *   requireActiveSession — function middleware placed AFTER
 *   requireSupabaseAuth in the chain. When the caller's verified claims carry
 *   a session_id, it asks the database (via the caller's own RLS client)
 *   whether that session is still active and rejects when it is not, or when
 *   the check itself cannot be completed (fail-closed: the same posture as
 *   the PostgREST pre-request hook). Tokens without a session_id are not
 *   session-bound. An authenticated user token must carry a session ID.
 *
 *   requireAal2 / assertAal2 — assurance gate for sensitive surfaces. Reads
 *   the `aal` claim from the signature-verified token (claims are only
 *   trusted because requireSupabaseAuth verified them first) and rejects
 *   AAL1 sessions. WHICH surfaces must require AAL2 is a product policy
 *   decision (recorded as OD-AUTH-1 in the round handoff); this machinery is
 *   what those surfaces adopt when the policy lands.
 */
import { createMiddleware } from "@tanstack/react-start";

type GuardContext = {
  supabase?: {
    rpc: (
      fn: string,
      args?: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: unknown }>;
  };
  claims?: { session_id?: string; aal?: string; role?: string } | null;
};

/** True when the session bound to the caller's token is still active. */
export async function isCallerSessionActive(context: GuardContext): Promise<boolean> {
  const sessionId = context.claims?.session_id;
  if (!sessionId) return context.claims?.role !== "authenticated";
  if (!context.supabase) throw new Error("Unauthorized: Session validation unavailable");
  const { data, error } = await context.supabase.rpc("current_session_active");
  if (error) throw new Error("Unauthorized: Session validation failed");
  return data === true;
}

export const requireActiveSession = createMiddleware({ type: "function" }).server(
  async ({ next, context }) => {
    const active = await isCallerSessionActive(context as unknown as GuardContext);
    if (!active) {
      throw new Error("Unauthorized: Session is no longer active");
    }
    return next();
  },
);

/** Throws unless the verified claims carry aal = 'aal2' (MFA completed). */
export function assertAal2(context: GuardContext): void {
  if (context.claims?.aal !== "aal2") {
    throw new Error("Forbidden: Step-up authentication (AAL2) is required for this operation");
  }
}

export const requireAal2 = createMiddleware({ type: "function" }).server(
  async ({ next, context }) => {
    assertAal2(context as unknown as GuardContext);
    return next();
  },
);
