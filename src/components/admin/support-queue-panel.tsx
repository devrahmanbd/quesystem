/** Wave 4: Support & Customer Management — ticket queue + unified view. */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addSupportTicketNote,
  getSupportTicketDetail,
  listSupportQueue,
  updateSupportTicketAdmin,
} from "@/lib/control-support.functions";
import { TablePager } from "@/components/admin/table-pager";
import { Field, Notice, SectionCard, btnCls, fmtDate, inputCls, primaryBtnCls } from "./admin-ui";

const STATUSES = ["all", "open", "in_progress", "resolved", "closed"] as const;
const CATEGORIES = ["all", "account_recovery", "billing", "technical", "other"] as const;

export function SupportQueuePanel() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("all");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("all");
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const listFn = useServerFn(listSupportQueue);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["control-support-queue", page, search, status, category, unassignedOnly],
    queryFn: () =>
      listFn({
        data: { page, pageSize: 25, search: search || undefined, status, category, unassignedOnly },
      }),
  });

  return (
    <div className="space-y-4">
      <Notice text={notice} />
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label="Search tickets"
          placeholder="Search subject or email"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className={inputCls}
        />
        <select
          aria-label="Ticket status filter"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as typeof status);
            setPage(1);
          }}
          className={inputCls}
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s === "all" ? "All statuses" : s}
            </option>
          ))}
        </select>
        <select
          aria-label="Ticket category filter"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value as typeof category);
            setPage(1);
          }}
          className={inputCls}
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c === "all" ? "All categories" : c}
            </option>
          ))}
        </select>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={unassignedOnly}
            onChange={(e) => {
              setUnassignedOnly(e.target.checked);
              setPage(1);
            }}
          />
          Unassigned only
        </label>
      </div>

      <div className="rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="p-3">Subject</th>
                <th>Category</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Assignee</th>
                <th>Opened</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(data?.tickets.rows ?? []).map((t) => (
                <tr key={t.id} className="border-b border-border last:border-0">
                  <td className="p-3">
                    {t.subject}
                    <span className="block text-xs text-muted-foreground">{t.contact_email}</span>
                  </td>
                  <td>{t.category}</td>
                  <td>{t.priorityLabel}</td>
                  <td>
                    <span className="rounded bg-muted px-2 py-0.5 text-xs">{t.status}</span>
                  </td>
                  <td className="text-xs">
                    {t.assigned_to ? t.assigned_to.slice(0, 8) : "unassigned"}
                  </td>
                  <td>{fmtDate(t.created_at)}</td>
                  <td className="p-3">
                    <button className={btnCls} onClick={() => setSelectedId(t.id)}>
                      Detail
                    </button>
                  </td>
                </tr>
              ))}
              {!isLoading && (data?.tickets.rows.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-muted-foreground">
                    {isError ? "Ticket queue could not be loaded." : "No tickets match."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {data && (
          <TablePager
            page={data.tickets.page}
            pageCount={data.tickets.pageCount}
            total={data.tickets.total}
            pageSize={data.tickets.pageSize}
            onPageChange={setPage}
            label="tickets"
          />
        )}
      </div>

      {selectedId && (
        <TicketDetail
          ticketId={selectedId}
          onClose={() => setSelectedId(null)}
          onNotice={(t) => {
            setNotice(t);
            qc.invalidateQueries({ queryKey: ["control-support-queue"] });
          }}
        />
      )}

      <SectionCard title="Tenant tickets (per-company)" section={data?.tenantTickets}>
        {(rows) =>
          rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tenant tickets.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {rows.map((t) => {
                const company = t.companies as { name: string } | { name: string }[] | null;
                const name = Array.isArray(company) ? company[0]?.name : company?.name;
                return (
                  <li key={t.id}>
                    {fmtDate(t.created_at)} · {name ?? t.company_id.slice(0, 8)} · {t.subject} ·{" "}
                    {t.status} · {t.priority}
                  </li>
                );
              })}
            </ul>
          )
        }
      </SectionCard>

      <SectionCard title="AI support sessions" section={data?.aiSessions}>
        {(s) => (
          <div className="space-y-2 text-sm">
            <p>
              {s.openInRecent} open in the {s.recent.length} most recent sessions. Live
              takeover/triage is in the Support AI view below.
            </p>
            <ul className="space-y-1">
              {s.recent.slice(0, 10).map((r) => (
                <li key={r.id}>
                  {fmtDate(r.last_message_at)} · {r.channel} · {r.status} · {r.priority}
                  {r.agent_paused ? " · human takeover" : ""}
                </li>
              ))}
            </ul>
          </div>
        )}
      </SectionCard>
    </div>
  );
}

function TicketDetail({
  ticketId,
  onClose,
  onNotice,
}: {
  ticketId: string;
  onClose: () => void;
  onNotice: (t: string) => void;
}) {
  const qc = useQueryClient();
  const detailFn = useServerFn(getSupportTicketDetail);
  const updateFn = useServerFn(updateSupportTicketAdmin);
  const noteFn = useServerFn(addSupportTicketNote);
  const { data } = useQuery({
    queryKey: ["control-support-ticket", ticketId],
    queryFn: () => detailFn({ data: { ticketId } }),
  });
  const [form, setForm] = useState({ status: "", priority: "", assignedTo: "", reason: "" });
  const [note, setNote] = useState("");
  const invalidate = () => qc.invalidateQueries({ queryKey: ["control-support-ticket", ticketId] });

  const update = useMutation({
    mutationFn: () =>
      updateFn({
        data: {
          ticketId,
          status: (form.status || undefined) as never,
          priority: form.priority ? Number(form.priority) : undefined,
          assignedTo: form.assignedTo || undefined,
          reason: form.reason,
        },
      }),
    onSuccess: () => {
      onNotice("Ticket updated and audited.");
      invalidate();
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "Update failed"),
  });
  const addNote = useMutation({
    mutationFn: () => noteFn({ data: { ticketId, body: note } }),
    onSuccess: () => {
      onNotice("Internal note added.");
      setNote("");
      invalidate();
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "Note failed"),
  });

  const t = data?.ticket;
  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg">{t?.subject ?? "Ticket"}</h3>
        <button className={btnCls} onClick={onClose}>
          Close
        </button>
      </div>
      {t && (
        <div className="space-y-2 text-sm">
          <p className="text-muted-foreground">
            {t.contact_email} · {t.category} · {t.priorityLabel} · {t.status} · opened{" "}
            {fmtDate(t.created_at)}
            {t.user_id ? ` · user ${t.user_id}` : " · no linked user"}
          </p>
          <p className="whitespace-pre-wrap rounded bg-muted p-3">{t.message}</p>
          {t.admin_notes && <p>Legacy admin notes: {t.admin_notes}</p>}
        </div>
      )}
      <SectionCard title="Requester companies" section={data?.companies}>
        {(rows) =>
          rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No linked companies.</p>
          ) : (
            <ul className="text-sm">
              {rows.map((c) => (
                <li key={`${c.id}-${c.relation}`}>
                  {c.name ?? c.id} ({c.relation})
                </li>
              ))}
            </ul>
          )
        }
      </SectionCard>
      <SectionCard title="Internal notes (append-only)" section={data?.notes}>
        {(notes) =>
          notes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No internal notes yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {notes.map((n) => (
                <li key={n.id} className="rounded bg-muted p-2">
                  {fmtDate(n.created_at)} · {n.author_id?.slice(0, 8) ?? "unknown"} — {n.body}
                </li>
              ))}
            </ul>
          )
        }
      </SectionCard>
      <SectionCard title="Related platform errors" section={data?.relatedErrors}>
        {(rows) =>
          rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No platform errors for this requester.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {rows.map((r) => (
                <li key={r.id}>
                  {fmtDate(r.occurred_at)} · {r.level} · {r.source} · {r.message.slice(0, 120)}
                </li>
              ))}
            </ul>
          )
        }
      </SectionCard>

      <form
        className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          update.mutate();
        }}
      >
        <Field label="Status">
          <select
            className={`${inputCls} w-full`}
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
          >
            <option value="">Keep current</option>
            {["open", "in_progress", "resolved", "closed"].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Priority (1 urgent – 5 low)">
          <input
            type="number"
            min={1}
            max={5}
            className={`${inputCls} w-full`}
            value={form.priority}
            onChange={(e) => setForm({ ...form, priority: e.target.value })}
          />
        </Field>
        <Field label="Assign to user ID">
          <input
            className={`${inputCls} w-full`}
            value={form.assignedTo}
            onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
          />
        </Field>
        <Field label="Reason (audited)">
          <input
            className={`${inputCls} w-full`}
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            required
            minLength={3}
          />
        </Field>
        <div>
          <button className={primaryBtnCls} disabled={update.isPending}>
            Update ticket
          </button>
        </div>
      </form>
      <form
        className="grid gap-3 sm:grid-cols-[1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          addNote.mutate();
        }}
      >
        <Field label="Add internal note">
          <input
            className={`${inputCls} w-full`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            required
          />
        </Field>
        <div className="flex items-end">
          <button className={btnCls} disabled={addNote.isPending}>
            Add note
          </button>
        </div>
      </form>
    </div>
  );
}
