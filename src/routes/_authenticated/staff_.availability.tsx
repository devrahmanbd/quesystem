import { MyTimeOffSettings } from "@/components/availability-settings";
import { QueIconTrigger } from "@/components/icon";
import { Clock, Plus, Trash2 } from "@/components/icons";
import { TeamShell } from "@/components/team-shell";
import {
  deleteMyAvailability,
  getMyStaffProfile,
  listMyAvailability,
  upsertMyAvailability,
} from "@/lib/staff-portal.functions";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/staff_/availability")({
  component: StaffAvailabilityPage,
  head: () => ({ meta: [{ title: "My Availability | QUE" }] }),
});

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function StaffAvailabilityPage() {
  const readProfile = useServerFn(getMyStaffProfile);
  const profile = useQuery({
    queryKey: ["my-staff-profile"],
    queryFn: () => readProfile(),
    staleTime: 60_000,
  });

  return (
    <TeamShell>
      <section aria-labelledby="my-availability-title" className="min-w-0 space-y-4">
        <h1 id="my-availability-title" className="border-b border-border pb-3 text-2xl font-light">
          My Availability
        </h1>
        {profile.isPending ? (
          <p role="status">Loading your availability…</p>
        ) : profile.isError ? (
          <div role="alert">
            <p>Your staff profile could not be loaded.</p>
            <button
              type="button"
              className="workspace-button workspace-button--secondary"
              onClick={() => void profile.refetch()}
            >
              Try again
            </button>
          </div>
        ) : profile.data ? (
          <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
            <AvailabilityPanel />
            <MyTimeOffSettings staffId={profile.data.id} />
          </div>
        ) : (
          <p>This page requires a linked staff profile.</p>
        )}
      </section>
    </TeamShell>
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
