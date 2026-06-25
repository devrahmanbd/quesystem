import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/dashboard/tickets")({
  head: () => ({ meta: [{ title: "Tickets — dashboard" }] }),
  component: TenantTicketsPage,
});

const STATUSES = ["open", "in_progress", "resolved", "closed"];
const PRIORITIES = ["low", "normal", "high", "urgent"];

function TenantTicketsPage() {
  const [company, setCompany] = useState<any>(null);
  const [staff, setStaff] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [form, setForm] = useState({
    subject: "", body: "", customer_email: "",
    assigned_to: "", priority: "normal",
  });

  async function load() {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const { data: c } = await supabase.from("companies").select("*")
      .eq("owner_id", u.user.id).order("created_at").limit(1).maybeSingle();
    if (!c) return;
    setCompany(c);
    const { data: m } = await supabase.from("company_members")
      .select("user_id, profiles(display_name)").eq("company_id", c.id);
    setStaff(m ?? []);
    const { data: t } = await supabase.from("tenant_tickets").select("*")
      .eq("company_id", c.id).order("created_at", { ascending: false }).limit(200);
    setTickets(t ?? []);
  }
  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!company) return;
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("tenant_tickets").insert({
      company_id: company.id, created_by: u.user!.id,
      subject: form.subject, body: form.body,
      customer_email: form.customer_email || null,
      assigned_to: form.assigned_to || null,
      priority: form.priority,
    });
    if (error) return toast.error(error.message);
    toast.success("Ticket created");
    setForm({ subject: "", body: "", customer_email: "", assigned_to: "", priority: "normal" });
    load();
  }

  async function update(id: string, patch: any) {
    const { error } = await supabase.from("tenant_tickets").update(patch).eq("id", id);
    if (error) return toast.error(error.message);
    load();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Tickets</h1>

      <form onSubmit={create} className="rounded-xl border bg-card p-5 grid gap-3 sm:grid-cols-2">
        <input required placeholder="Subject" value={form.subject}
          onChange={(e) => setForm({ ...form, subject: e.target.value })}
          className="sm:col-span-2 rounded-md border bg-background px-3 py-2 text-sm" />
        <textarea placeholder="Description" value={form.body}
          onChange={(e) => setForm({ ...form, body: e.target.value })}
          className="sm:col-span-2 min-h-[80px] rounded-md border bg-background px-3 py-2 text-sm" />
        <input type="email" placeholder="Customer email (optional)" value={form.customer_email}
          onChange={(e) => setForm({ ...form, customer_email: e.target.value })}
          className="rounded-md border bg-background px-3 py-2 text-sm" />
        <select value={form.assigned_to}
          onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}
          className="rounded-md border bg-background px-3 py-2 text-sm">
          <option value="">Unassigned</option>
          {staff.map((s) => (
            <option key={s.user_id} value={s.user_id}>
              {s.profiles?.display_name ?? s.user_id.slice(0, 8)}
            </option>
          ))}
        </select>
        <select value={form.priority}
          onChange={(e) => setForm({ ...form, priority: e.target.value })}
          className="rounded-md border bg-background px-3 py-2 text-sm">
          {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <button className="sm:col-span-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">
          Create ticket
        </button>
      </form>

      <div className="rounded-xl border bg-card divide-y">
        {tickets.length === 0 && <div className="p-6 text-sm text-muted-foreground">No tickets yet.</div>}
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
                <select value={t.status} onChange={(e) => update(t.id, { status: e.target.value })}
                  className="rounded-md border bg-background px-2 py-1 text-xs">
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <select value={t.priority} onChange={(e) => update(t.id, { priority: e.target.value })}
                  className="rounded-md border bg-background px-2 py-1 text-xs">
                  {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <select value={t.assigned_to ?? ""} onChange={(e) => update(t.id, { assigned_to: e.target.value || null })}
                  className="rounded-md border bg-background px-2 py-1 text-xs">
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
