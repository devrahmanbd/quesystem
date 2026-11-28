import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getRescheduleOfferedSlots, rescheduleBookingForOperator } from "@/lib/bookings.functions";
import { companyLocalDateString, formatCompanyWhen } from "@/lib/decision-deck";

export function OperatorReschedule({
  id,
  timezone,
  expectedVersion,
  onStale,
  onSaved,
}: {
  id: string;
  timezone: string | null;
  expectedVersion: number;
  onStale: () => void;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const today = companyLocalDateString(timezone, new Date());
  const [date, setDate] = useState(today);
  const [selected, setSelected] = useState("");
  const operation = useRef<{ slot: string; version: number; id: string } | null>(null);
  const getSlots = useServerFn(getRescheduleOfferedSlots);
  const reschedule = useServerFn(rescheduleBookingForOperator);
  const cache = useQueryClient();
  const slots = useQuery({
    queryKey: ["operator-reschedule-slots", id, date, expectedVersion],
    enabled: open && date >= today,
    queryFn: () => getSlots({ data: { bookingId: id, date } }),
  });
  const offered = slots.data?.supported ? slots.data.slots : [];
  const save = useMutation({
    mutationFn: async () => {
      if (!offered.includes(selected)) throw new Error("BOOKING_TRANSITION_INVALID");
      if (operation.current?.slot !== selected || operation.current.version !== expectedVersion) {
        operation.current = {
          slot: selected,
          version: expectedVersion,
          id: crypto.randomUUID(),
        };
      }
      return reschedule({
        data: {
          id,
          scheduledAt: selected,
          expectedVersion: expectedVersion,
          operationId: operation.current.id,
        },
      });
    },
    onSuccess: async () => {
      toast.success("Booking rescheduled");
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["my-bookings"] }),
        cache.invalidateQueries({ queryKey: ["booking-operations"] }),
        cache.invalidateQueries({ queryKey: ["business-home"] }),
        cache.invalidateQueries({ queryKey: ["decision-deck"] }),
        cache.invalidateQueries({ queryKey: ["today-schedule"] }),
      ]);
      onSaved();
    },
    onError: async (error) => {
      setSelected("");
      if (error.message.includes("BOOKING_VERSION_CONFLICT")) {
        await cache.invalidateQueries({ queryKey: ["my-bookings"] });
        toast.error("This booking changed. Reopen it before choosing a new time.");
        onStale();
        return;
      }
      await slots.refetch();
    },
  });
  return (
    <details
      className="space-y-3 border-t border-border py-4"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer font-semibold">Reschedule booking</summary>
      {open && (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <p className="text-sm text-muted-foreground">
            Times are in the company time zone. Moving a confirmed booking makes it pending
            confirmation.
          </p>
          <label className="grid gap-1">
            New date
            <input
              type="date"
              min={today}
              required
              value={date}
              disabled={save.isPending}
              className="min-w-0 rounded-lg border border-input px-3 py-2"
              onChange={(event) => {
                setDate(event.target.value);
                setSelected("");
                save.reset();
              }}
            />
          </label>
          {date >= today &&
            (slots.isPending ? (
              <p role="status">Checking offered times…</p>
            ) : slots.isError ? (
              <p role="alert">
                Couldn’t load offered times.{" "}
                <button
                  type="button"
                  className="workspace-panel__link"
                  onClick={() => void slots.refetch()}
                >
                  Try again
                </button>
              </p>
            ) : slots.data && !slots.data.supported ? (
              <p className="text-sm">
                {slots.data.reason === "event_booking"
                  ? "Event bookings cannot be rescheduled."
                  : slots.data.reason === "no_primary_staff"
                    ? "Assign a staff member before rescheduling."
                    : "This booking can no longer be rescheduled."}
              </p>
            ) : offered.length ? (
              <label className="grid gap-1">
                Offered time
                <select
                  required
                  value={offered.includes(selected) ? selected : ""}
                  className="rounded-lg border border-input px-3 py-2"
                  disabled={save.isPending}
                  onChange={(event) => {
                    setSelected(event.target.value);
                    save.reset();
                  }}
                >
                  <option value="">Choose a time</option>
                  {offered.map((slot) => (
                    <option key={slot} value={slot}>
                      {formatCompanyWhen(slot, timezone).time}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="text-sm">No offered times for this date.</p>
            ))}
          {save.isError && (
            <p role="alert" className="text-sm text-destructive">
              {save.error.message.includes("BOOKING_VERSION_CONFLICT")
                ? "This booking changed. Close and reopen it to review the latest version."
                : "The booking could not be moved. Check the refreshed times and try again."}
            </p>
          )}
          <button
            type="submit"
            className="workspace-button workspace-button--primary justify-self-start"
            disabled={save.isPending || slots.isFetching || !offered.includes(selected)}
          >
            {save.isPending ? "Rescheduling…" : "Confirm new time"}
          </button>
        </form>
      )}
    </details>
  );
}
