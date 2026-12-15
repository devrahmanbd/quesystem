/**
 * Phase 17 + Phase 27: Session Management + MFA page (/account/security)
 *
 * Allows users to:
 * - View all active sessions across devices
 * - Revoke individual sessions or all other sessions
 * - Legacy QUE authenticator retired; native provider MFA lives in dashboard security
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
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

// ── Server Functions ──

const passwordSchema = z.string().min(1).max(1024);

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

  const listSessionsFn = useServerFn(listSessionsServerFn);
  const revokeSessionsFn = useServerFn(revokeSessionsServerFn);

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

  // Mount-once loads; the loaders are read through refs so their
  // per-render identity can't re-trigger them.
  const loadSessionsRef = useRef(loadSessions);
  loadSessionsRef.current = loadSessions;

  useEffect(() => {
    void loadSessionsRef.current();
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

        {/* Legacy QUE authenticator retired (auth/ingress completion):
            it never gated sign-in. Native provider MFA is the factor. */}
        <div className="border-t border-[var(--qf-ink)]/10 pt-6 mt-6">
          <h2 className="text-lg font-semibold text-[var(--qf-ink)] mb-4">
            Two-Factor Authentication (2FA)
          </h2>
          <div className="p-4 rounded-lg border border-[var(--qf-ink)]/15 bg-card">
            <p className="text-sm text-[var(--qf-ink)]/70">
              The legacy QUE authenticator has been retired and no longer accepts enrollment or
              codes. Use the authentication provider factor in{" "}
              <a className="underline" href="/dashboard/security">
                Dashboard security settings
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
