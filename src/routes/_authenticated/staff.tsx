import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Calendar, Clock, Plus, Save, Trash2, User } from "@/components/icons";
import { DashboardShell } from "@/components/dashboard-shell";
import {
  getMyStaffProfile,
  updateMyStaffProfile,
  listMyAssignedBookings,
  updateMyAssignedBookingStatus,
  listMyAvailability,
  upsertMyAvailability,
  deleteMyAvailability,
} from "@/lib/staff-portal.functions";

export const Route = createFileRoute("/_authenticated/staff")({ component: StaffPage });

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const STATUSES = ["pending", "confirmed", "completed", "cancelled", "no_show"] as const;
type Status = (typeof STATUSES)[number];

function StaffPage() {
  const getMe = useServerFn(getMyStaffProfile);
  const { data: profile, isLoading } = useQuery({
    queryKey: ["my-staff-profile"],
    queryFn: () => getMe(),
  });

  if (isLoading) {
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">Loading…</p>
      </DashboardShell>
    );
  }

  if (!profile) {
    return (
      <DashboardShell>
        <div className="rounded-xl border border-border bg-card p-10 text-center">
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
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      <div className="mb-8 flex items-end justify-between">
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

      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <BookingsPanel />
        <div className="space-y-6">
          <AvailabilityPanel />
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
    </DashboardShell>
  );
}

function BookingsPanel() {
  const list = useServerFn(listMyAssignedBookings);
  const update = useServerFn(updateMyAssignedBookingStatus);
  const qc = useQueryClient();
  const { data: rows = [] } = useQuery({
    queryKey: ["my-assigned-bookings"],
    queryFn: () => list(),
  });

  const mut = useMutation({
    mutationFn: (v: { id: string; status: Status }) => update({ data: v }),
    onSuccess: () => {
      toast.success("Updated");
      qc.invalidateQueries({ queryKey: ["my-assigned-bookings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const upcoming = rows.filter(
    (r: any) => new Date(r.scheduled_at) >= new Date(Date.now() - 60 * 60 * 1000),
  );
  const past = rows.filter(
    (r: any) => new Date(r.scheduled_at) < new Date(Date.now() - 60 * 60 * 1000),
  );

  return (
    <section className="rounded-xl border border-border bg-card p-6">
      <header className="mb-4 flex items-center gap-2">
        <Calendar className="h-4 w-4 text-signature-coral" />
        <h2 className="font-display text-lg">My queue</h2>
        <span className="ml-auto text-xs text-muted-foreground">{rows.length} total</span>
      </header>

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
            {upcoming.map((b: any) => (
              <BookingRow key={b.id} b={b} onStatus={(s) => mut.mutate({ id: b.id, status: s })} />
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
            {past.slice(0, 20).map((b: any) => (
              <BookingRow key={b.id} b={b} onStatus={(s) => mut.mutate({ id: b.id, status: s })} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function BookingRow({ b, onStatus }: { b: any; onStatus: (s: Status) => void }) {
  const when = new Date(b.scheduled_at);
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
            {when.toLocaleDateString()} ·{" "}
            {when.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </p>
          {b.notes && <p className="mt-1 text-xs italic text-muted-foreground">"{b.notes}"</p>}
        </div>
        <select
          value={b.status}
          onChange={(e) => onStatus(e.target.value as Status)}
          className="rounded-md border border-input bg-background px-2 py-1 text-xs"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace("_", " ")}
            </option>
          ))}
        </select>
      </div>
    </li>
  );
}

function AvailabilityPanel() {
  const list = useServerFn(listMyAvailability);
  const up = useServerFn(upsertMyAvailability);
  const del = useServerFn(deleteMyAvailability);
  const qc = useQueryClient();
  const { data: slots = [] } = useQuery({ queryKey: ["my-availability"], queryFn: () => list() });
  const [draft, setDraft] = useState({ weekday: 1, start_time: "09:00", end_time: "17:00" });

  const add = useMutation({
    mutationFn: () => up({ data: draft }),
    onSuccess: () => {
      toast.success("Added");
      qc.invalidateQueries({ queryKey: ["my-availability"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      toast.success("Removed");
      qc.invalidateQueries({ queryKey: ["my-availability"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <section className="rounded-xl border border-border bg-card p-6">
      <header className="mb-4 flex items-center gap-2">
        <Clock className="h-4 w-4 text-signature-coral" />
        <h2 className="font-display text-lg">Weekly availability</h2>
      </header>

      <ul className="mb-4 space-y-1.5">
        {slots.length === 0 && <p className="text-xs text-muted-foreground">No hours set.</p>}
        {slots.map((s: any) => (
          <li
            key={s.id}
            className="flex items-center justify-between rounded-md border border-border px-3 py-1.5 text-xs"
          >
            <span>
              <span className="font-medium">{WEEKDAYS[s.weekday]}</span> ·{" "}
              {s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)}
            </span>
            <button
              onClick={() => remove.mutate(s.id)}
              className="text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-[1fr_auto_auto_auto] items-end gap-2">
        <label className="text-xs">
          <span className="text-muted-foreground">Day</span>
          <select
            value={draft.weekday}
            onChange={(e) => setDraft({ ...draft, weekday: Number(e.target.value) })}
            className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5"
          >
            {WEEKDAYS.map((d, i) => (
              <option key={i} value={i}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          <span className="text-muted-foreground">Start</span>
          <input
            type="time"
            value={draft.start_time}
            onChange={(e) => setDraft({ ...draft, start_time: e.target.value })}
            className="mt-1 rounded-md border border-input bg-background px-2 py-1.5"
          />
        </label>
        <label className="text-xs">
          <span className="text-muted-foreground">End</span>
          <input
            type="time"
            value={draft.end_time}
            onChange={(e) => setDraft({ ...draft, end_time: e.target.value })}
            className="mt-1 rounded-md border border-input bg-background px-2 py-1.5"
          />
        </label>
        <button
          onClick={() => add.mutate()}
          disabled={add.isPending}
          className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" /> Add
        </button>
      </div>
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
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["my-staff-profile"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const inp =
    "mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none";
  return (
    <section className="rounded-xl border border-border bg-card p-6">
      <header className="mb-4 flex items-center gap-2">
        <User className="h-4 w-4 text-signature-coral" />
        <h2 className="font-display text-lg">My profile</h2>
      </header>
      <div className="space-y-3">
        <label className="block text-xs">
          <span className="text-muted-foreground">Display name</span>
          <input
            className={inp}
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
        onClick={() => mut.mutate()}
        disabled={mut.isPending}
        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
      >
        <Save className="h-3.5 w-3.5" /> Save
      </button>
    </section>
  );
}
