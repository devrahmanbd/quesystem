import { useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  bookingAccountError,
  changeCustomerBooking,
  readCustomerRescheduleSlots,
  type CustomerBooking,
  type CustomerBookingAction,
} from "@/lib/customer-booking-account";
import { isCompanyLocalDate } from "@/lib/availability-contract";
import { companyLocalDateString } from "@/lib/decision-deck";
import { toast } from "sonner";

const labels: Record<CustomerBookingAction, string> = {
  confirm: "Confirm booking",
  reschedule: "Reschedule",
  cancel: "Cancel booking",
};

const statusLabels: Record<CustomerBooking["status"], string> = {
  pending: "Pending confirmation",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No-show",
};

export function CustomerAccountBooking({
  booking,
  readPersisted,
  onPersisted,
  refresh,
}: {
  booking: CustomerBooking;
  readPersisted: () => Promise<CustomerBooking | null>;
  onPersisted: (next: CustomerBooking) => void;
  refresh: () => Promise<unknown>;
}) {
  const [intent, setIntent] = useState<{ action: CustomerBookingAction; version: number } | null>(null);
  const [reason, setReason] = useState("");
  const [selected, setSelected] = useState("");
  const today = companyLocalDateString(booking.timezone, new Date());
  const [date, setDate] = useState(today);
  const [pending, setPending] = useState(false);
  const locked = useRef(false);
  const [feedback, setFeedback] = useState("");
  const fieldId = useId();
  const dateTime = new Intl.DateTimeFormat(undefined, {
    year: "numeric", month: "short", day: "numeric",
    hour: "numeric", minute: "2-digit", timeZoneName: "short", timeZone: booking.timezone,
  });
  const time = new Intl.DateTimeFormat(undefined, {
    hour: "numeric", minute: "2-digit", timeZoneName: "short", timeZone: booking.timezone,
  });
  const validDate = isCompanyLocalDate(date) && date >= today;
  const current = intent?.version === booking.version && booking.actions.includes(intent.action);
  const slots = useQuery({
    queryKey: ["customer-account-offered-slots", booking.id, intent?.version, date],
    enabled: intent?.action === "reschedule" && current && validDate,
    queryFn: async () => {
      const offered = await readCustomerRescheduleSlots(booking.id, date);
      return offered.filter(slot => Date.parse(slot.start_at) !== Date.parse(booking.scheduledAt));
    },
    retry: false,
    gcTime: 0,
  });
  const slotError = slots.error
    ? bookingAccountError(slots.error)
    : null;

  function open(action: CustomerBookingAction) {
    setFeedback("");
    setReason("");
    setSelected("");
    setDate(today);
    setIntent({ action, version: booking.version });
  }

  async function submit() {
    if (locked.current || !intent || !current) return;
    const { action, version } = intent;
    const fields = { id: booking.id, version };
    if (action === "cancel" && reason.trim().length < 3) return;
    if (action === "reschedule" && !slots.data?.some(slot => slot.start_at === selected)) return;
    locked.current = true;
    setPending(true);
    setFeedback("");
    let accepted = false;
    try {
      await changeCustomerBooking(
        action === "reschedule"
          ? { ...fields, action, scheduledAt: selected }
          : action === "cancel"
            ? { ...fields, action, reason: reason.trim() }
            : { ...fields, action },
      );
      accepted = true;
      const saved = await readPersisted();
      if (!saved) throw new Error("Booking missing after action");
      setIntent(null);
      onPersisted(saved);
      const expected = action === "confirm" ? "confirmed" : action === "cancel" ? "cancelled" : "pending";
      if (saved.status !== expected || (action === "reschedule" && Date.parse(saved.scheduledAt) !== Date.parse(selected))) {
        toast.info("Your booking changed again. Review the latest details.", { id: booking.id });
        return;
      }
      const message = action === "reschedule" ? "Booking rescheduled. Please confirm the new time."
        : action === "confirm" ? "Booking confirmed." : "Booking cancelled.";
      toast.success(message, { id: booking.id });
    } catch (error) {
      if (accepted) {
        setFeedback("The change was accepted, but the latest booking could not be loaded. Review the booking before trying again.");
        setIntent(null);
        await refresh();
        return;
      }
      const failure = bookingAccountError(error);
      if (failure.refresh) {
        setIntent(null);
        await refresh();
        toast.error(failure.message, { id: booking.id });
      } else {
        setFeedback(failure.message);
      }
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  return (
    <li className="space-y-2 py-4 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="font-medium">{booking.serviceName ?? "Booking"}</span>
        <span className="text-muted-foreground">{statusLabels[booking.status]}</span>
      </div>
      <div className="text-muted-foreground">
        <time dateTime={booking.scheduledAt}>{dateTime.format(new Date(booking.scheduledAt))}</time>
        {booking.staffNames.length > 0 && <span> · {booking.staffNames.join(", ")}</span>}
      </div>
      {booking.status === "pending" && booking.confirmDeadline && (
        <p className="text-xs text-muted-foreground">
          Confirm by <time dateTime={booking.confirmDeadline}>{dateTime.format(new Date(booking.confirmDeadline))}</time>
        </p>
      )}
      {booking.actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {booking.actions.map(action => (
            <Button key={action} size="sm" className="min-h-11"
              variant={action === "confirm" ? "default" : "outline"}
              onClick={() => open(action)} disabled={pending}>
              {labels[action]}
            </Button>
          ))}
        </div>
      )}
      {!intent && feedback && <p role="alert" className="text-destructive">{feedback}</p>}
      <Dialog open={Boolean(intent)} onOpenChange={isOpen => { if (!isOpen && !pending) setIntent(null); }}>
        {intent && (
          <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg">
            <DialogHeader>
              <DialogTitle>{labels[intent.action]}</DialogTitle>
              <DialogDescription>
                {intent.action === "confirm"
                  ? `Confirm your appointment for ${dateTime.format(new Date(booking.scheduledAt))}?`
                  : intent.action === "cancel"
                    ? `Cancelling releases your appointment time.${booking.lateCancellation ? " The business’s late cancellation fee applies." : ""}`
                    : `Choose an available time in ${booking.timezone}. You’ll need to confirm the new time.`}
              </DialogDescription>
            </DialogHeader>
            {!current ? (
              <p role="alert">This booking changed. Close this dialog and review the latest details.</p>
            ) : (
              <form className="space-y-4" onSubmit={event => { event.preventDefault(); void submit(); }}>
                {intent.action === "cancel" && (
                  <div className="space-y-1">
                    <label htmlFor={fieldId}>Cancellation reason</label>
                    <textarea id={fieldId} value={reason} onChange={event => setReason(event.target.value)}
                      className="block min-h-20 w-full rounded-md border bg-background p-2"
                      required minLength={3} maxLength={500} disabled={pending} />
                  </div>
                )}
                {intent.action === "reschedule" && (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label htmlFor={fieldId}>New appointment date</label>
                      <input id={fieldId} type="date" min={today} value={date} disabled={pending}
                        className="block w-full rounded-md border bg-background p-2"
                        onChange={event => { setDate(event.target.value); setSelected(""); }} />
                    </div>
                    {date && !validDate && <p role="alert">Choose a valid date from today onward.</p>}
                    {validDate && slots.isPending && <p role="status">Loading offered times…</p>}
                    {slotError && <p role="alert">{slotError.message}</p>}
                    {slotError?.refresh ? (
                      <Button type="button" variant="outline" onClick={() => { setIntent(null); void refresh(); }}>
                        Refresh booking
                      </Button>
                    ) : slotError && (
                      <Button type="button" variant="outline" onClick={() => void slots.refetch()}>
                        Retry availability
                      </Button>
                    )}
                    {slots.data?.length === 0 && <p>No offered times for this date.</p>}
                    {!!slots.data?.length && (
                      <fieldset className="space-y-2" disabled={pending || slots.isFetching || slots.isError}>
                        <legend>Offered times</legend>
                        <div className="flex max-h-52 flex-wrap gap-2 overflow-y-auto p-1">
                          {slots.data.map(({ start_at }) => (
                            <label key={start_at} className="flex min-h-10 items-center gap-2 rounded-md border px-3">
                              <input type="radio" name="new-time" value={start_at} checked={selected === start_at}
                                onChange={() => setSelected(start_at)} />
                              {time.format(new Date(start_at))}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    )}
                  </div>
                )}
                {feedback && <p role="alert" className="text-destructive">{feedback}</p>}
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIntent(null)} disabled={pending}>
                    Go back
                  </Button>
                  <Button type="submit" variant={intent.action === "cancel" ? "destructive" : "default"}
                    disabled={pending
                      || (intent.action === "cancel" && reason.trim().length < 3)
                      || (intent.action === "reschedule" && (!selected || slots.isFetching || slots.isError))}>
                    {pending ? "Saving…" : intent.action === "reschedule" ? "Save new time" : labels[intent.action]}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </DialogContent>
        )}
      </Dialog>
    </li>
  );
}
