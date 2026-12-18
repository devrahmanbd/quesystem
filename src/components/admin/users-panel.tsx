/** Wave 3: Users & Teams — global directory, detail, governed actions. */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminRevokeUserSessions } from "@/lib/admin.functions";
import {
  adminAddMembership,
  adminChangeMembershipRole,
  adminInviteOrCreateUser,
  adminRemoveMembership,
  adminSetUserSuspended,
  adminStartUserErasure,
  adminUpdateUserProfile,
  getUserDetail,
  listUsersDirectory,
} from "@/lib/control-users.functions";
import { TablePager } from "@/components/admin/table-pager";

const inputCls = "min-h-11 rounded-lg border border-border bg-background px-3 text-sm";
const btnCls =
  "inline-flex min-h-11 items-center rounded-md border border-border px-3 text-sm hover:bg-accent disabled:opacity-50";

export function UsersPanel() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<
    "all" | "super_admin" | "owner" | "manager" | "staff" | "customer" | "none"
  >("all");
  const [status, setStatus] = useState<"all" | "active" | "suspended" | "unverified">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteMode, setInviteMode] = useState<"invite" | "create">("invite");
  const [reason, setReason] = useState("");

  const listFn = useServerFn(listUsersDirectory);
  const inviteFn = useServerFn(adminInviteOrCreateUser);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["control-users", page, search, role, status],
    queryFn: () =>
      listFn({ data: { page, pageSize: 25, search: search || undefined, role, status } }),
  });
  const inviteM = useMutation({
    mutationFn: () => inviteFn({ data: { email: inviteEmail, mode: inviteMode, reason } }),
    onSuccess: (r) => {
      setNotice(`User ${inviteMode === "invite" ? "invited" : "created"}: ${r.userId}`);
      qc.invalidateQueries({ queryKey: ["control-users"] });
    },
    onError: (e) => setNotice(e instanceof Error ? e.message : "Invite failed."),
  });

  return (
    <div className="space-y-4">
      {notice && (
        <p role="status" className="rounded-lg border border-border bg-card px-3 py-2 text-sm">
          {notice}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Search users"
          placeholder="Search email, name, or auth id"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className={inputCls}
        />
        <select
          aria-label="Role filter"
          value={role}
          onChange={(e) => {
            setRole(e.target.value as typeof role);
            setPage(1);
          }}
          className={inputCls}
        >
          <option value="all">All roles</option>
          <option value="super_admin">super_admin (user_roles)</option>
          <option value="owner">owner (user_roles)</option>
          <option value="manager">manager (company_members)</option>
          <option value="staff">staff (user_roles)</option>
          <option value="customer">customer (customer_accounts)</option>
          <option value="none">No identity rows</option>
        </select>
        <select
          aria-label="Status filter"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as typeof status);
            setPage(1);
          }}
          className={inputCls}
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended (banned)</option>
          <option value="unverified">Email unverified</option>
        </select>
      </div>
      {data?.scanCapped && (
        <p className="text-xs text-muted-foreground">
          Filtered scan capped at {data.scannedAuthUsers} auth users; narrow the search for exact
          results.
        </p>
      )}
      <div className="rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Identity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last sign-in</th>
                <th className="px-4 py-3 text-right">Detail</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    Loading users…
                  </td>
                </tr>
              )}
              {isError && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-destructive">
                    User directory unavailable.
                  </td>
                </tr>
              )}
              {data?.rows.map((u) => (
                <tr key={u.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <span className="font-medium">{u.displayName ?? u.email ?? u.id}</span>
                    <span className="block text-xs text-muted-foreground">
                      {u.email ?? "no email"} · {u.id}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {u.globalRoles.length > 0 && (
                      <span className="block">user_roles: {u.globalRoles.join(", ")}</span>
                    )}
                    {u.memberships.map((m) => (
                      <span key={m.membershipId} className="block">
                        company_members: {m.role} @ {m.companyName ?? m.companyId}
                      </span>
                    ))}
                    {u.staffProfiles.length > 0 && (
                      <span className="block">staff profile ×{u.staffProfiles.length}</span>
                    )}
                    {u.customerAccounts.length > 0 && (
                      <span className="block">customer account ×{u.customerAccounts.length}</span>
                    )}
                    {u.globalRoles.length === 0 &&
                      u.memberships.length === 0 &&
                      u.customerAccounts.length === 0 &&
                      "—"}
                  </td>
                  <td className="px-4 py-3">
                    {u.suspended ? (
                      <span className="rounded bg-destructive/10 px-2 py-0.5 text-xs text-destructive">
                        Suspended
                      </span>
                    ) : u.emailConfirmedAt ? (
                      <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-600">
                        Verified
                      </span>
                    ) : (
                      <span className="rounded bg-amber-500/10 px-2 py-0.5 text-xs text-amber-600">
                        Unverified
                      </span>
                    )}
                    <span className="block text-xs text-muted-foreground">
                      MFA factors: {u.mfaFactorCount === null ? "unknown" : u.mfaFactorCount}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {u.lastSignInAt ? new Date(u.lastSignInAt).toLocaleString() : "never / unknown"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      className={btnCls}
                      onClick={() => setSelectedId(selectedId === u.id ? null : u.id)}
                    >
                      {selectedId === u.id ? "Close" : "Open"}
                    </button>
                  </td>
                </tr>
              ))}
              {data && data.rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    No users match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {data && data.total !== null && data.pageCount !== null && (
          <TablePager
            page={data.page}
            pageCount={data.pageCount}
            total={data.total}
            pageSize={data.pageSize}
            onPageChange={setPage}
            label="users"
          />
        )}
      </div>

      <section
        aria-label="Invite or create user"
        className="rounded-xl border border-border bg-card p-4"
      >
        <h2 className="mb-2 text-sm font-semibold">Invite / create user</h2>
        <div className="flex flex-wrap gap-2">
          <input
            aria-label="Email"
            type="email"
            placeholder="email@example.com"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            className={inputCls}
          />
          <select
            aria-label="Mode"
            value={inviteMode}
            onChange={(e) => setInviteMode(e.target.value as typeof inviteMode)}
            className={inputCls}
          >
            <option value="invite">Invite by email</option>
            <option value="create">Create (unconfirmed)</option>
          </select>
          <input
            aria-label="Reason"
            placeholder="Reason (audited, required)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={inputCls}
          />
          <button
            type="button"
            className={btnCls}
            disabled={!inviteEmail || reason.trim().length < 3 || inviteM.isPending}
            onClick={() => inviteM.mutate()}
          >
            Submit
          </button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Super-admin assignment is not available here by design; it stays a reviewed code/DB
          operation.
        </p>
      </section>

      {selectedId && <UserDetail userId={selectedId} onNotice={setNotice} />}
    </div>
  );
}

function UserDetail({ userId, onNotice }: { userId: string; onNotice: (s: string) => void }) {
  const qc = useQueryClient();
  const detailFn = useServerFn(getUserDetail);
  const {
    data: d,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["control-user-detail", userId],
    queryFn: () => detailFn({ data: { userId } }),
  });
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [memberRole, setMemberRole] = useState<"owner" | "manager" | "staff">("staff");
  const [managerScope, setManagerScope] = useState<"company" | "location">("company");
  const [managerLocationId, setManagerLocationId] = useState("");

  const suspendFn = useServerFn(adminSetUserSuspended);
  const revokeFn = useServerFn(adminRevokeUserSessions);
  const profileFn = useServerFn(adminUpdateUserProfile);
  const addFn = useServerFn(adminAddMembership);
  const changeFn = useServerFn(adminChangeMembershipRole);
  const removeFn = useServerFn(adminRemoveMembership);
  const erasureFn = useServerFn(adminStartUserErasure);

  const done = (label: string) => {
    onNotice(`${label} applied.`);
    setConfirming(null);
    qc.invalidateQueries({ queryKey: ["control-users"] });
    qc.invalidateQueries({ queryKey: ["control-user-detail", userId] });
  };
  const fail = (e: unknown) => onNotice(e instanceof Error ? e.message : "Action failed.");
  const suspendM = useMutation({
    mutationFn: (suspended: boolean) => suspendFn({ data: { userId, suspended, reason } }),
    onSuccess: () => done("Account status change"),
    onError: fail,
  });
  const revokeM = useMutation({
    mutationFn: () => revokeFn({ data: { targetUserId: userId } }),
    onSuccess: (r) => done(`Session revocation (${r.revokedSessions} session(s))`),
    onError: fail,
  });
  const profileM = useMutation({
    mutationFn: () => profileFn({ data: { userId, displayName, reason } }),
    onSuccess: () => done("Profile update"),
    onError: fail,
  });
  const membershipPayload = () => ({
    userId,
    companyId,
    role: memberRole,
    reason,
    managerScope: memberRole === "manager" ? managerScope : null,
    managerLocationId:
      memberRole === "manager" && managerScope === "location" ? managerLocationId || null : null,
  });
  const addM = useMutation({
    mutationFn: () => addFn({ data: membershipPayload() }),
    onSuccess: () => done("Membership add"),
    onError: fail,
  });
  const changeM = useMutation({
    mutationFn: () => changeFn({ data: membershipPayload() }),
    onSuccess: () => done("Membership role change"),
    onError: fail,
  });
  const removeM = useMutation({
    mutationFn: (cid: string) => removeFn({ data: { userId, companyId: cid, reason } }),
    onSuccess: () => done("Membership removal (auth account kept)"),
    onError: fail,
  });
  const erasureM = useMutation({
    mutationFn: (cid: string) => erasureFn({ data: { userId, companyId: cid, reason } }),
    onSuccess: (r) => {
      onNotice(
        `Erasure request started: ${r.requestId}. Confirm token (shown once): ${r.confirmToken}`,
      );
      setConfirming(null);
    },
    onError: fail,
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading user detail…</p>;
  if (isError || !d) return <p className="text-sm text-destructive">User detail unavailable.</p>;
  const u = d.user;
  const reasonOk = reason.trim().length >= 3;

  return (
    <section
      aria-label={`User ${u.email ?? u.id}`}
      className="space-y-4 rounded-xl border border-border bg-card p-4"
    >
      <div>
        <h2 className="text-base font-semibold">{u.displayName ?? u.email ?? u.id}</h2>
        <p className="text-sm text-muted-foreground">
          {u.email ?? "no email"} · auth id {u.id} · created{" "}
          {u.createdAt ? new Date(u.createdAt).toLocaleString() : "unknown"} ·{" "}
          {u.emailConfirmedAt ? "email verified" : "email unverified"} · MFA factors{" "}
          {u.mfaFactorCount === null ? "unknown" : u.mfaFactorCount}
          {d.isAllowlistedSuperAdmin ? " · allowlisted super admin (protected)" : ""}
        </p>
        <p className="text-sm text-muted-foreground">
          Email change: unavailable — {d.emailChange.reason}
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 text-sm">
        <div>
          <h3 className="mb-1 font-semibold">Businesses</h3>
          <ul className="space-y-1">
            {d.ownedCompanies.map((c) => (
              <li key={c.id}>
                companies.owner_id · {c.name} ({c.slug})
              </li>
            ))}
            {u.memberships.map((m) => (
              <li key={m.membershipId} className="flex flex-wrap items-center gap-2">
                <span>
                  company_members · {m.role} @ {m.companyName ?? m.companyId}
                </span>
                <button
                  type="button"
                  className={btnCls}
                  disabled={!reasonOk}
                  onClick={() => setConfirming(`remove:${m.companyId}`)}
                >
                  Remove…
                </button>
                <button
                  type="button"
                  className={btnCls}
                  disabled={!reasonOk}
                  onClick={() => setConfirming(`erasure:${m.companyId}`)}
                >
                  Start erasure…
                </button>
              </li>
            ))}
            {u.staffProfiles.map((s) => (
              <li key={s.staffId}>
                staff_members profile · {s.displayName} @ {s.companyName ?? s.companyId}
              </li>
            ))}
            {u.customerAccounts.map((c) => (
              <li key={c.accountId}>
                customer_accounts · {c.email} @ {c.companyName ?? c.companyId}
              </li>
            ))}
            {d.customRoles.map((r) => (
              <li key={r.custom_role_id}>user_custom_roles · {r.name ?? r.custom_role_id}</li>
            ))}
            {u.memberships.length === 0 && d.ownedCompanies.length === 0 && (
              <li className="text-muted-foreground">No business associations.</li>
            )}
          </ul>
          <p className="mt-2 text-muted-foreground">
            user_roles (global): {u.globalRoles.join(", ") || "none"}
          </p>
        </div>
        <div>
          <h3 className="mb-1 font-semibold">Invitations & history</h3>
          <ul className="space-y-1">
            {d.invitations.map((i) => (
              <li key={i.id}>
                invitation · {String(i.role)} ·{" "}
                {i.consumed ? "consumed" : i.revoked ? "revoked" : "pending/expired"}
              </li>
            ))}
            {d.securityEvents.map((s) => (
              <li key={s.id}>
                security · {s.event} ({s.severity}) ·{" "}
                {new Date(s.created_at as string).toLocaleString()}
              </li>
            ))}
            {d.auditRecent.map((a) => (
              <li key={a.id}>
                audit · {a.action} · {new Date(a.created_at as string).toLocaleString()}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="space-y-3 border-t border-border pt-3">
        <label className="block text-sm">
          Reason (required for audited actions)
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={`${inputCls} mt-1 w-full`}
            placeholder="Why is this change being made?"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={btnCls}
            disabled={!reasonOk || d.isAllowlistedSuperAdmin}
            onClick={() => setConfirming("suspend")}
          >
            {u.suspended ? "Reactivate…" : "Suspend account…"}
          </button>
          <button type="button" className={btnCls} onClick={() => setConfirming("revoke")}>
            Revoke all sessions…
          </button>
          <input
            aria-label="Display name"
            placeholder="Display name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className={inputCls}
          />
          <button
            type="button"
            className={btnCls}
            disabled={!reasonOk || !displayName.trim()}
            onClick={() => profileM.mutate()}
          >
            Save profile name
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="Company id"
            placeholder="Company id (uuid)"
            value={companyId}
            onChange={(e) => setCompanyId(e.target.value)}
            className={inputCls}
          />
          <select
            aria-label="Membership role"
            value={memberRole}
            onChange={(e) => setMemberRole(e.target.value as typeof memberRole)}
            className={inputCls}
          >
            <option value="owner">owner</option>
            <option value="manager">manager</option>
            <option value="staff">staff</option>
          </select>
          {memberRole === "manager" && (
            <>
              <select
                aria-label="Manager scope"
                value={managerScope}
                onChange={(e) => setManagerScope(e.target.value as typeof managerScope)}
                className={inputCls}
              >
                <option value="company">Company scope</option>
                <option value="location">Location scope</option>
              </select>
              {managerScope === "location" && (
                <input
                  aria-label="Manager location id"
                  placeholder="Location id (uuid)"
                  value={managerLocationId}
                  onChange={(e) => setManagerLocationId(e.target.value)}
                  className={inputCls}
                />
              )}
            </>
          )}
          <button
            type="button"
            className={btnCls}
            disabled={!reasonOk || !companyId}
            onClick={() => setConfirming("add")}
          >
            Add membership…
          </button>
          <button
            type="button"
            className={btnCls}
            disabled={!reasonOk || !companyId}
            onClick={() => setConfirming("change")}
          >
            Change role/scope…
          </button>
        </div>
        {confirming && (
          <div
            role="alertdialog"
            aria-label="Confirm action"
            className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-sm"
          >
            <span>Confirm this consequential change for {u.email ?? u.id}?</span>
            <button
              type="button"
              className={btnCls}
              onClick={() => {
                if (confirming === "suspend") suspendM.mutate(!u.suspended);
                else if (confirming === "revoke") revokeM.mutate();
                else if (confirming === "add") addM.mutate();
                else if (confirming === "change") changeM.mutate();
                else if (confirming.startsWith("remove:")) removeM.mutate(confirming.slice(7));
                else if (confirming.startsWith("erasure:")) erasureM.mutate(confirming.slice(8));
              }}
            >
              Yes, apply
            </button>
            <button type="button" className={btnCls} onClick={() => setConfirming(null)}>
              Cancel
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
