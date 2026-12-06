import { MyTimeOffSettings } from "@/components/availability-settings";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Calendar, Clock, Plus, Save, Trash2, User } from "@/components/icons";
import { QueIconTrigger } from "@/components/icon";
import { getMyCompanyTimezone } from "@/lib/bookings.functions";
import { formatCompanyWhen } from "@/lib/decision-deck";
import { usePermissions } from "@/hooks/use-permissions";
import {
  operatorNextStatuses,
  classifyBookingLifecycleFailure,
  type BookingLifecycleStatus,
} from "@/lib/booking-lifecycle";
import {
  canAuthorizedOperatorCancelBooking,
  classifyBookingCancellationFailure,
} from "@/lib/booking-cancellation";
import { refreshBookingWorkspaces } from "@/lib/booking-queue";
import { TeamShell } from "@/components/team-shell";
import {
  getMyStaffProfile,
  updateMyStaffProfile,
  listMyAssignedBookings,
  updateMyAssignedBookingStatus,
  listMyAvailability,
  upsertMyAvailability,
  deleteMyAvailability,
} from "@/lib/staff-portal.functions";

export const Route = createFileRoute("/_authenticated/staff")({
  component: StaffPage,
  head: () => ({
    meta: [
      { title: "Staff workspace | QUE" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "googlebot", content: "noindex, nofollow, noarchive" },
    ],
  }),
});

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const STAFF_HISTORY_PAGE_SIZE = 20;
const STAFF_BOOKING_READ_LIMIT = 500;
type Status = BookingLifecycleStatus;
const ACTION_LABEL: Partial<Record<Status, string>> = {
  confirmed: "Confirm appointment",
  completed: "Mark completed",
  no_show: "Mark no-show",
};

function StaffPage() {
  const getMe = useServerFn(getMyStaffProfile);
  const {
    data: profile,
    error,
    isLoading,
  } = useQuery({
    queryKey: ["my-staff-profile"],
    queryFn: () => getMe(),
    staleTime: 60_000,
    retry: 1,
  });

  if (error) throw error;
  if (isLoading)
    return (
      <TeamShell>
        <section
          className="workspace-staff-self-skeleton"
          aria-busy="true"
          aria-label="Loading staff workspace"
        >
          <div className="workspace-skeleton h-9 w-52" />
          <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
            <div className="workspace-skeleton h-96" />
            <div className="workspace-skeleton h-80" />
          </div>
        </section>
      </TeamShell>
    );

  if (!profile) {
    return (
      <TeamShell>
        <div className="workspace-staff-unlinked">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
            Staff portal
          </p>
          <h1 className="mt-3 font-display text-3xl">You're not linked to a team yet</h1>
          <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">
            Ask your business owner to link your email to a staff profile from their dashboard. Once
            linked, your queue and schedule appear here.
          </p>
          <Link
            to="/dashboard"
            className="mt-6 inline-block rounded-lg border border-border px-4 py-2 text-sm hover:bg-muted"
          >
            Go to my dashboard
          </Link>
        </div>
      </TeamShell>
    );
  }

  return (
    <TeamShell>
      <div className="workspace-staff-self__header">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
            Staff portal
          </p>
          <h1 className="mt-2 font-display text-3xl">{profile.display_name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {profile.title || "Team member"} · {profile.company?.name}
          </p>
        </div>
        {profile.company?.slug && (
          <Link
            to="/u/$slug"
            params={{ slug: profile.company.slug }}
            className="text-xs font-medium uppercase tracking-widest text-muted-foreground hover:text-foreground"
          >
            View public page →
          </Link>
        )}
      </div>

      <div className="workspace-staff-self__grid">
        <BookingsPanel />
        <div className="space-y-6">
          <AvailabilityPanel />
          <MyTimeOffSettings staffId={profile.id} />
          <ProfilePanel
            initial={{
              display_name: profile.display_name,
              title: profile.title ?? "",
              bio: profile.bio ?? "",
              avatar_url: profile.avatar_url ?? "",
            }}
          />
        </div>
      </div>
    </TeamShell>
  );
}

function BookingsPanel() {
  const list = useServerFn(listMyAssignedBookings);
  const getTimezone = useServerFn(getMyCompanyTimezone);
  const { data: zone, isPending: timezoneLoading } = useQuery({
    queryKey: ["my-company-timezone"],
    queryFn: () => getTimezone(),
  });
  const timezone = zone?.timezone ?? "UTC";
  const [pastLimit, setPastLimit] = useState(STAFF_HISTORY_PAGE_SIZE);
  const update = useServerFn(updateMyAssignedBookingStatus);
  const access = usePermissions();
  const request = useRef<{
    id: string;
    expectedVersion: number;
    status: Status;
    reason?: string;
    operationId: string;
  } | null>(null);
  const submitting = useRef(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ id: string; text: string; error?: boolean } | null>(
    null,
  );
  const qc = useQueryClient();
  const {
    data: rows = [],
    error,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["my-assigned-bookings"],
    queryFn: () => list(),
    staleTime: 30_000,
    retry: 1,
  });

  const mut = useMutation({
    mutationFn: update,
  });

  async function updateBooking({
    id,
    status,
    expectedVersion,
    reason,
  }: {
    id: string;
    status: Status;
    expectedVersion: number;
    reason?: string;
  }) {
    if (submitting.current || access.loading || access.error) return;
    if (!access.has(status === "cancelled" ? "bookings.cancel" : "bookings.edit")) return;
    submitting.current = true;
    setSaving(true);
    setFeedback(null);
    const previous = request.current;
    const command =
      previous?.id === id &&
      previous.status === status &&
      previous.expectedVersion === expectedVersion &&
      previous.reason === reason
        ? previous
        : { id, status, expectedVersion, reason, operationId: crypto.randomUUID() };
    request.current = command;
    try {
      const result = await mut.mutateAsync({ data: command });
      request.current = null;
      await refreshBookingWorkspaces(qc);
      const saved = qc
        .getQueryData<typeof rows>(["my-assigned-bookings"])
        ?.find((row) => row.id === id);
      if (
        qc.getQueryState(["my-assigned-bookings"])?.status === "success" &&
        saved?.status === status &&
        saved.operation_version === result.operation_version
      ) {
        setFeedback({ id, text: "Appointment updated." });
      } else {
        setFeedback({
          id,
          text: "Could not verify the change. Reload before trying again.",
          error: true,
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : undefined;
      const kind =
        status === "cancelled"
          ? classifyBookingCancellationFailure(message)
          : classifyBookingLifecycleFailure(message);
      if (kind === "conflict" || kind === "forbidden" || kind === "invalid") {
        request.current = null;
        await refetch();
      }
      const text =
        kind === "conflict"
          ? "This appointment changed. Review its current status before trying again."
          : kind === "forbidden"
            ? "You do not have permission to change this appointment."
            : kind === "invalid"
              ? "This change is no longer available for the appointment."
              : "The change could not be verified. Try again to check the same request.";
      setFeedback({ id, text, error: true });
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  if (isLoading || timezoneLoading) return <StaffQueueSkeleton />;
  if (error) {
    return (
      <section className="rounded-xl border border-border bg-card p-6" role="alert">
        <h2 className="font-display text-lg">My queue</h2>
        <p className="mt-2 text-sm">Your assigned bookings could not be loaded.</p>
        <button type="button" className="workspace-panel__link mt-3" onClick={() => void refetch()}>
          Retry assigned bookings
        </button>
      </section>
    );
  }

  const recentCutoff = Date.now() - 60 * 60 * 1000;
  const upcoming = rows
    .filter((row) => new Date(row.scheduled_at).getTime() >= recentCutoff)
    .reverse();
  const past = rows.filter((row) => new Date(row.scheduled_at).getTime() < recentCutoff);
  const reachedReadLimit = rows.length >= STAFF_BOOKING_READ_LIMIT;

  return (
    <section className="rounded-xl border border-border bg-card p-6">
      <header className="mb-4 flex items-center gap-2">
        <Calendar className="h-4 w-4 text-signature-coral" />
        <h2 className="font-display text-lg">My queue</h2>
        <span className="ml-auto text-xs text-muted-foreground">
          {rows.length} {reachedReadLimit ? "loaded" : "total"}
        </span>
      </header>

      <p className="mb-3 text-xs text-muted-foreground">
        {zone?.timezone
          ? `Times shown in ${timezone}`
          : "Company time zone unavailable. Times shown in UTC."}
      </p>
      {reachedReadLimit && (
        <p className="mb-3 text-sm text-muted-foreground">
          Older bookings may be missing from this queue.
        </p>
      )}

      {rows.length === 0 && (
        <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No bookings assigned to you yet.
        </p>
      )}

      {upcoming.length > 0 && (
        <>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Upcoming
          </h3>
          <ul className="space-y-2">
            {upcoming.map((b) => (
              <BookingRow
                key={b.id}
                b={b}
                timezone={timezone}
                disabled={saving || access.loading}
                canEdit={!access.error && access.has("bookings.edit")}
                canCancel={!access.error && access.has("bookings.cancel")}
                feedback={feedback?.id === b.id ? feedback : null}
                onStatus={(status, reason) =>
                  updateBooking({
                    id: b.id,
                    status,
                    expectedVersion: b.operation_version,
                    reason,
                  })
                }
              />
            ))}
          </ul>
        </>
      )}

      {past.length > 0 && (
        <>
          <h3 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Past
          </h3>
          <ul className="space-y-2 opacity-80">
            {past.slice(0, pastLimit).map((b) => (
              <BookingRow
                key={b.id}
                b={b}
                timezone={timezone}
                disabled={saving || access.loading}
                canEdit={!access.error && access.has("bookings.edit")}
                canCancel={!access.error && access.has("bookings.cancel")}
                feedback={feedback?.id === b.id ? feedback : null}
                onStatus={(status, reason) =>
                  updateBooking({
                    id: b.id,
                    status,
                    expectedVersion: b.operation_version,
                    reason,
                  })
                }
              />
            ))}
          </ul>
          {past.length > pastLimit && (
            <button
              type="button"
              className="workspace-panel__link mt-3"
              onClick={() => setPastLimit((limit) => limit + STAFF_HISTORY_PAGE_SIZE)}
            >
              Show older bookings
            </button>
          )}
        </>
      )}
    </section>
  );
}

function StaffQueueSkeleton() {
  return (
    <section
      className="rounded-xl border border-border bg-card p-6"
      aria-busy="true"
      aria-label="Loading your assigned appointments"
    >
      <div className="h-5 w-28 animate-pulse rounded bg-muted" />
      <div className="mt-5 space-y-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="h-20 animate-pulse rounded-lg border border-border bg-background"
          />
        ))}
      </div>
    </section>
  );
}

function BookingRow({
  b,
  timezone,
  onStatus,
  disabled,
  canEdit,
  canCancel,
  feedback,
}: {
  b: Awaited<ReturnType<typeof listMyAssignedBookings>>[number];
  timezone: string;
  onStatus: (status: Status, reason?: string) => Promise<void>;
  disabled: boolean;
  canEdit: boolean;
  canCancel: boolean;
  feedback: { text: string; error?: boolean } | null;
}) {
  const when = formatCompanyWhen(b.scheduled_at, timezone);
  const [reason, setReason] = useState("");
  const [showCancel, setShowCancel] = useState(false);
  const hasVersion = Number.isInteger(b.operation_version) && b.operation_version >= 1;
  const actions = canEdit && hasVersion ? operatorNextStatuses(b.status) : [];
  const cancellable = canCancel && hasVersion && canAuthorizedOperatorCancelBooking(b.status);
  return (
    <li className="rounded-lg border border-border p-3 text-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium">{b.customer_name}</p>
          <p className="text-xs text-muted-foreground">
            {b.service?.name || "Booking"}
            {b.service?.duration_minutes ? ` · ${b.service.duration_minutes} min` : ""}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            <time dateTime={b.scheduled_at}>
              {when.day} · {when.time}
            </time>
          </p>
          {b.notes && <p className="mt-1 text-xs italic text-muted-foreground">"{b.notes}"</p>}
        </div>
        <span className="shrink-0 capitalize text-muted-foreground">
          {b.status.replaceAll("_", " ")}
        </span>
      </div>
      {(actions.length > 0 || cancellable) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {actions.map((status) => (
            <button
              key={status}
              type="button"
              className="workspace-button workspace-button--secondary"
              disabled={disabled || showCancel}
              onClick={() => void onStatus(status)}
            >
              {ACTION_LABEL[status]}
            </button>
          ))}
          {cancellable && !showCancel && (
            <button
              type="button"
              className="workspace-button workspace-button--secondary"
              disabled={disabled}
              onClick={() => setShowCancel(true)}
            >
              Cancel appointment
            </button>
          )}
        </div>
      )}
      {cancellable && showCancel && (
        <form
          className="mt-3 grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim()) void onStatus("cancelled", reason.trim());
          }}
        >
          <label className="grid gap-1">
            Reason for cancellation
            <textarea
              required
              maxLength={500}
              value={reason}
              disabled={disabled}
              className="rounded-md border border-input p-2"
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="workspace-button workspace-button--secondary"
              disabled={disabled}
              onClick={() => setShowCancel(false)}
            >
              Keep appointment
            </button>
            <button
              type="submit"
              className="workspace-button workspace-button--danger"
              disabled={disabled || !reason.trim()}
            >
              Confirm cancellation
            </button>
          </div>
        </form>
      )}
      {feedback && (
        <p role={feedback.error ? "alert" : "status"} className="mt-2 text-sm">
          {feedback.text}
        </p>
      )}
    </li>
  );
}

function AvailabilityPanel() {
  const list = useServerFn(listMyAvailability);
  const up = useServerFn(upsertMyAvailability);
  const del = useServerFn(deleteMyAvailability);
  const qc = useQueryClient();
  const {
    data: slots = [],
    error,
    isLoading,
  } = useQuery({
    queryKey: ["my-availability"],
    queryFn: () => list(),
    staleTime: 60_000,
    retry: 1,
  });
  const [draft, setDraft] = useState({ weekday: 1, start_time: "09:00", end_time: "17:00" });
  const [removalTarget, setRemovalTarget] = useState<string | null>(null);
  const timeError =
    !draft.start_time || !draft.end_time
      ? "Add a start and end time."
      : draft.end_time <= draft.start_time
        ? "End time must be after start time."
        : null;

  const add = useMutation({
    mutationFn: () => up({ data: draft }),
    onSuccess: () => {
      toast.success("Availability added");
      void qc.invalidateQueries({ queryKey: ["my-availability"] });
    },
    onError: () => toast.error("We couldn’t save that availability period. Please try again."),
  });
  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      toast.success("Availability removed");
      setRemovalTarget(null);
      void qc.invalidateQueries({ queryKey: ["my-availability"] });
    },
    onError: () => toast.error("We couldn’t remove that availability period. Please try again."),
  });

  if (error) throw error;
  return (
    <section className="workspace-staff-self-card" aria-labelledby="staff-availability-title">
      <header className="workspace-staff-self-card__header">
        <Clock className="h-4 w-4 text-signature-coral" aria-hidden="true" />
        <div>
          <h2 id="staff-availability-title">Weekly availability</h2>
          <p>Set the hours customers can request appointments with you.</p>
        </div>
      </header>
      <div className="workspace-staff-availability__list">
        {isLoading ? (
          <div className="space-y-2" aria-busy="true">
            <div className="workspace-skeleton h-10 w-full" />
            <div className="workspace-skeleton h-10 w-full" />
          </div>
        ) : slots.length === 0 ? (
          <p className="text-xs text-muted-foreground">No weekly hours set yet.</p>
        ) : (
          <ul>
            {slots.map((slot) => (
              <li key={slot.id}>
                <span>
                  <strong>{WEEKDAYS[slot.weekday]}</strong> · {slot.start_time.slice(0, 5)} –{" "}
                  {slot.end_time.slice(0, 5)}
                </span>
                {removalTarget !== slot.id ? (
                  <button
                    type="button"
                    onClick={() => setRemovalTarget(slot.id)}
                    aria-label={`Remove ${WEEKDAYS[slot.weekday]} availability`}
                    className="workspace-icon-button workspace-icon-button--danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : (
                  <div className="workspace-service-card__delete-confirm" role="alert">
                    <span>Remove this period?</span>
                    <button
                      type="button"
                      onClick={() => remove.mutate(slot.id)}
                      disabled={remove.isPending}
                      className="workspace-button workspace-button--danger"
                    >
                      {remove.isPending ? "Removing…" : "Remove"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRemovalTarget(null)}
                      disabled={remove.isPending}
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
      </div>
      <div className="workspace-staff-availability__form">
        <label>
          <span>Day</span>
          <select
            value={draft.weekday}
            onChange={(event) => setDraft({ ...draft, weekday: Number(event.target.value) })}
          >
            {WEEKDAYS.map((day, index) => (
              <option key={index} value={index}>
                {day}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Start</span>
          <input
            type="time"
            value={draft.start_time}
            onChange={(event) => setDraft({ ...draft, start_time: event.target.value })}
          />
        </label>
        <label>
          <span>End</span>
          <input
            type="time"
            value={draft.end_time}
            onChange={(event) => setDraft({ ...draft, end_time: event.target.value })}
          />
        </label>
        {/* Icon + colour refresh (2026-11-23): hovering or pressing the
            button animates its plus. */}
        <QueIconTrigger animateOnHover animateOnTap>
          <button
            type="button"
            onClick={() => add.mutate()}
            disabled={add.isPending || Boolean(timeError)}
            className="workspace-button workspace-button--primary"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />{" "}
            {add.isPending ? "Adding…" : "Add period"}
          </button>
        </QueIconTrigger>
      </div>
      {timeError && (
        <p className="workspace-staff-availability__error" role="alert">
          {timeError}
        </p>
      )}
    </section>
  );
}

function ProfilePanel({
  initial,
}: {
  initial: { display_name: string; title: string; bio: string; avatar_url: string };
}) {
  const save = useServerFn(updateMyStaffProfile);
  const qc = useQueryClient();
  const [v, setV] = useState(initial);
  const mut = useMutation({
    mutationFn: () => save({ data: v }),
    onSuccess: () => {
      toast.success("Profile updated");
      void qc.invalidateQueries({ queryKey: ["my-staff-profile"] });
    },
    onError: () => toast.error("We couldn’t update your profile. Please try again."),
  });
  const nameError = !v.display_name.trim() ? "Add a display name before saving." : null;
  const inp =
    "mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none";
  return (
    <section className="workspace-staff-self-card" aria-labelledby="staff-profile-title">
      <header className="workspace-staff-self-card__header">
        <User className="h-4 w-4 text-signature-coral" aria-hidden="true" />
        <div>
          <h2 id="staff-profile-title">My profile</h2>
          <p>Keep your public booking profile accurate and recognisable.</p>
        </div>
      </header>
      <div className="workspace-staff-profile__fields">
        {nameError && (
          <p className="workspace-staff-availability__error" role="alert">
            {nameError}
          </p>
        )}
        <label className="block text-xs">
          <span className="text-muted-foreground">Display name</span>
          <input
            className={inp}
            aria-invalid={Boolean(nameError) || undefined}
            value={v.display_name}
            onChange={(e) => setV({ ...v, display_name: e.target.value })}
          />
        </label>
        <label className="block text-xs">
          <span className="text-muted-foreground">Title</span>
          <input
            className={inp}
            value={v.title}
            onChange={(e) => setV({ ...v, title: e.target.value })}
          />
        </label>
        <label className="block text-xs">
          <span className="text-muted-foreground">Bio</span>
          <textarea
            rows={3}
            className={inp}
            value={v.bio}
            onChange={(e) => setV({ ...v, bio: e.target.value })}
          />
        </label>
      </div>
      <button
        type="button"
        onClick={() => mut.mutate()}
        disabled={mut.isPending || Boolean(nameError)}
        className="workspace-button workspace-button--primary mt-4"
      >
        <Save className="h-3.5 w-3.5" aria-hidden="true" />{" "}
        {mut.isPending ? "Saving…" : "Save profile"}
      </button>
    </section>
  );
}
