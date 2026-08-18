/**
 * Phase 17: Session Management page (/account/security)
 *
 * Allows users to:
 * - View all active sessions across devices
 * - Revoke individual sessions or all other sessions
 * - Toggle MFA enforcement (org admins)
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
import { useState } from "react";
import { z } from "zod";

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

export const Route = createFileRoute("/_authenticated/account/security")({
  component: AccountSecurityPage,
});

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

export default function AccountSecurityPage() {
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [mfaEnforced, setMfaEnforcedState] = useState<boolean | null>(null);

  const listSessionsFn = useServerFn(listSessionsServerFn);
  const revokeSessionFn = useServerFn(revokeSessionServerFn);
  const revokeAllOthersFn = useServerFn(revokeAllOtherSessionsServerFn);
  const toggleMfaFn = useServerFn(toggleMfaServerFn);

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
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-4 p-3 rounded-lg bg-green-50 border border-green-200 text-green-800 text-sm">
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
                      : "border-[var(--qf-ink)]/10 bg-white"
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
                        className="text-xs px-3 py-1.5 rounded-md border border-red-200 text-red-700 hover:bg-red-50 transition-colors"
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
          <div className="p-4 rounded-lg border border-[var(--qf-ink)]/10 bg-white">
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
                <div className="w-11 h-6 bg-gray-200 peer-focus:ring-2 peer-focus:ring-[var(--qf-acid)]/50 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--qf-acid)]"></div>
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
