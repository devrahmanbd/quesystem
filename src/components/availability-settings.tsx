import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  listBusinessHours,
  upsertBusinessHours,
  deleteBusinessHours,
  listLocationBusinessHours,
  upsertLocationBusinessHours,
  deleteLocationBusinessHours,
} from "@/lib/business-hours.functions";
import {
  listCompanyHolidays,
  createCompanyHoliday,
  deleteCompanyHoliday,
} from "@/lib/company-holidays.functions";
import {
  listStaffAvailabilityForOwner,
  upsertStaffAvailabilityForOwner,
  deleteStaffAvailabilityForOwner,
} from "@/lib/staff-availability.functions";
import {
  listStaffTimeOff,
  upsertStaffTimeOff,
  deleteStaffTimeOff,
  listMyTimeOff,
  upsertMyTimeOff,
  deleteMyTimeOff,
} from "@/lib/staff-time-off.functions";

import { listLocations } from "@/lib/locations.functions";
import { LOCATIONS_QUERY_KEY } from "@/lib/workspace-reliability";
import { getMyCompanyTimezone } from "@/lib/bookings.functions";
import { companyLocalDateString, companyWallTimeInstant } from "@/lib/decision-deck";
import { formatBookingTime } from "@/lib/workspace-calendar";

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const input = "block w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2";
const value = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

function ScheduleRecords<Row extends { id: string }, Draft>({
  title,
  description,
  scope,
  list,
  save,
  remove,
  describe,
  fields,
  parse,
  editable = true,
}: {
  title: string;
  description: string;
  scope?: string;
  list: () => Promise<Row[]>;
  save: (draft: Draft, id?: string) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
  describe: (row: Row) => ReactNode;
  fields: (row?: Row) => ReactNode;
  parse: (form: FormData) => Draft;
  editable?: boolean;
}) {
  const key = ["availability-settings", title, scope];
  const query = useQuery({ queryKey: key, queryFn: list });
  const client = useQueryClient();
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [validation, setValidation] = useState("");
  const mutation = useMutation({
    mutationFn: (action: { draft: Draft; id?: string } | { removeId: string }) =>
      "removeId" in action ? remove(action.removeId) : save(action.draft, action.id),
    onSuccess: async (_, action) => {
      setEditing(null);
      setRemoving(null);
      const [readback] = await Promise.all([
        query.refetch(),
        ...[
          "today-schedule",
          "staff-today-schedule",
          "my-availability",
          "slots",
          "operator-reschedule-slots",
        ].map((source) => client.invalidateQueries({ queryKey: [source] })),
      ]);
      if (readback.isError) {
        // The write succeeded; only the verification read failed. Say so —
        // a false failure toast invites a duplicate/conflicting re-save.
        toast.warning(
          "Saved, but we couldn't refresh the schedule to verify it. Reload to confirm before making another change.",
          { id: `availability-readback-${title}` },
        );
      } else {
        toast.success("removeId" in action ? "Schedule entry removed" : "Schedule saved", {
          id: `availability-saved-${title}`,
        });
      }
    },
  });
  function edit(row: Row | "new" | null) {
    mutation.reset();
    setValidation("");
    setRemoving(null);
    setEditing(row);
  }
  return (
    <section className="min-w-0 space-y-3 border-t border-border py-4">
      <header>
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>
      {query.isPending ? (
        <p role="status">Loading…</p>
      ) : query.isError ? (
        <p role="alert">
          Couldn’t load these entries.{" "}
          <button
            type="button"
            className="workspace-panel__link"
            onClick={() => void query.refetch()}
          >
            Try again
          </button>
        </p>
      ) : (
        <>
          {query.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">No entries yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {query.data.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span className="min-w-0 break-words text-sm">{describe(row)}</span>
                  <div className="flex flex-wrap gap-3">
                    {editable && (
                      <button
                        type="button"
                        disabled={mutation.isPending}
                        className="workspace-panel__link"
                        onClick={() => edit(row)}
                      >
                        Edit
                      </button>
                    )}
                    {removing === row.id ? (
                      <>
                        <button
                          type="button"
                          disabled={mutation.isPending}
                          className="workspace-panel__link"
                          onClick={() => mutation.mutate({ removeId: row.id })}
                        >
                          Confirm removal
                        </button>
                        <button
                          type="button"
                          disabled={mutation.isPending}
                          onClick={() => setRemoving(null)}
                        >
                          Keep entry
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={mutation.isPending}
                        className="workspace-panel__link"
                        onClick={() => {
                          edit(null);
                          setRemoving(row.id);
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {editing ? (
            <form
              key={editing === "new" ? "new" : editing.id}
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={(event) => {
                event.preventDefault();
                setValidation("");
                try {
                  mutation.mutate({
                    draft: parse(new FormData(event.currentTarget)),
                    id: editing === "new" ? undefined : editing.id,
                  });
                } catch (error) {
                  setValidation(error instanceof Error ? error.message : "Check your entries.");
                }
              }}
            >
              {fields(editing === "new" ? undefined : editing)}
              <div className="flex flex-wrap gap-3 sm:col-span-2">
                <button
                  type="submit"
                  className="workspace-button workspace-button--primary"
                  disabled={mutation.isPending}
                >
                  {mutation.isPending ? "Saving…" : "Save entry"}
                </button>
                <button type="button" disabled={mutation.isPending} onClick={() => edit(null)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              className="workspace-button workspace-button--secondary"
              disabled={mutation.isPending}
              onClick={() => edit("new")}
            >
              Add entry
            </button>
          )}
          {(validation || mutation.isError) && (
            <p role="alert" className="text-sm text-destructive">
              {validation || "Couldn’t update the schedule. Check the entry and try again."}
            </p>
          )}
        </>
      )}
    </section>
  );
}

type Hours = { weekday: number; start_time: string; end_time: string };

function hoursFields(row?: Hours, options?: { closed: boolean; fixedWeekday: boolean }) {
  return (
    <>
      <label>
        Day
        {options?.fixedWeekday && <input type="hidden" name="weekday" value={row?.weekday} />}
        <select
          name="weekday"
          className={input}
          defaultValue={row?.weekday ?? 1}
          disabled={options?.fixedWeekday}
        >
          {weekdays.map((day, index) => (
            <option key={day} value={index}>
              {day}
            </option>
          ))}
        </select>
      </label>
      <label>
        Start time
        <input
          className={input}
          name="start"
          type="time"
          disabled={options?.closed}
          required={!options?.closed}
          defaultValue={row?.start_time.slice(0, 5)}
        />
      </label>
      <label>
        End time
        <input
          className={input}
          name="end"
          type="time"
          disabled={options?.closed}
          required={!options?.closed}
          defaultValue={row?.end_time.slice(0, 5)}
        />
      </label>
    </>
  );
}

function parseHours(form: FormData): Hours {
  const start_time = value(form, "start");
  const end_time = value(form, "end");
  if (!start_time || end_time <= start_time) throw new Error("End time must be after start time.");
  return { weekday: Number(value(form, "weekday")), start_time, end_time };
}

function describeHours(row: Hours) {
  return `${weekdays[row.weekday]} · ${row.start_time.slice(0, 5)}–${row.end_time.slice(0, 5)}`;
}

export function LocationBusinessHoursSettings({ locationId }: { locationId: string }) {
  const list = useServerFn(listLocationBusinessHours);
  const save = useServerFn(upsertLocationBusinessHours);
  const remove = useServerFn(deleteLocationBusinessHours);

  return (
    <ScheduleRecords
      title="Location business hours"
      description="Hours use the company time zone. Set a weekday to open or closed here. Removing its override restores the company hours for that weekday."
      scope={locationId}
      list={async () =>
        (await list({ data: { locationId } })).map((row) => ({ ...row, id: String(row.weekday) }))
      }
      save={(draft: LocationHoursDraft) => save({ data: { ...draft, locationId } })}
      remove={(weekday) => remove({ data: { locationId, weekday: Number(weekday) } })}
      describe={(row) =>
        row.is_closed
          ? `${weekdays[row.weekday]} · Closed`
          : describeHours({
              ...row,
              start_time: row.start_time ?? "",
              end_time: row.end_time ?? "",
            })
      }
      fields={(row) => <LocationHoursFields row={row} />}
      parse={(form) => {
        const weekday = Number(value(form, "weekday"));
        return form.has("closed")
          ? { weekday, is_closed: true, start_time: null, end_time: null }
          : { ...parseHours(form), is_closed: false };
      }}
    />
  );
}

type LocationHoursDraft = {
  weekday: number;
  is_closed: boolean;
  start_time: string | null;
  end_time: string | null;
};

function LocationHoursFields({
  row,
}: {
  row?: { weekday: number; is_closed: boolean; start_time: string | null; end_time: string | null };
}) {
  const [closed, setClosed] = useState(row?.is_closed ?? false);
  return (
    <>
      <label>
        <input
          name="closed"
          type="checkbox"
          checked={closed}
          onChange={(event) => setClosed(event.target.checked)}
        />{" "}
        Closed all day
      </label>
      {hoursFields(
        row
          ? { ...row, start_time: row.start_time ?? "", end_time: row.end_time ?? "" }
          : undefined,
        { closed, fixedWeekday: !!row },
      )}
    </>
  );
}

export function BusinessAvailabilitySettings() {
  const hours = useServerFn(listBusinessHours);
  const saveHours = useServerFn(upsertBusinessHours);
  const removeHours = useServerFn(deleteBusinessHours);
  const holidays = useServerFn(listCompanyHolidays);
  const addHoliday = useServerFn(createCompanyHoliday);
  const removeHoliday = useServerFn(deleteCompanyHoliday);
  return (
    <section className="my-8 space-y-4" aria-label="Booking availability">
      <h2 className="font-display text-lg font-bold">Booking availability</h2>
      <ScheduleRecords
        title="Business hours"
        description="Opening windows in the company time zone."
        list={() => hours()}
        save={(draft, id) => saveHours({ data: { ...draft, id } })}
        remove={(id) => removeHours({ data: { id } })}
        describe={describeHours}
        fields={hoursFields}
        parse={parseHours}
      />
      <ScheduleRecords
        title="Company holidays"
        description="Dates when the business is closed in the company time zone."
        list={() => holidays()}
        editable={false}
        save={(data) => addHoliday({ data })}
        remove={(id) => removeHoliday({ data: { id } })}
        describe={(row) => `${row.holiday_date} · ${row.label || "Closure"}`}
        fields={() => (
          <>
            <label>
              Closure date
              <input name="date" className={input} type="date" required />
            </label>
            <label>
              Label
              <input name="label" className={input} maxLength={120} />
            </label>
          </>
        )}
        parse={(form) => ({
          holiday_date: value(form, "date"),
          label: value(form, "label") || undefined,
        })}
      />
    </section>
  );
}

function timeOffInput(iso: string | undefined, timezone: string) {
  return iso
    ? `${companyLocalDateString(timezone, new Date(iso))}T${formatBookingTime(iso, timezone)}`
    : "";
}

function parseTimeOff(form: FormData, timezone: string) {
  const starts_at = companyWallTimeInstant(value(form, "start"), timezone);
  const ends_at = companyWallTimeInstant(value(form, "end"), timezone);
  if (ends_at <= starts_at) throw new Error("Time off must end after it starts.");
  return { starts_at, ends_at, reason: value(form, "reason") || null };
}

export function StaffAvailabilitySettings({ staffId }: { staffId: string }) {
  const getTimezone = useServerFn(getMyCompanyTimezone);
  const zone = useQuery({ queryKey: ["my-company-timezone"], queryFn: () => getTimezone() });
  const timezone = zone.data?.timezone ?? "UTC";
  const [locationId, setLocationId] = useState("");
  const list = useServerFn(listLocations);
  const locations = useQuery({
    queryKey: LOCATIONS_QUERY_KEY,
    queryFn: () => list({ data: {} }),
  });
  const hours = useServerFn(listStaffAvailabilityForOwner);
  const saveHours = useServerFn(upsertStaffAvailabilityForOwner);
  const removeHours = useServerFn(deleteStaffAvailabilityForOwner);
  const timeOff = useServerFn(listStaffTimeOff);
  const saveTimeOff = useServerFn(upsertStaffTimeOff);
  const removeTimeOff = useServerFn(deleteStaffTimeOff);
  return (
    <>
      <label className="block">
        Weekly availability scope
        <select
          className={input}
          value={locationId}
          onChange={(event) => setLocationId(event.target.value)}
        >
          <option value="">Company-wide defaults</option>
          {locations.data?.map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </select>
      </label>
      {locations.isError && (
        <p role="alert">
          Locations could not be loaded.{" "}
          <button type="button" onClick={() => void locations.refetch()}>
            Try again
          </button>
        </p>
      )}
      <ScheduleRecords
        key={locationId}
        title="Weekly availability"
        description={
          locationId
            ? "Location-specific windows replace company-wide availability on the same weekday. Removing the final window for a weekday restores the default."
            : "Default recurring windows apply where there is no location-specific window on the same weekday."
        }
        scope={`${staffId}:${locationId}`}
        list={async () =>
          (await hours({ data: { staffId } })).filter(
            (row) => (row.location_id ?? "") === locationId,
          )
        }
        save={(draft, id) =>
          saveHours({ data: { ...draft, id, staffId, locationId: locationId || null } })
        }
        remove={(id) => removeHours({ data: { id, staffId } })}
        describe={describeHours}
        fields={hoursFields}
        parse={parseHours}
      />
      {zone.isPending ? (
        <p role="status">Loading the company time zone…</p>
      ) : zone.isError ? (
        <p role="alert">
          The company time zone could not be loaded.{" "}
          <button
            type="button"
            className="workspace-panel__link"
            onClick={() => void zone.refetch()}
          >
            Try again
          </button>
        </p>
      ) : (
        <ScheduleRecords<
          Awaited<ReturnType<typeof timeOff>>[number],
          { starts_at: string; ends_at: string; reason: string | null }
        >
          title="Time off"
          description={`Start and end times use the company time zone (${timezone}).`}
          scope={staffId}
          list={() => timeOff({ data: { staffId } })}
          save={(draft, id) => saveTimeOff({ data: { ...draft, id, staffId } })}
          remove={(id) => removeTimeOff({ data: { id, staffId } })}
          describe={(row) =>
            `${timeOffInput(row.starts_at, timezone).replace("T", " ")} – ${timeOffInput(row.ends_at, timezone).replace("T", " ")}${row.reason ? ` · ${row.reason}` : ""}`
          }
          fields={(row) => (
            <>
              <label>
                Starts
                <input
                  name="start"
                  type="datetime-local"
                  className={input}
                  defaultValue={timeOffInput(row?.starts_at, timezone)}
                  required
                />
              </label>
              <label>
                Ends
                <input
                  name="end"
                  type="datetime-local"
                  className={input}
                  defaultValue={timeOffInput(row?.ends_at, timezone)}
                  required
                />
              </label>
              <label>
                Reason
                <input
                  name="reason"
                  className={input}
                  maxLength={500}
                  defaultValue={row?.reason ?? ""}
                />
              </label>
            </>
          )}
          parse={(form) => parseTimeOff(form, timezone)}
        />
      )}
    </>
  );
}

export function MyTimeOffSettings({ staffId }: { staffId: string }) {
  const getTimezone = useServerFn(getMyCompanyTimezone);
  const list = useServerFn(listMyTimeOff);
  const save = useServerFn(upsertMyTimeOff);
  const remove = useServerFn(deleteMyTimeOff);
  const zone = useQuery({ queryKey: ["my-company-timezone"], queryFn: () => getTimezone() });
  if (zone.isPending) return <p role="status">Loading your company time zone…</p>;
  if (zone.isError)
    return (
      <p role="alert">
        Your company time zone could not be loaded.{" "}
        <button type="button" className="workspace-panel__link" onClick={() => void zone.refetch()}>
          Try again
        </button>
      </p>
    );
  const timezone = zone.data.timezone ?? "UTC";
  const localInput = (iso?: string) => timeOffInput(iso, timezone);
  return (
    <ScheduleRecords<
      Awaited<ReturnType<typeof list>>[number],
      { starts_at: string; ends_at: string; reason: string | null }
    >
      title="My time off"
      description={`Enter dates and times in the company time zone (${timezone}).`}
      scope={staffId}
      list={() => list()}
      save={(draft, id) => save({ data: { ...draft, id } })}
      remove={(id) => remove({ data: { id } })}
      describe={(row) =>
        `${localInput(row.starts_at).replace("T", " ")} – ${localInput(row.ends_at).replace("T", " ")}${row.reason ? ` · ${row.reason}` : ""}`
      }
      fields={(row) => (
        <>
          <label>
            Starts
            <input
              name="start"
              type="datetime-local"
              className={input}
              defaultValue={localInput(row?.starts_at)}
              required
            />
          </label>
          <label>
            Ends
            <input
              name="end"
              type="datetime-local"
              className={input}
              defaultValue={localInput(row?.ends_at)}
              required
            />
          </label>
          <label>
            Reason
            <input
              name="reason"
              className={input}
              maxLength={500}
              defaultValue={row?.reason ?? ""}
            />
          </label>
        </>
      )}
      parse={(form) => parseTimeOff(form, timezone)}
    />
  );
}
