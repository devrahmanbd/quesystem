import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getAvailableSlots } from "@/lib/booking.functions";
import { rescheduleBookingForOperator } from "@/lib/bookings.functions";
import { companyLocalDateString, formatCompanyWhen } from "@/lib/decision-deck";

export function OperatorReschedule({
  id,
  timezone,
  onSaved,
}: {
  id: string;
  timezone: string | null;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const today = companyLocalDateString(timezone, new Date());
  const [date, setDate] = useState(today);
  const [selected, setSelected] = useState("");
  const operation = useRef<{ slot: string; version: number; id: string } | null>(null);
  const getSlots = useServerFn(getAvailableSlots);
  const reschedule = useServerFn(rescheduleBookingForOperator);
  const cache = useQueryClient();
  const details = useQuery({
    queryKey: ["my-bookings", "reschedule-inputs", id],
    enabled: open,
    gcTime: 0,
    queryFn: async () => {
      // This narrow projection uses the existing owner/assigned-staff read policy.
      // It never reads names or contacts or widens the masked queue's audience.
      const { data, error } = await supabase
        .from("bookings")
        .select(
          "company_id, service_id, staff_id, assigned_staff_ids, party_size, scheduled_at, status, operation_version, service:services(is_event)",
        )
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const booking = details.data;
  const staffId = booking?.staff_id;
  const supported = Boolean(
    booking &&
    staffId &&
    booking.service_id &&
    booking.service?.is_event === false &&
    (booking.status === "pending" || booking.status === "confirmed") &&
    (booking.assigned_staff_ids ?? []).every((assigned) => assigned === staffId),
  );
  const slots = useQuery({
    queryKey: ["operator-reschedule-slots", id, date, booking?.operation_version],
    enabled: open && supported && date >= today,
    queryFn: () => {
      if (!booking?.service_id || !staffId) throw new Error("Booking unavailable");
      return getSlots({
        data: {
          date,
          companyId: booking.company_id,
          serviceId: booking.service_id,
          staffId,
          partySize: booking.party_size,
        },
      });
    },
  });
  const offered = (slots.data?.slots ?? []).filter(
    (slot) => Date.parse(slot) !== Date.parse(booking?.scheduled_at ?? ""),
  );
  const save = useMutation({
    mutationFn: async () => {
      if (!booking || !offered.includes(selected)) throw new Error("BOOKING_TRANSITION_INVALID");
      if (
        operation.current?.slot !== selected ||
        operation.current.version !== booking.operation_version
      ) {
        operation.current = {
          slot: selected,
          version: booking.operation_version,
          id: crypto.randomUUID(),
        };
      }
      return reschedule({
        data: {
          id,
          scheduledAt: selected,
          expectedVersion: booking.operation_version,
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
    onError: async () => {
      await slots.refetch();
    },
  });
  return (
    <details
      className="space-y-3 border-t border-border py-4"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer font-semibold">Reschedule booking</summary>
      {details.isPending ? (
        <p role="status">Loading booking availability…</p>
      ) : details.isError ? (
        <p role="alert">
          Couldn’t read the booking.{" "}
          <button
            type="button"
            className="workspace-panel__link"
            onClick={() => void details.refetch()}
          >
            Try again
          </button>
        </p>
      ) : !supported ? (
        <p className="text-sm text-muted-foreground">
          Offered times are unavailable for this booking.
        </p>
      ) : (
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
