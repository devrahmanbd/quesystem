/**
 * Phase 17 + Phase 27: Session Management + MFA page (/account/security)
 *
 * Allows users to:
 * - View all active sessions across devices
 * - Revoke individual sessions or all other sessions
 * - Enroll and remove the QUE authenticator factor
 * - Receive recovery codes during enrollment
 */
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn, useServerFn } from "@tanstack/react-start";
import { CustomerShell } from "@/components/customer-shell";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ActiveSession } from "@/lib/invite-hygiene.server";
import {
  requireFreshAccountPassword,
  requireLiveAccountSession,
  revokeVerifiedAccountSessions,
} from "@/lib/account-credential.server";
import { applyMfaCode, readMfaStatus, startMfaEnrollment } from "@/lib/mfa-enrollment.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

// ── Server Functions ──

const passwordSchema = z.string().min(1).max(1024);
const codeSchema = z.object({ code: z.string().regex(/^\d{6}$/) });

const listSessionsServerFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireLiveAccountSession(context.supabase);
    const { data, error } = await (context.supabase as SupabaseClient).rpc(
      "list_my_account_auth_sessions",
    );
    if (error || !Array.isArray(data)) throw new Error("Sessions could not be loaded.");
    return data as ActiveSession[];
  });

const revokeSessionsServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        sessionId: z.string().uuid().nullable(),
        password: passwordSchema,
      })
      .parse(input),
  )
  .handler(async ({ context, data }) => {
    const session = z.string().uuid().safeParse(context.claims.session_id);
    if (!session.success || data.sessionId === session.data) {
      throw new Error("Use Sign out to end the current session.");
    }
    await requireFreshAccountPassword(context.supabase, context.userId, data.password);
    return revokeVerifiedAccountSessions(context.userId, session.data, data.sessionId);
  });

const startEnrollmentServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ password: passwordSchema }).parse(input))
  .handler(async ({ context, data }) => {
    const email = await requireFreshAccountPassword(
      context.supabase,
      context.userId,
      data.password,
    );
    return startMfaEnrollment({ userId: context.userId, email });
  });

const completeEnrollmentServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => codeSchema.parse(input))
  .handler(async ({ context, data }) => {
    await requireLiveAccountSession(context.supabase);
    return applyMfaCode(context.userId, data.code, "activate");
  });

const disableMfaServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => codeSchema.parse(input))
  .handler(async ({ context, data }) => {
    await requireLiveAccountSession(context.supabase);
    return applyMfaCode(context.userId, data.code, "disable");
  });

const checkMfaEnabledServerFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireLiveAccountSession(context.supabase);
    return readMfaStatus(context.userId);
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
  if (ua.includes("mobile") || ua.includes("android") || ua.includes("iphone")) return "Mobile";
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
  return (
    <CustomerShell>
      <AccountSecurityContent />
    </CustomerShell>
  );
}

function AccountSecurityContent() {
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [mfaStatusUnavailable, setMfaStatusUnavailable] = useState(false);
  const [mfaStatusLoaded, setMfaStatusLoaded] = useState(false);

  // Phase 27: TOTP state
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [mfaRemainingCodes, setMfaRemainingCodes] = useState(0);
  const [enrollmentSecret, setEnrollmentSecret] = useState<string | null>(null);
  const [enrollmentUri, setEnrollmentUri] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [enrollmentLoading, setEnrollmentLoading] = useState(false);

  const listSessionsFn = useServerFn(listSessionsServerFn);
  const revokeSessionsFn = useServerFn(revokeSessionsServerFn);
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
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load sessions");
    } finally {
      setLoading(false);
    }
  };

  const loadMfaStatus = async () => {
    try {
      const { enabled, remaining } = await checkMfaEnabledFn();
      setMfaStatusUnavailable(false);
      setMfaEnabled(enabled);
      setMfaRemainingCodes(remaining);
    } catch {
      setMfaStatusUnavailable(true);
    } finally {
      setMfaStatusLoaded(true);
    }
  };

  // Mount-once loads; the loaders are read through refs so their
  // per-render identity can't re-trigger them.
  const loadSessionsRef = useRef(loadSessions);
  loadSessionsRef.current = loadSessions;
  const loadMfaStatusRef = useRef(loadMfaStatus);
  loadMfaStatusRef.current = loadMfaStatus;

  useEffect(() => {
    void loadSessionsRef.current();
    void loadMfaStatusRef.current();
  }, []);

  const handleRevokeSession = async (sessionId: string | null) => {
    if (!password) {
      setError("Enter your current password to revoke a session.");
      return;
    }
    setError(null);
    setSuccess(null);
    const credential = password;
    setPassword("");
    try {
      const count = await revokeSessionsFn({ data: { sessionId, password: credential } });
      if (sessionId && count !== 1) {
        setError("The session was not found or already ended.");
        return;
      } else {
        setSuccess(sessionId ? "Session revoked." : `Revoked ${count} other session(s).`);
      }
      void loadSessions();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Failed to revoke sessions.");
    }
  };

  const handleStartEnrollment = async () => {
    setEnrollmentLoading(true);
    setError(null);
    try {
      if (!password) {
        setError("Enter your current password to start enrollment.");
        return;
      }
      const credential = password;
      setPassword("");
      const result = await startEnrollmentFn({ data: { password: credential } });
      if (result.success && result.totpSecret && result.totpUri && result.recoveryCodes) {
        setEnrollmentSecret(result.totpSecret);
        setEnrollmentUri(result.totpUri);
        setRecoveryCodes(result.recoveryCodes);
        setSuccess(
          "Scan the QR code with your authenticator app, then enter the 6-digit code below.",
        );
      } else {
        setError(result.reason ?? "Failed to start enrollment.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start enrollment.");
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
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to verify code.");
    }
  };

  const handleDisableMfa = async () => {
    setError(null);
    try {
      const code = verifyCode;
      setVerifyCode("");
      if (!/^\d{6}$/.test(code)) {
        setError("Enter a fresh 6-digit authenticator code to disable the factor.");
        return;
      }
      const result = await disableMfaFn({ data: { code } });
      if (result.success) {
        setMfaEnabled(false);
        setMfaRemainingCodes(0);
        setSuccess("Two-factor authentication has been disabled.");
      } else {
        setError(result.reason ?? "Failed to disable MFA.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to disable MFA.");
    }
  };

  return (
    <div className="max-w-4xl">
      <div>
        <div className="mb-8">
          <h1 className="text-2xl font-bold font-display text-[var(--qf-ink)]">Account Security</h1>
          <p className="text-sm text-[var(--qf-ink)]/60 mt-1">
            Manage your sessions, authentication, and security settings.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-4 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">
            {success}
          </div>
        )}

        <label className="block max-w-sm text-sm">
          Current password for session revocation or authenticator setup
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1 w-full rounded-md border bg-background px-3 py-2"
          />
        </label>

        {/* Active Sessions */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-[var(--qf-ink)]">Active Sessions</h2>
            <div className="flex gap-2">
              <button
                onClick={loadSessions}
                className="text-sm px-3 py-1.5 rounded-md border border-[var(--qf-ink)]/20 hover:bg-[var(--qf-ink)]/5 transition-colors"
              >
                Refresh
              </button>
              {sessions.length > 1 && (
                <button
                  onClick={() => void handleRevokeSession(null)}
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
                  className={`p-4 rounded-lg border ${session.is_current ? "border-blue-600 bg-blue-50" : "border-stone-200 bg-white"}`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm font-medium text-[var(--qf-ink)]">
                          {guessDeviceFromUA(session.user_agent)} ·{" "}
                          {guessBrowserFromUA(session.user_agent)}
                        </span>
                        {session.is_current && (
                          <span className="rounded-full bg-blue-700 px-2 py-0.5 text-xs font-medium text-white">
                            Current
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--qf-ink)]/50 space-y-0.5">
                        <p>IP: {session.ip ?? "Unknown"}</p>
                        <p>Started: {formatDateTime(session.created_at)}</p>
                        {session.last_active_at && (
                          <p>Last active: {formatDateTime(session.last_active_at)}</p>
                        )}
                      </div>
                    </div>
                    {!session.is_current && (
                      <button
                        onClick={() => handleRevokeSession(session.id)}
                        className="rounded-md border border-red-300 px-3 py-1.5 text-xs text-red-700 transition-colors hover:bg-red-50"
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

        {/* Phase 27: Two-Factor Authentication (2FA) Enrollment */}
        <div className="border-t border-[var(--qf-ink)]/10 pt-6 mt-6">
          <h2 className="text-lg font-semibold text-[var(--qf-ink)] mb-4">
            Two-Factor Authentication (2FA)
          </h2>
          <div className="p-4 rounded-lg border border-[var(--qf-ink)]/15 bg-card">
            <p className="text-sm text-[var(--qf-ink)]/70 mb-4">
              Manage the QUE authenticator factor and its backup codes. Sign-in verification is
              managed by the authentication provider.
            </p>

            {!mfaStatusLoaded ? (
              <p role="status">Loading authenticator status…</p>
            ) : mfaStatusUnavailable ? (
              <div role="alert">
                <p>Authenticator status could not be verified.</p>
                <button type="button" className="underline" onClick={() => void loadMfaStatus()}>
                  Try again
                </button>
              </div>
            ) : mfaEnabled ? (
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
                <label className="mb-3 block max-w-xs text-sm">
                  Fresh authenticator code
                  <input
                    value={verifyCode}
                    onChange={(event) => setVerifyCode(event.target.value)}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2"
                  />
                </label>
                <button
                  onClick={handleDisableMfa}
                  className="text-sm px-4 py-2 rounded-md border border-red-500/30 text-red-300 hover:bg-red-500/10 transition-colors"
                >
                  Disable 2FA
                </button>
                <p className="text-xs text-[var(--qf-ink)]/40 mt-2">
                  Removing this factor also removes its recovery codes.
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
                      Or manually enter:{" "}
                      <code className="font-mono bg-muted px-1 rounded">{enrollmentSecret}</code>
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
                        <code
                          key={code}
                          className="text-xs font-mono bg-card px-2 py-1 rounded border border-amber-500/25"
                        >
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
      </div>
    </div>
  );
}
