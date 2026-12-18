/** Wave 4: Security & Access — posture, MFA, allowlist, erasure, sessions. */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getSecurityPosture } from "@/lib/control-security.functions";
import { adminRevokeUserSessions } from "@/lib/admin.functions";
import { Field, Notice, SectionCard, btnCls, fmtDate, inputCls, primaryBtnCls } from "./admin-ui";

export function SecurityPanel() {
  const [notice, setNotice] = useState<string | null>(null);
  const postureFn = useServerFn(getSecurityPosture);
  const { data } = useQuery({ queryKey: ["control-security"], queryFn: () => postureFn() });

  return (
    <div className="space-y-4">
      <Notice text={notice} />
      <p className="text-sm text-muted-foreground">{data?.aalNote}</p>

      <SectionCard title="Critical security events" section={data?.criticalEvents}>
        {(c) => (
          <div className="space-y-2 text-sm">
            <p>{c.critical7d} critical event(s) in the last 7 days.</p>
            <ul className="space-y-1">
              {c.recent.map((e) => (
                <li key={e.id} className="font-mono text-xs">
                  {fmtDate(e.created_at)} · {e.event} · {e.severityLabel}
                  {e.correlation ? ` · ${e.correlation}` : ""}
                </li>
              ))}
              {c.recent.length === 0 && (
                <li className="text-muted-foreground">No high/critical events recorded.</li>
              )}
            </ul>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Super-admin AAL / MFA posture" section={data?.mfaPosture}>
        {(admins) => (
          <ul className="space-y-2 text-sm">
            {admins.map((a) => (
              <li key={a.userId} className="rounded-lg border border-border p-3">
                {a.email ?? a.userId} · allowlisted:{" "}
                {a.allowlisted ? "yes" : "NO — role without allowlist cannot use this console"}
                {" · "}verified MFA factors:{" "}
                {a.mfaFactorCount === null ? "unknown" : a.mfaFactorCount}
                {" · "}last sign-in {fmtDate(a.lastSignInAt)}
                {a.detail && (
                  <span className="block text-xs text-muted-foreground">{a.detail}</span>
                )}
              </li>
            ))}
            {admins.length === 0 && (
              <li className="text-muted-foreground">No super_admin role rows found.</li>
            )}
          </ul>
        )}
      </SectionCard>

      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="font-display text-lg">Super-admin allowlist (read-only)</h3>
        <ul className="mt-2 text-sm">
          {(data?.allowlist.emails ?? []).map((e) => (
            <li key={e} className="font-mono text-xs">
              {e}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">{data?.allowlist.note}</p>
      </div>

      <SectionCard title="Permission & role overview" section={data?.roleOverview}>
        {(r) => (
          <div className="grid gap-3 text-sm sm:grid-cols-3">
            <div>{r.permissionCount} permissions defined</div>
            <div>
              Grants by role:
              <ul>
                {r.grantsByRole.map((g) => (
                  <li key={g.role}>
                    {g.role}: {g.grants}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              Users by role:
              <ul>
                {r.usersByRole.map((g) => (
                  <li key={g.role}>
                    {g.role}: {g.users}
                  </li>
                ))}
              </ul>
            </div>
            <p className="text-xs text-muted-foreground sm:col-span-3">
              Edit the matrix at{" "}
              <a className="underline" href="/admin/permissions">
                /admin/permissions
              </a>{" "}
              (kept live).
            </p>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Erasure queue" section={data?.erasureQueue}>
        {(q) => (
          <div className="space-y-2 text-sm">
            <p>
              {q.byStatus.map((s) => `${s.status}: ${s.count}`).join(" · ") ||
                "No erasure requests."}
            </p>
            <ul className="space-y-1">
              {q.recent.map((r) => (
                <li key={r.id}>
                  {fmtDate(r.requested_at)} · {r.request_type} · {r.status}
                </li>
              ))}
            </ul>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Abuse & blocklists" section={data?.abuse}>
        {(a) => (
          <p className="text-sm">
            {a.openAbuseReports} open abuse report(s) · {a.blocklistEntries7d} blocklist entr
            {a.blocklistEntries7d === 1 ? "y" : "ies"} in the last 7 days.
          </p>
        )}
      </SectionCard>

      <RevokeSessionsForm onNotice={setNotice} />
    </div>
  );
}

function RevokeSessionsForm({ onNotice }: { onNotice: (t: string) => void }) {
  const revokeFn = useServerFn(adminRevokeUserSessions);
  const [targetUserId, setTargetUserId] = useState("");
  const mutate = useMutation({
    mutationFn: () => revokeFn({ data: { targetUserId } }),
    onSuccess: (r) => onNotice(`Revoked ${r.revokedSessions} session(s) for ${r.targetUserId}.`),
    onError: (e) => onNotice(e instanceof Error ? e.message : "Revoke failed"),
  });
  return (
    <form
      className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm("Revoke every session for this user? They will be signed out everywhere."))
          mutate.mutate();
      }}
    >
      <h3 className="font-display text-lg sm:col-span-2">Revoke user sessions</h3>
      <Field label="Target user ID">
        <input
          className={`${inputCls} w-full`}
          value={targetUserId}
          onChange={(e) => setTargetUserId(e.target.value)}
          required
        />
      </Field>
      <div className="flex items-end">
        <button className={primaryBtnCls} disabled={mutate.isPending}>
          {mutate.isPending ? "Revoking…" : "Revoke sessions"}
        </button>
      </div>
      <p className="text-xs text-muted-foreground sm:col-span-2">
        Self-targeting is refused server-side. <span className="hidden">{btnCls}</span>
      </p>
    </form>
  );
}
