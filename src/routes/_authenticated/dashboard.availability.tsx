import {
  BusinessAvailabilitySettings,
  StaffAvailabilitySettings,
} from "@/components/availability-settings";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarClock, Clock3, Plus, Trash2 } from "../../components/icons";
import { listMyStaff } from "@/lib/staff.functions";
import {
  listStaffOverrides,
  upsertStaffOverride,
  deleteStaffOverride,
} from "@/lib/staff-overrides.functions";

export const Route = createFileRoute("/_authenticated/dashboard/availability")({
  component: Page,
});

type Override = {
  id: string;
  override_date: string;
  is_closed: boolean;
  start_time: string | null;
  end_time: string | null;
  note: string | null;
};
type OverrideDraft = {
  override_date: string;
  is_closed: boolean;
  start_time: string;
  end_time: string;
  note: string;
};

const initialDraft: OverrideDraft = {
  override_date: "",
  is_closed: true,
  start_time: "",
  end_time: "",
  note: "",
};

function getOverrideErrors(draft: OverrideDraft) {
  const errors: string[] = [];
  if (!draft.override_date) errors.push("Choose the date this override applies to.");
  if (!draft.is_closed && (!draft.start_time || !draft.end_time))
    errors.push("Add both start and end times for a partial-day override.");
  if (!draft.is_closed && draft.start_time && draft.end_time && draft.end_time <= draft.start_time)
    errors.push("End time must be after start time.");
  return errors;
}

function PageSkeleton() {
  return (
    <section
      className="workspace-overrides-skeleton"
      aria-busy="true"
      aria-label="Loading staff availability"
    >
      <div className="workspace-skeleton h-8 w-56" />
      <div className="workspace-skeleton h-11 w-full" />
      <div className="workspace-skeleton h-64" />
    </section>
  );
}

function Page() {
  const fetchStaff = useServerFn(listMyStaff);
  const staffQ = useQuery({
    queryKey: ["staff"],
    queryFn: () => fetchStaff(),
    staleTime: 60_000,
    retry: 1,
  });
  const [staffId, setStaffId] = useState("");
  const { user } = Route.useRouteContext() as { user: { id: string } | null };
  const staff = staffQ.data ?? [];
  const selected =
    staff.find((member) => member.id === staffId) ??
    staff.find((member) => member.user_id === user?.id) ??
    staff[0];

  if (staffQ.isLoading) return <PageSkeleton />;

  return (
    <div className="workspace-overrides space-y-6">
      <header className="workspace-overrides__header">
        <div>
          <h1 className="workspace-display mt-1 text-3xl font-bold text-[var(--que-ink)]">
            Availability
          </h1>
          <p>Set recurring hours, date exceptions, and time off for your professionals.</p>
        </div>
      </header>
      {staffQ.error && staff.length === 0 ? (
        <section className="workspace-bookings-empty" role="alert">
          <div>
            <h2>Staff availability couldn't be loaded</h2>
            <p>Business hours below are unaffected. Try loading your team again.</p>
            <button
              type="button"
              className="workspace-panel__link"
              onClick={() => void staffQ.refetch()}
            >
              Try again
            </button>
          </div>
        </section>
      ) : staff.length === 0 ? (
        <section className="workspace-bookings-empty" aria-labelledby="availability-no-staff-title">
          <CalendarClock className="h-5 w-5" aria-hidden="true" />
          <div>
            <h2 id="availability-no-staff-title">Add staff before setting availability</h2>
            <p>Availability overrides belong to a specific professional profile.</p>
            <Link className="workspace-panel__link" to="/dashboard/staff">
              Manage Team
            </Link>
          </div>
        </section>
      ) : (
        <>
          <section className="workspace-override-picker" aria-label="Choose a staff member">
            <label htmlFor="override-staff">
              <span>Professional</span>
              <select
                id="override-staff"
                value={selected?.id ?? ""}
                onChange={(event) => setStaffId(event.target.value)}
              >
                {staff.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.display_name}
                    {member.user_id === user?.id ? " (You)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <p>Select a professional to review their weekly hours and date exceptions.</p>
          </section>
          {selected ? (
            <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2" key={selected.id}>
              <StaffAvailabilitySettings staffId={selected.id} />
              <OverridesEditor staffId={selected.id} staffName={selected.display_name} />
            </div>
          ) : (
            <section
              className="workspace-override-placeholder"
              aria-labelledby="availability-select-title"
            >
              <Clock3 className="h-5 w-5" aria-hidden="true" />
              <div>
                <h2 id="availability-select-title">Choose a staff member</h2>
                <p>Their upcoming closures and partial-day availability will appear here.</p>
              </div>
            </section>
          )}
        </>
      )}
      <BusinessAvailabilitySettings />
    </div>
  );
}

function OverridesEditor({ staffId, staffName }: { staffId: string; staffName: string }) {
  const qc = useQueryClient();
  const list = useServerFn(listStaffOverrides);
  const upsert = useServerFn(upsertStaffOverride);
  const remove = useServerFn(deleteStaffOverride);
  const [draft, setDraft] = useState<OverrideDraft>(initialDraft);
  const [removalTarget, setRemovalTarget] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["staff-overrides", staffId],
    queryFn: () => list({ data: { staffId } }),
    staleTime: 30_000,
    retry: 1,
  });
  const save = useMutation({
    mutationFn: () =>
      upsert({
        data: {
          staffId,
          ...draft,
          start_time: draft.is_closed ? null : draft.start_time || null,
          end_time: draft.is_closed ? null : draft.end_time || null,
          note: draft.note.trim() || null,
        },
      }),
    onSuccess: () => {
      toast.success("Availability override saved");
      setDraft(initialDraft);
      void qc.invalidateQueries({ queryKey: ["staff-overrides", staffId] });
    },
    onError: () => toast.error("We couldn’t save that availability override. Please try again."),
  });
  const deletion = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      toast.success("Availability override removed");
      setRemovalTarget(null);
      void qc.invalidateQueries({ queryKey: ["staff-overrides", staffId] });
    },
    onError: () => toast.error("We couldn’t remove that availability override. Please try again."),
  });
  const errors = getOverrideErrors(draft);
  const overrides = useMemo(
    () =>
      [...((q.data ?? []) as Override[])].sort((a, b) =>
        a.override_date.localeCompare(b.override_date),
      ),
    [q.data],
  );

  if (q.error && !q.data) {
    return (
      <section className="workspace-override-editor" role="alert">
        <h2 id="availability-editor-title">{staffName}</h2>
        <p>Date exceptions couldn't be loaded. Weekly availability is unaffected.</p>
        <button type="button" className="workspace-panel__link" onClick={() => void q.refetch()}>
          Try again
        </button>
      </section>
    );
  }

  return (
    <section className="workspace-override-editor" aria-labelledby="availability-editor-title">
      <header>
        <div>
          <p className="workspace-eyebrow">Selected staff</p>
          <h2 id="availability-editor-title">{staffName}</h2>
          <p>One-off changes only. Regular availability remains unchanged.</p>
        </div>
        <span className="workspace-counter" aria-label={`${overrides.length} saved overrides`}>
          {overrides.length}
        </span>
      </header>
      <div className="workspace-override-form">
        <div className="workspace-override-form__intro">
          <Plus size={16} strokeWidth={1.8} aria-hidden="true" />
          <div>
            <h3>Add availability override</h3>
            <p>Use a closure for a full day off, or choose a partial-day time window.</p>
          </div>
        </div>
        {errors.length > 0 && (
          <div className="service-form-validation" role="alert">
            <strong>Review availability settings</strong>
            <ul>
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="grid gap-4 md:grid-cols-6">
          <label className="md:col-span-2">
            <span>Date</span>
            <input
              type="date"
              value={draft.override_date}
              aria-invalid={errors.some((error) => error.includes("date")) || undefined}
              onChange={(event) =>
                setDraft((current) => ({ ...current, override_date: event.target.value }))
              }
            />
          </label>
          <label className="workspace-override-closed">
            <input
              type="checkbox"
              checked={draft.is_closed}
              onChange={(event) =>
                setDraft((current) => ({ ...current, is_closed: event.target.checked }))
              }
            />
            <span>
              <strong>Closed all day</strong>
              <small>No bookings can be made.</small>
            </span>
          </label>
          <label>
            <span>Start time</span>
            <input
              type="time"
              disabled={draft.is_closed}
              value={draft.start_time}
              onChange={(event) =>
                setDraft((current) => ({ ...current, start_time: event.target.value }))
              }
            />
          </label>
          <label>
            <span>End time</span>
            <input
              type="time"
              disabled={draft.is_closed}
              value={draft.end_time}
              onChange={(event) =>
                setDraft((current) => ({ ...current, end_time: event.target.value }))
              }
            />
          </label>
          <label className="md:col-span-6">
            <span>
              Internal note <em>optional</em>
            </span>
            <input
              value={draft.note}
              maxLength={240}
              onChange={(event) =>
                setDraft((current) => ({ ...current, note: event.target.value }))
              }
              placeholder="Holiday, training, appointment, or other reason"
            />
          </label>
        </div>
        <div className="workspace-override-form__actions">
          <button
            type="button"
            onClick={() => save.mutate()}
            disabled={save.isPending || errors.length > 0}
            className="workspace-button workspace-button--primary"
          >
            <CalendarClock size={16} aria-hidden="true" />{" "}
            {save.isPending ? "Saving…" : "Save override"}
          </button>
          <button
            type="button"
            onClick={() => setDraft(initialDraft)}
            disabled={save.isPending}
            className="workspace-button workspace-button--secondary"
          >
            Clear
          </button>
        </div>
      </div>
      <section className="workspace-override-list" aria-labelledby="saved-overrides-title">
        <header>
          <div>
            <p className="workspace-eyebrow">Saved availability</p>
            <h3 id="saved-overrides-title">Upcoming and past overrides</h3>
          </div>
        </header>
        {q.isLoading ? (
          <div className="workspace-override-list__pending" aria-busy="true">
            <span className="workspace-skeleton h-14 w-full" />
            <span className="workspace-skeleton h-14 w-full" />
          </div>
        ) : overrides.length === 0 ? (
          <div className="workspace-override-list__empty">
            <CalendarClock size={19} aria-hidden="true" />
            <p>No overrides saved for this staff member.</p>
          </div>
        ) : (
          <ul>
            {overrides.map((override) => (
              <li key={override.id}>
                <time dateTime={override.override_date}>
                  <strong>
                    {new Date(`${override.override_date}T12:00:00`).toLocaleDateString(undefined, {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </strong>
                  <span>
                    {override.is_closed
                      ? "Closed all day"
                      : `${override.start_time ?? "—"} – ${override.end_time ?? "—"}`}
                  </span>
                </time>
                <div className="min-w-0 flex-1">
                  <p>{override.is_closed ? "Unavailable" : "Partial availability"}</p>
                  {override.note && <span>{override.note}</span>}
                </div>
                {removalTarget !== override.id ? (
                  <button
                    type="button"
                    onClick={() => setRemovalTarget(override.id)}
                    className="workspace-button workspace-button--secondary"
                  >
                    Remove
                  </button>
                ) : (
                  <div className="workspace-service-card__delete-confirm" role="alert">
                    <span>Remove this override?</span>
                    <button
                      type="button"
                      onClick={() => deletion.mutate(override.id)}
                      disabled={deletion.isPending}
                      className="workspace-button workspace-button--danger"
                    >
                      {deletion.isPending ? "Removing…" : "Remove"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRemovalTarget(null)}
                      disabled={deletion.isPending}
                      className="workspace-button workspace-button--secondary"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
