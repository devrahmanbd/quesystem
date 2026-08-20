import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  listSupportTickets,
  updateSupportTicket,
  sendSupportRecoveryEmail,
} from "@/lib/tickets.functions";

export const Route = createFileRoute("/_authenticated/dashboard/support")({
  head: () => ({ meta: [{ title: "Support tickets — Que admin" }] }),
  component: AdminSupportPage,
});

type Ticket = {
  id: string;
  contact_email: string;
  subject: string;
  message: string;
  category: string;
  status: string;
  priority: number;
  admin_notes: string | null;
  created_at: string;
  user_id: string | null;
};

const STATUSES = ["open", "in_progress", "resolved", "closed"] as const;

function AdminSupportPage() {
  const listFn = useServerFn(listSupportTickets);
  const updateFn = useServerFn(updateSupportTicket);
  const recoveryFn = useServerFn(sendSupportRecoveryEmail);

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [filter, setFilter] = useState<string>("open");
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [notes, setNotes] = useState("");
  const [resetting, setResetting] = useState(false);

  async function load() {
    try {
      const data = await listFn({ data: { status: filter } });
      setTickets((data ?? []) as Ticket[]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load");
    }
  }
  useEffect(() => {
    load(); /* eslint-disable-next-line */
  }, [filter]);

  async function updateStatus(id: string, status: string) {
    try {
      await updateFn({ data: { id, status: status as any } });
      toast.success("Status updated.");
      load();
      if (selected?.id === id) setSelected({ ...selected, status });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  }

  async function saveNotes() {
    if (!selected) return;
    try {
      await updateFn({ data: { id: selected.id, admin_notes: notes } });
      toast.success("Notes saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    }
  }

  async function sendRecoveryLink() {
    if (!selected) return;
    setResetting(true);
    try {
      const res = await recoveryFn({
        data: { ticketId: selected.id, redirectTo: window.location.origin + "/reset-password" },
      });
      toast.success(`Password reset link sent to ${res.email}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send link");
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl">Support tickets</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Help customers recover accounts and resolve issues.
          </p>
        </div>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="open">Open</option>
          <option value="in_progress">In progress</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
          <option value="all">All</option>
        </select>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_1.4fr]">
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {tickets.length === 0 && (
            <li className="p-6 text-sm text-muted-foreground">No tickets.</li>
          )}
          {tickets.map((t) => (
            <li key={t.id}>
              <button
                onClick={() => {
                  setSelected(t);
                  setNotes(t.admin_notes ?? "");
                }}
                className={`block w-full px-4 py-3 text-left text-sm hover:bg-accent ${selected?.id === t.id ? "bg-accent" : ""}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium truncate">{t.subject}</span>
                  <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase">
                    {t.status}
                  </span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground truncate">
                  {t.contact_email} · {t.category} · {new Date(t.created_at).toLocaleDateString()}
                </div>
              </button>
            </li>
          ))}
        </ul>

        <div className="rounded-xl border border-border bg-card p-6">
          {!selected ? (
            <p className="text-sm text-muted-foreground">Select a ticket.</p>
          ) : (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-xl">{selected.subject}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  From {selected.contact_email} · {new Date(selected.created_at).toLocaleString()}
                </p>
              </div>

              <pre className="whitespace-pre-wrap rounded-md border border-border bg-muted/40 p-4 text-sm">
                {selected.message}
              </pre>

              <div className="flex flex-wrap gap-2">
                {STATUSES.map((s) => (
                  <button
                    key={s}
                    onClick={() => updateStatus(selected.id, s)}
                    className={`rounded-md border px-3 py-1 text-xs ${selected.status === s ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-accent"}`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              {selected.category === "account_recovery" && (
                <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3">
                  <div className="text-sm font-medium">Account recovery</div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Sends a password-reset email to {selected.contact_email}.
                  </p>
                  <button
                    onClick={sendRecoveryLink}
                    disabled={resetting}
                    className="mt-2 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
                  >
                    {resetting ? "Sending…" : "Send password reset link"}
                  </button>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium">Internal notes</label>
                <textarea
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
                <button
                  onClick={saveNotes}
                  className="mt-2 rounded-md border border-border px-3 py-1.5 text-xs hover:bg-accent"
                >
                  Save notes
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
