/**
 * Phase 17 + Phase 27: Session Management + MFA page (/account/security)
 *
 * Allows users to:
 * - View all active sessions across devices
 * - Revoke individual sessions or all other sessions
 * - Toggle MFA enforcement (org admins)
 * - Enroll in TOTP-based 2FA
 * - Manage recovery codes
 * - See step-up authentication status
 */
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn, useServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { checkIsAdmin } from "@/lib/admin.functions";
import {
  listSessions,
  revokeSession,
  revokeAllOtherSessions,
  setMfaEnforcement,
  isMfaEnforced,
  type ActiveSession,
} from "@/lib/invite-hygiene.server";
import {
  startMfaEnrollment,
  completeMfaEnrollment,
  disableMfa,
  isMfaEnabled,
  getRemainingRecoveryCodes,
} from "@/lib/mfa-enrollment.server";
import { useState } from "react";
import { z } from "zod";

// ── Server Functions ──

const listSessionsServerFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return listSessions(context.supabase, { userId: context.userId });
  });

const revokeSessionServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ sessionId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    return revokeSession(context.supabase, {
      sessionId: data.sessionId,
      requestingUserId: context.userId,
    });
  });

const revokeAllOtherSessionsServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const sessions = await listSessions(context.supabase, { userId: context.userId });
    if (sessions.length === 0) return 0;
    const currentSession = sessions[0];
    return revokeAllOtherSessions(context.supabase, {
      userId: context.userId,
      keepSessionId: currentSession.id,
    });
  });

const toggleMfaServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ companyId: z.string().uuid(), enabled: z.boolean() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const isAdmin = await checkIsAdmin();
    if (!isAdmin) throw new Response("Admin access required", { status: 403 });
    return setMfaEnforcement(context.supabase, {
      companyId: data.companyId,
      enabled: data.enabled,
      toggledBy: context.userId,
    });
  });

const checkMfaServerFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ companyId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    return isMfaEnforced(context.supabase, { companyId: data.companyId });
  });

// Phase 27: TOTP MFA server functions

const startEnrollmentServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Get user email from profiles or auth
    const { data: profile } = await (context.supabase as any)
      .from("profiles")
      .select("email")
      .eq("id", context.userId)
      .maybeSingle();
    const email = profile?.email ?? context.claims?.email ?? "";
    return startMfaEnrollment(context.supabase, {
      userId: context.userId,
      email,
    });
  });

const completeEnrollmentServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ code: z.string().min(6).max(6) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    return completeMfaEnrollment(context.supabase, {
      userId: context.userId,
      code: data.code,
      companyId: "platform",
    });
  });

const disableMfaServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return disableMfa(context.supabase, {
      userId: context.userId,
      companyId: "platform",
    });
  });

const checkMfaEnabledServerFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const enabled = await isMfaEnabled(context.supabase, { userId: context.userId });
    const remaining = await getRemainingRecoveryCodes(context.supabase, { userId: context.userId });
    return { enabled, remaining };
  });

export const Route = createFileRoute("/_authenticated/account/security")({
  component: AccountSecurityPage,
});

// ── Helpers ──

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "Unknown";
  }
}

function guessDeviceFromUA(userAgent: string | null): string {
  if (!userAgent) return "Unknown device";
  const ua = userAgent.toLowerCase();
  if (ua.includes("mobile") || ua.includes("android") || ua.includes("iphone"))
    return "Mobile";
  if (ua.includes("tablet") || ua.includes("ipad")) return "Tablet";
  return "Desktop";
}

function guessBrowserFromUA(userAgent: string | null): string {
  if (!userAgent) return "Unknown";
  const ua = userAgent.toLowerCase();
  if (ua.includes("firefox")) return "Firefox";
  if (ua.includes("edg/")) return "Edge";
  if (ua.includes("chrome")) return "Chrome";
  if (ua.includes("safari")) return "Safari";
  return "Unknown";
}

// ── Component ──

export default function AccountSecurityPage() {
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [mfaEnforced, setMfaEnforcedState] = useState<boolean | null>(null);

  // Phase 27: TOTP state
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [mfaRemainingCodes, setMfaRemainingCodes] = useState(0);
  const [enrollmentSecret, setEnrollmentSecret] = useState<string | null>(null);
  const [enrollmentUri, setEnrollmentUri] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [enrollmentLoading, setEnrollmentLoading] = useState(false);

  const listSessionsFn = useServerFn(listSessionsServerFn);
  const revokeSessionFn = useServerFn(revokeSessionServerFn);
  const revokeAllOthersFn = useServerFn(revokeAllOtherSessionsServerFn);
  const toggleMfaFn = useServerFn(toggleMfaServerFn);
  const startEnrollmentFn = useServerFn(startEnrollmentServerFn);
  const completeEnrollmentFn = useServerFn(completeEnrollmentServerFn);
  const disableMfaFn = useServerFn(disableMfaServerFn);
  const checkMfaEnabledFn = useServerFn(checkMfaEnabledServerFn);

  const loadSessions = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listSessionsFn();
      setSessions(data);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load sessions");
    } finally {
      setLoading(false);
    }
  };

  const loadMfaStatus = async () => {
    try {
      const { enabled, remaining } = await checkMfaEnabledFn();
      setMfaEnabled(enabled);
      setMfaRemainingCodes(remaining);
    } catch {
      // Non-critical — don't block the page
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      const result = await revokeSessionFn({ data: { sessionId } });
      if (result.ok) {
        setSuccess("Session revoked successfully.");
        loadSessions();
      } else {
        setError(result.reason ?? "Failed to revoke session.");
      }
    } catch (e: any) {
      setError(e?.message ?? "Failed to revoke session.");
    }
  };

  const handleRevokeAllOthers = async () => {
    try {
      const count = await revokeAllOthersFn();
      setSuccess(`Revoked ${count} other session(s).`);
      loadSessions();
    } catch (e: any) {
      setError(e?.message ?? "Failed to revoke sessions.");
    }
  };

  const handleToggleMfa = async (companyId: string, enabled: boolean) => {
    try {
      const result = await toggleMfaFn({ data: { companyId, enabled } });
      if (result.ok) {
        setMfaEnforcedState(enabled);
        setSuccess(`MFA enforcement ${enabled ? "enabled" : "disabled"}.`);
      } else {
        setError(result.reason ?? "Failed to toggle MFA.");
      }
    } catch (e: any) {
      setError(e?.message ?? "Failed to toggle MFA.");
    }
  };

  const handleStartEnrollment = async () => {
    setEnrollmentLoading(true);
    setError(null);
    try {
      const result = await startEnrollmentFn();
      if (result.success && result.totpSecret && result.totpUri && result.recoveryCodes) {
        setEnrollmentSecret(result.totpSecret);
        setEnrollmentUri(result.totpUri);
        setRecoveryCodes(result.recoveryCodes);
        setSuccess("Scan the QR code with your authenticator app, then enter the 6-digit code below.");
      } else {
        setError(result.reason ?? "Failed to start enrollment.");
      }
    } catch (e: any) {
      setError(e?.message ?? "Failed to start enrollment.");
    } finally {
      setEnrollmentLoading(false);
    }
  };

  const handleCompleteEnrollment = async () => {
    setError(null);
    try {
      const result = await completeEnrollmentFn({ data: { code: verifyCode } });
      if (result.success) {
        setMfaEnabled(true);
        setEnrollmentSecret(null);
        setEnrollmentUri(null);
        setVerifyCode("");
        setSuccess("Two-factor authentication is now active. Save your recovery codes!");
        loadMfaStatus();
      } else {
        setError(result.reason ?? "Failed to verify code.");
      }
    } catch (e: any) {
      setError(e?.message ?? "Failed to verify code.");
    }
  };

  const handleDisableMfa = async () => {
    setError(null);
    try {
      const result = await disableMfaFn();
      if (result.success) {
        setMfaEnabled(false);
        setMfaRemainingCodes(0);
        setSuccess("Two-factor authentication has been disabled.");
      } else {
        setError(result.reason ?? "Failed to disable MFA.");
      }
    } catch (e: any) {
      setError(e?.message ?? "Failed to disable MFA.");
    }
  };

  return (
    <div className="min-h-screen bg-[var(--qf-paper)]">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold font-display text-[var(--qf-ink)]">
            Account Security
          </h1>
          <p className="text-sm text-[var(--qf-ink)]/60 mt-1">
            Manage your sessions, authentication, and security settings.
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-4 p-3 rounded-lg bg-green-500/10 border border-green-500/30 text-green-300 text-sm">
            {success}
          </div>
        )}

        {/* Active Sessions */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-[var(--qf-ink)]">
              Active Sessions
            </h2>
            <div className="flex gap-2">
              <button
                onClick={loadSessions}
                className="text-sm px-3 py-1.5 rounded-md border border-[var(--qf-ink)]/20 hover:bg-[var(--qf-ink)]/5 transition-colors"
              >
                Refresh
              </button>
              {sessions.length > 1 && (
                <button
                  onClick={handleRevokeAllOthers}
                  className="text-sm px-3 py-1.5 rounded-md bg-[var(--qf-ink)] text-white hover:bg-[var(--qf-ink)]/90 transition-colors"
                >
                  Revoke All Others
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="text-sm text-[var(--qf-ink)]/50 py-8 text-center">
              Loading sessions...
            </div>
          ) : sessions.length === 0 ? (
            <div className="text-sm text-[var(--qf-ink)]/50 py-8 text-center">
              No active sessions found.
            </div>
          ) : (
            <div className="space-y-3">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className={`p-4 rounded-lg border ${
                    session.is_current
                      ? "border-[var(--qf-acid)] bg-[var(--qf-acid)]/5"
                      : "border-[var(--qf-ink)]/15 bg-card"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm font-medium text-[var(--qf-ink)]">
                          {guessDeviceFromUA(session.user_agent)} ·{" "}
                          {guessBrowserFromUA(session.user_agent)}
                        </span>
                        {session.is_current && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--qf-acid)] text-[var(--qf-ink)] font-medium">
                            Current
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--qf-ink)]/50 space-y-0.5">
                        <p>IP: {session.ip ?? "Unknown"}</p>
                        <p>Started: {formatDateTime(session.created_at)}</p>
                        {session.last_active_at && (
                          <p>
                            Last active: {formatDateTime(session.last_active_at)}
                          </p>
                        )}
                      </div>
                    </div>
                    {!session.is_current && (
                      <button
                        onClick={() => handleRevokeSession(session.id)}
                        className="text-xs px-3 py-1.5 rounded-md border border-red-500/30 text-red-300 hover:bg-red-500/10 transition-colors"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* MFA Settings (org admins) */}
        <div className="border-t border-[var(--qf-ink)]/10 pt-6">
          <h2 className="text-lg font-semibold text-[var(--qf-ink)] mb-4">
            Multi-Factor Authentication
          </h2>
          <div className="p-4 rounded-lg border border-[var(--qf-ink)]/15 bg-card">
            <p className="text-sm text-[var(--qf-ink)]/70 mb-3">
              Require all workspace members to use multi-factor authentication.
              This protects against account takeover even if a member's password
              is compromised.
            </p>
            <div className="flex items-center gap-3">
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={mfaEnforced ?? false}
                  onChange={(e) =>
                    handleToggleMfa("00000000-0000-0000-0000-000000000000", e.target.checked)
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-[var(--qf-ink)]/60 peer-focus:ring-2 peer-focus:ring-[var(--qf-acid)]/50 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[var(--qf-ink)]/40 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--qf-acid)]"></div>
              </label>
              <span className="text-sm font-medium text-[var(--qf-ink)]">
                {mfaEnforced ? "Enforced" : "Not enforced"}
              </span>
            </div>
            <p className="text-xs text-[var(--qf-ink)]/40 mt-2">
              Requires admin access to toggle. Changes are logged to the security
              audit trail.
            </p>
          </div>
        </div>

        {/* Phase 27: Two-Factor Authentication (2FA) Enrollment */}
        <div className="border-t border-[var(--qf-ink)]/10 pt-6 mt-6">
          <h2 className="text-lg font-semibold text-[var(--qf-ink)] mb-4">
            Two-Factor Authentication (2FA)
          </h2>
          <div className="p-4 rounded-lg border border-[var(--qf-ink)]/15 bg-card">
            <p className="text-sm text-[var(--qf-ink)]/70 mb-4">
              Protect your account with a time-based one-time password (TOTP).
              After enabling, you'll need to enter a 6-digit code from your
              authenticator app (Google Authenticator, Authy, 1Password, etc.)
              each time you sign in.
            </p>

            {mfaEnabled ? (
              /* MFA is active */
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-500/15 text-green-300">
                    Active
                  </span>
                  <span className="text-sm text-[var(--qf-ink)]/60">
                    {mfaRemainingCodes} recovery code(s) remaining
                  </span>
                </div>
                <button
                  onClick={handleDisableMfa}
                  className="text-sm px-4 py-2 rounded-md border border-red-500/30 text-red-300 hover:bg-red-500/10 transition-colors"
                >
                  Disable 2FA
                </button>
                <p className="text-xs text-[var(--qf-ink)]/40 mt-2">
                  Disabling 2FA removes your TOTP secret and all recovery codes.
                  If your organization enforces MFA, you may be unable to re-enable it.
                </p>
              </div>
            ) : enrollmentSecret ? (
              /* Enrollment in progress — show QR + verify */
              <div>
                <div className="mb-4">
                  <p className="text-sm font-medium text-[var(--qf-ink)] mb-2">
                    Step 1: Scan this QR code with your authenticator app
                  </p>
                  <div className="p-4 bg-card border border-[var(--qf-ink)]/15 rounded-lg inline-block">
                    <p className="text-xs font-mono text-[var(--qf-ink)]/60 break-all max-w-[300px]">
                      {enrollmentUri}
                    </p>
                    <p className="text-xs text-[var(--qf-ink)]/40 mt-2">
                      Or manually enter: <code className="font-mono bg-muted px-1 rounded">{enrollmentSecret}</code>
                    </p>
                  </div>
                </div>

                {recoveryCodes && (
                  <div className="mb-4 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30">
                    <p className="text-sm font-medium text-amber-300 mb-2">
                      ⚠️ Save these recovery codes — they're shown once only:
                    </p>
                    <div className="grid grid-cols-2 gap-1">
                      {recoveryCodes.map((code) => (
                        <code key={code} className="text-xs font-mono bg-card px-2 py-1 rounded border border-amber-500/25">
                          {code}
                        </code>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mb-3">
                  <p className="text-sm font-medium text-[var(--qf-ink)] mb-2">
                    Step 2: Enter the 6-digit code from your app
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="000000"
                      maxLength={6}
                      className="flex-1 px-3 py-2 rounded-md border border-[var(--qf-ink)]/20 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[var(--qf-acid)]/50"
                    />
                    <button
                      onClick={handleCompleteEnrollment}
                      disabled={verifyCode.length !== 6}
                      className="px-4 py-2 rounded-md bg-[var(--qf-acid)] text-[var(--qf-ink)] font-medium text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[var(--qf-acid)]/90 transition-colors"
                    >
                      Verify & Enable
                    </button>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setEnrollmentSecret(null);
                    setEnrollmentUri(null);
                    setRecoveryCodes(null);
                    setVerifyCode("");
                  }}
                  className="text-xs text-[var(--qf-ink)]/50 hover:text-[var(--qf-ink)]/70"
                >
                  Cancel enrollment
                </button>
              </div>
            ) : (
              /* MFA not active, not enrolling */
              <button
                onClick={handleStartEnrollment}
                disabled={enrollmentLoading}
                className="text-sm px-4 py-2 rounded-md bg-[var(--qf-ink)] text-white hover:bg-[var(--qf-ink)]/90 transition-colors disabled:opacity-50"
              >
                {enrollmentLoading ? "Generating..." : "Set up 2FA"}
              </button>
            )}
          </div>
        </div>

        {/* Step-up status */}
        <div className="border-t border-[var(--qf-ink)]/10 pt-6 mt-6">
          <h2 className="text-lg font-semibold text-[var(--qf-ink)] mb-2">
            Sensitive Actions
          </h2>
          <p className="text-sm text-[var(--qf-ink)]/60">
            Changing your password, adding workspace members, disconnecting
            calendar integrations, and modifying billing require re-authentication
            within the last 15 minutes. This prevents unauthorized changes from
            a compromised session.
          </p>
        </div>
      </div>
    </div>
  );
}
