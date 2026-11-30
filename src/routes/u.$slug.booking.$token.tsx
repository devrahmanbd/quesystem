// @ts-nocheck
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  getBookingByToken,
  cancelByToken,
  rescheduleByToken,
  confirmBookingByToken,
  getRescheduleSlotsByToken,
} from "@/lib/booking.functions";
import { companyLocalDateString } from "@/lib/decision-deck";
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
  const { token } = Route.useParams();
  const router = useRouter();
  const fetchBooking = useServerFn(getBookingByToken);
  const fetchSlots = useServerFn(getRescheduleSlotsByToken);
  const doCancel = useServerFn(cancelByToken);
  const doReschedule = useServerFn(rescheduleByToken);
  const doConfirm = useServerFn(confirmBookingByToken);

  const q = useQuery({
    queryKey: ["booking", token],
    queryFn: () => fetchBooking({ data: { token } }),
  });
  const b: any = q.data;

  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (q.isLoading)
    return <div className="mx-auto max-w-xl p-12 text-sm text-muted-foreground">Loading…</div>;
  if (!b) {
    return (
      <div className="mx-auto max-w-xl p-12">
        <h1 className="text-2xl font-medium">Booking not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">This link is invalid or has expired.</p>
      </div>
    );
  }

  const today = companyLocalDateString(b.company?.timezone ?? null, new Date());
  const selectedDate = date || today;
  const cancelled = b.status === "cancelled";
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

  async function loadSlots() {
    if (selectedDate < today) return;
    setBusy(true);
    setSlots([]);
    setMsg(null);
    try {
      const r = await fetchSlots({ data: { token, date: selectedDate } });
      setSlots(r.slots);
      if (!r.slots.length) setMsg("No offered times for this date.");
    } catch {
      setMsg("Could not load offered times. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function pick(iso: string) {
    setBusy(true);
    setMsg(null);
    try {
      const currentStart = Date.parse(b.scheduled_at);
      await doReschedule({ data: { token, scheduledAt: iso } });
      setMsg(Date.parse(iso) === currentStart ? "Booking time unchanged." : "Booking rescheduled.");
      await router.invalidate();
      await q.refetch();
      setSlots([]);
    } catch (e: any) {
      setSlots([]);
      setMsg(
        e?.message === "BOOKING_VERSION_CONFLICT"
          ? "This booking or time changed. Refresh the booking and find times again."
          : (e?.message ?? "Could not reschedule."),
      );
      await q.refetch();
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!confirm("Cancel this booking?")) return;
    setBusy(true);
    setMsg(null);
    try {
      await doCancel({ data: { token } });
      setMsg("Booking cancelled.");
      await q.refetch();
    } catch (e: any) {
      setMsg(e?.message ?? "Could not cancel.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmBooking() {
    setBusy(true);
    setMsg(null);
    try {
      await doConfirm({ data: { token } });
      setMsg("Booking confirmed.");
      await q.refetch();
    } catch (e: any) {
      setMsg(e?.message ?? "Could not confirm.");
    } finally {
      setBusy(false);
    }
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
                {b.status}
              </span>
            }
          />
        </dl>
      </section>

      {msg && <p className="text-sm">{msg}</p>}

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

      {!cancelled && !b.service?.is_event && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">Reschedule</h2>
          <div className="flex gap-2">
            <input
              type="date"
              value={selectedDate}
              aria-label="New booking date"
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

      {!cancelled && (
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
