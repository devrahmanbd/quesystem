import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";
import { Archive, CheckCircle2, Mail, Search, Trash2, X } from "../../components/icons";
import { deleteSubmission, listSubmissions, updateSubmission } from "@/lib/forms.functions";
import { captureClientError } from "@/lib/sentry-init";

export const Route = createFileRoute("/_authenticated/dashboard/inbox")({
  component: Inbox,
  head: () => ({
    meta: [
      { title: "Inbox | QUE workspace" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
});

type Status = "new" | "read" | "replied" | "archived";
type Submission = {
  id: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  subject?: string | null;
  message?: string | null;
  status: Status;
  reply?: string | null;
  replied_at?: string | null;
  created_at: string;
  form_name?: string | null;
  fields?: unknown;
};
const STATUSES: Status[] = ["new", "read", "replied", "archived"];
const statusLabels: Record<Status, string> = {
  new: "New",
  read: "Read",
  replied: "Replied",
  archived: "Archived",
};

function InboxSkeleton() {
  return (
    <section className="workspace-inbox-skeleton" aria-busy="true" aria-label="Loading inbox">
      <div className="workspace-skeleton h-9 w-40" />
      <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="space-y-2">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="workspace-skeleton h-20" />
          ))}
        </div>
        <div className="workspace-skeleton h-96" />
      </div>
    </section>
  );
}

function Inbox() {
  const list = useServerFn(listSubmissions);
  const update = useServerFn(updateSubmission);
  const del = useServerFn(deleteSubmission);
  const qc = useQueryClient();
  const {
    data: rows = [],
    error,
    isLoading,
  } = useQuery({
    queryKey: ["form-submissions"],
    queryFn: () => list(),
    staleTime: 30_000,
    retry: 1,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Status | "all">("all");
  const [search, setSearch] = useState("");
  const [replyDraft, setReplyDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deferredSearch = useDeferredValue(search.trim().toLowerCase());
  const submissions = rows as Submission[];
  const filtered = useMemo(
    () =>
      submissions.filter((submission) => {
        if (filter !== "all" && submission.status !== filter) return false;
        if (!deferredSearch) return true;
        return [
          submission.name,
          submission.email,
          submission.phone,
          submission.subject,
          submission.message,
          submission.form_name,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(deferredSearch);
      }),
    [submissions, filter, deferredSearch],
  );
  const selected = submissions.find((submission) => submission.id === selectedId) ?? null;
  const counts = useMemo(
    () => ({
      all: submissions.length,
      new: submissions.filter((item) => item.status === "new").length,
      read: submissions.filter((item) => item.status === "read").length,
      replied: submissions.filter((item) => item.status === "replied").length,
      archived: submissions.filter((item) => item.status === "archived").length,
    }),
    [submissions],
  );

  const change = useMutation({
    mutationFn: (input: { id: string; status?: Status; reply?: string }) => update({ data: input }),
    onSuccess: (_result, input) => {
      toast.success(
        input.reply !== undefined
          ? "Reply note saved"
          : `Status set to ${statusLabels[input.status ?? "read"].toLowerCase()}`,
      );
      void qc.invalidateQueries({ queryKey: ["form-submissions"] });
    },
    onError: (err) => {
      // Non-idempotent reply/status writes must be observed, never swallowed.
      // Operational context is redacted: no submission content or caller data
      // leaves the client — only the failure classification is reported.
      try {
        captureClientError(err ?? new Error("inbox update failed"), {
          boundary: "inbox_change_mutation",
          redacted: true,
        });
      } catch {
        /* reporting must never break the recovery toast below */
      }
      toast.error("We couldn’t update this submission. Please try again.");
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      toast.success("Submission deleted");
      void qc.invalidateQueries({ queryKey: ["form-submissions"] });
      setSelectedId(null);
      setConfirmDelete(false);
    },
    onError: () => toast.error("We couldn’t delete this submission. Please try again."),
  });

  function selectSubmission(submission: Submission) {
    setSelectedId(submission.id);
    setReplyDraft(submission.reply ?? "");
    setConfirmDelete(false);
    if (submission.status === "new") change.mutate({ id: submission.id, status: "read" });
  }

  if (error) throw error;
  if (isLoading) return <InboxSkeleton />;

  return (
    <div className="workspace-inbox space-y-5">
      <header className="workspace-inbox__header">
        <div>
          <p className="workspace-eyebrow">Customer messages</p>
          <h1 className="workspace-display mt-1 text-3xl font-bold text-[var(--que-ink)]">
            Inbox{" "}
            <span className="font-mono text-base font-semibold text-[var(--que-ink-muted)]">
              {counts.all}
            </span>
          </h1>
          <p>Review new enquiries, keep response notes, and track every customer conversation.</p>
        </div>
        <span className="workspace-inbox__new-count">{counts.new} new</span>
      </header>
      <section className="workspace-inbox__toolbar" aria-label="Filter inbox">
        <label className="workspace-booking-search">
          <Search size={17} strokeWidth={1.9} aria-hidden="true" />
          <span className="sr-only">Search submissions</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search customers, subjects, or messages"
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Clear inbox search">
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </label>
        <div className="workspace-filter-chips" role="group" aria-label="Submission status filter">
          {(["all", ...STATUSES] as const).map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={filter === status}
              onClick={() => {
                setFilter(status);
                setSelectedId(null);
              }}
              className={`workspace-filter-chip ${filter === status ? "is-active" : ""}`}
            >
              {status === "all" ? "All" : statusLabels[status]} <span>{counts[status]}</span>
            </button>
          ))}
        </div>
      </section>
      {submissions.length === 0 ? (
        <section className="workspace-bookings-empty" aria-labelledby="inbox-empty-title">
          <Mail className="h-5 w-5" aria-hidden="true" />
          <div>
            <h2 id="inbox-empty-title">No customer messages yet</h2>
            <p>Published forms will send new customer enquiries here.</p>
          </div>
        </section>
      ) : (
        <div className="workspace-inbox__layout">
          <section className="workspace-inbox-list" aria-label="Submissions">
            {filtered.length === 0 ? (
              <div className="workspace-inbox-list__empty">
                <Search size={18} aria-hidden="true" />
                <p>No submissions match these filters.</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setFilter("all");
                  }}
                  className="workspace-button workspace-button--secondary"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <ul>
                {filtered.map((submission) => (
                  <li key={submission.id}>
                    <button
                      type="button"
                      onClick={() => selectSubmission(submission)}
                      aria-pressed={selectedId === submission.id}
                      className={`workspace-inbox-item ${selectedId === submission.id ? "is-selected" : ""}`}
                    >
                      <span
                        className={`workspace-inbox-item__indicator status-${submission.status}`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <strong>{submission.name || submission.email || "Anonymous"}</strong>
                        <span>{submission.subject || submission.message || "(No message)"}</span>
                        <small>{new Date(submission.created_at).toLocaleString()}</small>
                      </span>
                      <span className={`workspace-status status-${submission.status}`}>
                        {statusLabels[submission.status]}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="workspace-inbox-detail" aria-live="polite">
            {!selected ? (
              <div className="workspace-inbox-detail__empty">
                <Mail size={22} strokeWidth={1.8} aria-hidden="true" />
                <h2>Select a customer message</h2>
                <p>Choose a submission to view its details and record the follow-up.</p>
              </div>
            ) : (
              <div className="workspace-inbox-detail__content">
                <header>
                  <div>
                    <p className="workspace-eyebrow">{selected.form_name || "Form submission"}</p>
                    <h2>{selected.name || "Anonymous customer"}</h2>
                    <p>
                      {selected.email || "No email provided"}
                      {selected.phone ? ` · ${selected.phone}` : ""}
                    </p>
                    <small>{new Date(selected.created_at).toLocaleString()}</small>
                  </div>
                  <label className="workspace-inbox-status">
                    <span className="sr-only">Submission status</span>
                    <select
                      value={selected.status}
                      disabled={change.isPending}
                      aria-busy={change.isPending || undefined}
                      onChange={(event) =>
                        change.mutate({ id: selected.id, status: event.target.value as Status })
                      }
                    >
                      {STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {statusLabels[status]}
                        </option>
                      ))}
                    </select>
                  </label>
                </header>
                {selected.subject && <h3>{selected.subject}</h3>}
                {selected.message && <blockquote>{selected.message}</blockquote>}
                <details className="workspace-inbox-fields">
                  <summary>View submitted fields</summary>
                  <pre>{JSON.stringify(selected.fields, null, 2)}</pre>
                </details>
                <section className="workspace-inbox-reply" aria-labelledby="reply-notes-title">
                  <header>
                    <div>
                      <p className="workspace-eyebrow">Follow-up record</p>
                      <h3 id="reply-notes-title">Reply notes</h3>
                    </div>
                    {selected.replied_at && (
                      <small>Last replied {new Date(selected.replied_at).toLocaleString()}</small>
                    )}
                  </header>
                  {selected.reply && selected.reply !== replyDraft && (
                    <div className="workspace-inbox-reply__saved-note">
                      <strong>Last saved note</strong>
                      <p>{selected.reply}</p>
                    </div>
                  )}
                  <textarea
                    value={replyDraft}
                    maxLength={2000}
                    aria-describedby="reply-note-count"
                    onChange={(event) => setReplyDraft(event.target.value)}
                    rows={5}
                    placeholder="Record how you responded, key details, or the next action…"
                  />
                  <p id="reply-note-count" className="workspace-inbox-reply__count">
                    {replyDraft.length}/2000 characters
                  </p>
                  <div className="workspace-inbox-reply__actions">
                    {selected.email && (
                      <a
                        href={`mailto:${selected.email}?subject=${encodeURIComponent(`Re: ${selected.subject || "your message"}`)}`}
                        className="workspace-button workspace-button--secondary"
                      >
                        <Mail size={15} aria-hidden="true" /> Open email
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => change.mutate({ id: selected.id, reply: replyDraft.trim() })}
                      disabled={change.isPending || !replyDraft.trim()}
                      className="workspace-button workspace-button--primary"
                    >
                      <CheckCircle2 size={15} aria-hidden="true" />{" "}
                      {change.isPending ? "Saving…" : "Save & mark replied"}
                    </button>
                    <button
                      type="button"
                      onClick={() => change.mutate({ id: selected.id, status: "archived" })}
                      disabled={change.isPending}
                      className="workspace-button workspace-button--secondary"
                    >
                      <Archive size={15} aria-hidden="true" /> Archive
                    </button>
                    {!confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="workspace-button workspace-button--danger ml-auto"
                      >
                        <Trash2 size={15} aria-hidden="true" /> Delete
                      </button>
                    ) : (
                      <div className="workspace-service-card__delete-confirm" role="alert">
                        <span>Delete this customer submission permanently?</span>
                        <button
                          type="button"
                          onClick={() => remove.mutate(selected.id)}
                          disabled={remove.isPending}
                          className="workspace-button workspace-button--danger"
                        >
                          {remove.isPending ? "Deleting…" : "Delete"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          disabled={remove.isPending}
                          className="workspace-button workspace-button--secondary"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
