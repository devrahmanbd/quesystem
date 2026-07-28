import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Calendar, List } from "@/components/icons";
import { listMyBookings, updateBookingStatus } from "@/lib/bookings.functions";

export const Route = createFileRoute("/_authenticated/dashboard/bookings")({
  component: Bookings,
});

const STATUSES = ["pending", "confirmed", "completed", "cancelled", "no_show"] as const;
type Status = (typeof STATUSES)[number];

const statusStyle: Record<Status, string> = {
  pending: "bg-amber-100 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200",
  confirmed: "bg-blue-100 text-blue-900 dark:bg-blue-900/30 dark:text-blue-200",
  completed: "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/30 dark:text-emerald-200",
  cancelled: "bg-rose-100 text-rose-900 dark:bg-rose-900/30 dark:text-rose-200",
  no_show: "bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-200",
};

function Bookings() {
  const list = useServerFn(listMyBookings);
  const update = useServerFn(updateBookingStatus);
  const qc = useQueryClient();
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["my-bookings"],
    queryFn: () => list(),
  });
  const [view, setView] = useState<"list" | "calendar">("list");

  const change = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Status }) =>
      update({ data: { id, status } }),
    onSuccess: () => {
      toast.success("Updated");
      qc.invalidateQueries({ queryKey: ["my-bookings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const byDay = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const r of rows as any[]) {
      const k = new Date(r.scheduled_at).toISOString().slice(0, 10);
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(r);
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [rows]);

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl">
          Bookings{" "}
          <span className="text-sm font-normal text-muted-foreground">({rows.length})</span>
        </h2>
        <div className="inline-flex rounded-md border border-border bg-card p-1">
          <button
            onClick={() => setView("list")}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs ${view === "list" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
          >
            <List className="h-3.5 w-3.5" /> List
          </button>
          <button
            onClick={() => setView("calendar")}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs ${view === "calendar" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
          >
            <Calendar className="h-3.5 w-3.5" /> By day
          </button>
        </div>
      </div>

      {rows.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No bookings yet — the public booking flow lands in Phase 4.
        </p>
      )}

      {view === "list" && rows.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted text-xs uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left">When</th>
                <th className="px-4 py-3 text-left">Customer</th>
                <th className="px-4 py-3 text-left">Service</th>
                <th className="px-4 py-3 text-left">Staff</th>
                <th className="px-4 py-3 text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {(rows as any[]).map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="px-4 py-3 whitespace-nowrap">
                    {new Date(r.scheduled_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <div>{r.customer_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {r.customer_email || r.customer_phone || ""}
                    </div>
                  </td>
                  <td className="px-4 py-3">{r.service?.name ?? "—"}</td>
                  <td className="px-4 py-3">{r.staff?.display_name ?? "—"}</td>
                  <td className="px-4 py-3">
                    <select
                      value={r.status}
                      onChange={(e) =>
                        change.mutate({ id: r.id, status: e.target.value as Status })
                      }
                      className={`rounded-md border-0 px-2 py-1 text-xs font-medium ${statusStyle[r.status as Status]}`}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {view === "calendar" && (
        <div className="space-y-6">
          {byDay.map(([day, items]) => (
            <div key={day} className="rounded-xl border border-border bg-card p-5">
              <h3 className="font-display text-lg mb-3">
                {new Date(day).toLocaleDateString(undefined, {
                  weekday: "long",
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </h3>
              <ul className="divide-y divide-border">
                {items.map((r) => (
                  <li key={r.id} className="flex items-center justify-between py-2">
                    <div>
                      <div className="text-sm font-medium">
                        {new Date(r.scheduled_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        — {r.customer_name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {r.service?.name ?? ""}
                        {r.staff ? ` · ${r.staff.display_name}` : ""}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusStyle[r.status as Status]}`}
                    >
                      {r.status}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
