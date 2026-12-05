import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  getBookingByToken,
  cancelByToken,
  rescheduleByToken,
  confirmBookingByToken,
  getRescheduleSlotsByToken,
} from "@/lib/booking.functions";
import { companyLocalDateString } from "@/lib/decision-deck";
import { refreshBookingWorkspaces } from "@/lib/booking-queue";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/u/$slug/booking/$token")({
  component: ManageBooking,
  head: () => ({
    meta: [
      { title: "Manage your booking" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
});

function ManageBooking() {
  const { slug, token } = Route.useParams();
  return <BookingManager key={`${slug}/${token}`} slug={slug} token={token} />;
}

const BOOKING_TOKEN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function BookingManager({ slug, token }: { slug: string; token: string }) {
  const cache = useQueryClient();
  const validToken = BOOKING_TOKEN.test(token);
  const locked = useRef(false);
  const fetchBooking = useServerFn(getBookingByToken);
  const fetchSlots = useServerFn(getRescheduleSlotsByToken);
  const doCancel = useServerFn(cancelByToken);
  const doReschedule = useServerFn(rescheduleByToken);
  const doConfirm = useServerFn(confirmBookingByToken);

  const q = useQuery({
    queryKey: ["booking", slug, token],
    enabled: validToken,
    retry: false,
    queryFn: () => fetchBooking({ data: { token } }),
  });
  const b = q.data;

  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (q.isLoading)
    return <div className="mx-auto max-w-xl p-12 text-sm text-muted-foreground">Loading…</div>;
  if (q.isError) {
    return (
      <div className="mx-auto max-w-xl space-y-3 p-12">
        <h1 className="text-2xl font-medium">Booking unavailable</h1>
        <p role="alert" className="text-sm">
          Your booking could not be loaded. Try again.
        </p>
        <Button variant="outline" onClick={() => void q.refetch()} disabled={q.isFetching}>
          Retry booking
        </Button>
      </div>
    );
  }
  if (!b || b.company?.slug !== slug) {
    return (
      <div className="mx-auto max-w-xl p-12">
        <h1 className="text-2xl font-medium">Booking not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">This link is invalid or has expired.</p>
      </div>
    );
  }

  // Narrowed once: the guard above returns unless a booking loaded, but
  // control-flow narrowing does not reach into the nested handlers below,
  // so they read the narrowed alias.
  const booking = b;

  const today = companyLocalDateString(b.company?.timezone ?? null, new Date());
  const selectedDate = date || today;
  const cancelled = b.status === "cancelled";
  const active = b.status === "pending" || b.status === "confirmed";
  const local = new Intl.DateTimeFormat("en-US", {
    timeZone: b.company?.timezone || "UTC",
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(b.scheduled_at));
  // Phase 2.2: two-step confirmation. The deadline comes from the
  // booking_by_management_token RPC (confirm_deadline column).
  const deadline = b.confirm_deadline
    ? new Intl.DateTimeFormat("en-US", {
        timeZone: b.company?.timezone || "UTC",
        dateStyle: "full",
        timeStyle: "short",
      }).format(new Date(b.confirm_deadline))
    : null;

  async function run(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setMsg(null);
    try {
      await action();
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function loadSlots() {
    if (!active || selectedDate < today) return;
    await run(async () => {
      setSlots([]);
      try {
        const result = await fetchSlots({ data: { token, date: selectedDate } });
        setSlots(result.slots);
        if (!result.slots.length) setMsg("No offered times for this date.");
      } catch {
        setMsg("Could not load offered times. Try again.");
      }
    });
  }

  async function changeBooking(
    write: () => Promise<unknown>,
    matches: (row: NonNullable<typeof b>) => boolean,
    success: string,
  ) {
    if (!active) return;
    await run(async () => {
      setSlots([]);
      try {
        await write();
      } catch (error) {
        setMsg(
          error instanceof Error && error.message === "BOOKING_VERSION_CONFLICT"
            ? "This booking changed. Review its current details and try again."
            : "The booking change could not be completed. Review your booking before trying again.",
        );
        await q.refetch();
        return;
      }
      const updated = await q.refetch();
      await Promise.all([
        refreshBookingWorkspaces(cache),
        cache.invalidateQueries({ queryKey: ["account-bookings"] }),
        cache.invalidateQueries({ queryKey: ["tenant-customer-history"] }),
      ]);
      if (!updated.isError && updated.data?.company?.slug === slug && matches(updated.data)) {
        setMsg(success);
      } else {
        setMsg("Could not verify the updated booking. Refresh to check its current status.");
      }
    });
  }

  function pick(iso: string) {
    if (!slots.includes(iso)) return;
    const start = Date.parse(iso);
    const success =
      start === Date.parse(booking.scheduled_at)
        ? "Booking time unchanged."
        : "Booking rescheduled.";
    return changeBooking(
      () => doReschedule({ data: { token, scheduledAt: iso } }),
      (row) => Date.parse(row.scheduled_at) === start,
      success,
    );
  }

  function cancel() {
    if (locked.current || !confirm("Cancel this booking?")) return;
    return changeBooking(
      () => doCancel({ data: { token } }),
      (row) => row.status === "cancelled",
      "Booking cancelled.",
    );
  }

  function confirmBooking() {
    return changeBooking(
      () => doConfirm({ data: { token } }),
      (row) => row.status === "confirmed",
      "Booking confirmed.",
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-8 p-8">
      <header>
        <p className="text-xs uppercase tracking-widest text-muted-foreground">{b.company?.name}</p>
        <h1 className="mt-2 text-3xl font-medium">Your booking</h1>
      </header>

      <section className="rounded-lg border bg-card p-6 text-sm">
        <dl className="space-y-2">
          <Row label="Service" value={b.service?.name} />
          <Row label="With" value={b.staff?.display_name} />
          <Row label="When" value={local} />
          <Row label="Party size" value={String(b.party_size ?? 1)} />
          <Row
            label="Status"
            value={
              <span className={cancelled ? "text-destructive" : "text-emerald-600"}>
                {b.status.replaceAll("_", " ")}
              </span>
            }
          />
        </dl>
      </section>

      {msg && (
        <p role="status" className="text-sm">
          {msg}
        </p>
      )}

      {/* Phase 2.2: link-based confirmation. Opening this page does NOT
          confirm — only the button POSTs, so a link opener or preview
          cannot confirm by accident. */}
      {b.status === "pending" && (
        <section className="space-y-3 rounded-lg border bg-card p-6 text-sm">
          <h2 className="text-lg font-medium">Confirm your booking</h2>
          <p className="text-muted-foreground">
            {deadline
              ? `Please confirm by ${deadline}, or this slot will be released.`
              : "Please confirm this booking, or the slot may be released."}
          </p>
          <Button onClick={confirmBooking} disabled={busy}>
            Confirm booking
          </Button>
        </section>
      )}
      {b.status === "confirmed" && (
        <p className="text-sm text-emerald-600">This booking is confirmed.</p>
      )}

      {active && !b.service?.is_event && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">Reschedule</h2>
          <div className="flex gap-2">
            <input
              type="date"
              value={selectedDate}
              aria-label="New booking date"
              disabled={busy}
              min={today}
              onChange={(e) => {
                setDate(e.target.value);
                setSlots([]);
              }}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            />
            <Button variant="outline" onClick={loadSlots} disabled={busy || selectedDate < today}>
              Find times
            </Button>
          </div>
          {slots.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {slots.map((s) => (
                <button
                  key={s}
                  onClick={() => pick(s)}
                  disabled={busy}
                  className="rounded-md border px-3 py-1.5 text-xs hover:bg-accent"
                >
                  {new Intl.DateTimeFormat("en-US", {
                    timeZone: b.company?.timezone || "UTC",
                    timeStyle: "short",
                  }).format(new Date(s))}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {active && (
        <section className="border-t pt-6">
          <Button variant="destructive" onClick={cancel} disabled={busy}>
            Cancel booking
          </Button>
        </section>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b pb-1.5 last:border-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
