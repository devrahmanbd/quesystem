import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { deleteSubmission, listSubmissions, updateSubmission } from "@/lib/forms.functions";

export const Route = createFileRoute("/_authenticated/dashboard/inbox")({
  component: Inbox,
});

type Status = "new" | "read" | "replied" | "archived";
const STATUSES: Status[] = ["new", "read", "replied", "archived"];

const statusStyle: Record<Status, string> = {
  new: "bg-amber-100 text-amber-900",
  read: "bg-zinc-100 text-zinc-700",
  replied: "bg-emerald-100 text-emerald-900",
  archived: "bg-zinc-200 text-zinc-500",
};

function Inbox() {
  const list = useServerFn(listSubmissions);
  const update = useServerFn(updateSubmission);
  const del = useServerFn(deleteSubmission);
  const qc = useQueryClient();
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["form-submissions"],
    queryFn: () => list(),
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Status | "all">("all");
  const [replyDraft, setReplyDraft] = useState("");

  const filtered = (rows as any[]).filter((r) => filter === "all" || r.status === filter);
  const selected = (rows as any[]).find((r) => r.id === selectedId) ?? null;

  const change = useMutation({
    mutationFn: (input: { id: string; status?: Status; reply?: string }) => update({ data: input }),
    onSuccess: () => {
      toast.success("Updated");
      qc.invalidateQueries({ queryKey: ["form-submissions"] });
      setReplyDraft("");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["form-submissions"] });
      setSelectedId(null);
    },
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl">
          Inbox <span className="text-sm font-normal text-muted-foreground">({rows.length})</span>
        </h2>
        <div className="inline-flex rounded-md border border-border bg-card p-1">
          {(["all", ...STATUSES] as const).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s as any)}
              className={`rounded px-3 py-1.5 text-xs capitalize ${filter === s ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
          No submissions yet. Add a Form block to a published page to start collecting messages.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
          <ul className="space-y-2">
            {filtered.map((r) => (
              <li key={r.id}>
                <button
                  onClick={() => {
                    setSelectedId(r.id);
                    setReplyDraft(r.reply ?? "");
                    if (r.status === "new") change.mutate({ id: r.id, status: "read" });
                  }}
                  className={`w-full rounded-lg border border-border bg-card p-3 text-left text-sm ${selectedId === r.id ? "ring-2 ring-primary" : "hover:bg-accent/40"}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{r.name || r.email || "Anonymous"}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wider ${statusStyle[r.status as Status]}`}
                    >
                      {r.status}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-xs text-muted-foreground">
                    {r.subject || r.message || "(no message)"}
                  </div>
                  <div className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                    {new Date(r.created_at).toLocaleString()}
                  </div>
                </button>
              </li>
            ))}
            {filtered.length === 0 && <p className="text-xs text-muted-foreground">No matches.</p>}
          </ul>

          <div className="rounded-lg border border-border bg-card p-6">
            {!selected ? (
              <p className="text-sm text-muted-foreground">Select a submission to view.</p>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl">{selected.name || "Anonymous"}</h3>
                    <p className="text-xs text-muted-foreground">
                      {selected.email || ""}
                      {selected.phone ? ` · ${selected.phone}` : ""}
                    </p>
                    <p className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                      {new Date(selected.created_at).toLocaleString()}
                      {selected.form_name ? ` · ${selected.form_name}` : ""}
                    </p>
                  </div>
                  <select
                    value={selected.status}
                    onChange={(e) =>
                      change.mutate({ id: selected.id, status: e.target.value as Status })
                    }
                    className={`rounded-md border-0 px-2 py-1 text-xs font-medium ${statusStyle[selected.status as Status]}`}
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                {selected.subject && <p className="text-sm font-medium">{selected.subject}</p>}
                {selected.message && (
                  <p className="whitespace-pre-wrap rounded-lg border border-border bg-background p-3 text-sm">
                    {selected.message}
                  </p>
                )}

                <details className="text-xs text-muted-foreground">
                  <summary className="cursor-pointer">All fields</summary>
                  <pre className="mt-2 overflow-auto rounded bg-muted p-2 text-[11px]">
                    {JSON.stringify(selected.fields, null, 2)}
                  </pre>
                </details>

                <div>
                  <label className="mb-1 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Reply notes
                  </label>
                  <textarea
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                    rows={4}
                    placeholder="Capture how you replied to this customer (e.g. emailed them at 2pm)…"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                  <div className="mt-3 flex flex-wrap gap-2">
                    {selected.email && (
                      <a
                        href={`mailto:${selected.email}?subject=${encodeURIComponent("Re: " + (selected.subject || "your message"))}`}
                        className="rounded border border-border bg-card px-3 py-1.5 text-xs hover:bg-accent"
                      >
                        Open in email
                      </a>
                    )}
                    <button
                      onClick={() => change.mutate({ id: selected.id, reply: replyDraft })}
                      className="rounded bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90"
                    >
                      Mark replied
                    </button>
                    <button
                      onClick={() => {
                        if (confirm("Delete this submission?")) remove.mutate(selected.id);
                      }}
                      className="ml-auto rounded border border-destructive/40 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/5"
                    >
                      Delete
                    </button>
                  </div>
                  {selected.replied_at && (
                    <p className="mt-2 text-[10px] uppercase tracking-wider text-muted-foreground">
                      Last replied {new Date(selected.replied_at).toLocaleString()}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
