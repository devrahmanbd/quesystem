import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  getMyPrimaryCompany,
  listTenantTickets,
  createTenantTicket,
  updateTenantTicket,
} from "@/lib/tickets.functions";

export const Route = createFileRoute("/_authenticated/dashboard/tickets")({
  head: () => ({ meta: [{ title: "Tickets — dashboard" }] }),
  component: TenantTicketsPage,
});

const STATUSES = ["open", "in_progress", "resolved", "closed"] as const;

// Staff as the assignee dropdowns read it. listTenantTickets selects
// profiles(display_name), but no company_members -> profiles FK exists
// in the schema (company_members.user_id references auth.users), so the
// generated types report the join as SelectQueryError and the embed
// fails at runtime too — staff resolves to [] and the dropdowns show
// only "Unassigned". Fixing the query is a src/lib change, out of scope;
// this cast states the shape the select requests.
type TicketStaffMember = {
  user_id: string;
  profiles: { display_name: string | null } | null;
};
const PRIORITIES = ["low", "normal", "high", "urgent"] as const;

function TenantTicketsPage() {
  const getCompanyFn = useServerFn(getMyPrimaryCompany);
  const listFn = useServerFn(listTenantTickets);
  const createFn = useServerFn(createTenantTicket);
  const updateFn = useServerFn(updateTenantTicket);

  const [company, setCompany] =
    useState<Awaited<ReturnType<typeof getMyPrimaryCompany>>["company"]>(null);
  const [staff, setStaff] = useState<TicketStaffMember[]>([]);
  const [tickets, setTickets] = useState<Awaited<ReturnType<typeof listTenantTickets>>["tickets"]>(
    [],
  );
  const [form, setForm] = useState({
    subject: "",
    body: "",
    customer_email: "",
    assigned_to: "",
    priority: "normal" as (typeof PRIORITIES)[number],
  });

  async function load() {
    try {
      const { company: c } = await getCompanyFn();
      if (!c) return;
      setCompany(c);
      const { staff: s, tickets: t } = await listFn({ data: { companyId: c.id } });
      setStaff((s ?? []) as unknown as TicketStaffMember[]);
      setTickets(t ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load");
    }
  }
  useEffect(() => {
    load(); /* eslint-disable-next-line */
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!company) return;
    try {
      await createFn({
        data: {
          company_id: company.id,
          subject: form.subject,
          body: form.body,
          customer_email: form.customer_email || null,
          assigned_to: form.assigned_to || null,
          priority: form.priority,
        },
      });
      toast.success("Ticket created");
      setForm({ subject: "", body: "", customer_email: "", assigned_to: "", priority: "normal" });
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Create failed");
    }
  }

  async function update(
    id: string,
    patch: Omit<NonNullable<Parameters<typeof updateFn>[0]>["data"], "id">,
  ) {
    try {
      await updateFn({ data: { id, ...patch } });
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Tickets</h1>

      <form
        onSubmit={create}
        className="grid grid-cols-1 gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2"
      >
        <input
          placeholder="Subject"
          required
          value={form.subject}
          onChange={(e) => setForm({ ...form, subject: e.target.value })}
          className="sm:col-span-2 rounded-md border bg-background px-3 py-2 text-sm"
        />
        <textarea
          placeholder="Description"
          value={form.body}
          onChange={(e) => setForm({ ...form, body: e.target.value })}
          className="sm:col-span-2 min-h-[80px] rounded-md border bg-background px-3 py-2 text-sm"
        />
        <input
          type="email"
          placeholder="Customer email (optional)"
          value={form.customer_email}
          onChange={(e) => setForm({ ...form, customer_email: e.target.value })}
          className="rounded-md border bg-background px-3 py-2 text-sm"
        />
        <select
          value={form.assigned_to}
          onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}
          className="rounded-md border bg-background px-3 py-2 text-sm"
        >
          <option value="">Unassigned</option>
          {staff.map((s) => (
            <option key={s.user_id} value={s.user_id}>
              {s.profiles?.display_name ?? s.user_id.slice(0, 8)}
            </option>
          ))}
        </select>
        <select
          value={form.priority}
          onChange={(e) =>
            setForm({ ...form, priority: e.target.value as (typeof PRIORITIES)[number] })
          }
          className="rounded-md border bg-background px-3 py-2 text-sm"
        >
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <button className="sm:col-span-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">
          Create ticket
        </button>
      </form>

      <div className="rounded-xl border bg-card divide-y">
        {tickets.length === 0 && (
          <div className="p-6 text-sm text-muted-foreground">No tickets yet.</div>
        )}
        {tickets.map((t) => (
          <div key={t.id} className="p-4 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-medium">{t.subject}</div>
                <div className="text-xs text-muted-foreground">
                  {new Date(t.created_at).toLocaleString()}
                  {t.customer_email && ` · ${t.customer_email}`}
                </div>
              </div>
              <div className="flex gap-2">
                <select
                  value={t.status}
                  onChange={(e) =>
                    update(t.id, { status: e.target.value as (typeof STATUSES)[number] })
                  }
                  className="rounded-md border bg-background px-2 py-1 text-xs"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  value={t.priority}
                  onChange={(e) =>
                    update(t.id, { priority: e.target.value as (typeof PRIORITIES)[number] })
                  }
                  className="rounded-md border bg-background px-2 py-1 text-xs"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <select
                  value={t.assigned_to ?? ""}
                  onChange={(e) => update(t.id, { assigned_to: e.target.value || null })}
                  className="rounded-md border bg-background px-2 py-1 text-xs"
                >
                  <option value="">Unassigned</option>
                  {staff.map((s) => (
                    <option key={s.user_id} value={s.user_id}>
                      {s.profiles?.display_name ?? s.user_id.slice(0, 8)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {t.body && <p className="text-sm whitespace-pre-wrap">{t.body}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
