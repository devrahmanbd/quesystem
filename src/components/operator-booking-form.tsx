import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { getAvailableSlots } from "@/lib/booking.functions";
import {
  createOperatorBooking,
  getScopedRoundRobinSlots,
  getOperatorBookingOptions,
  getManagerBookingOptions,
} from "@/lib/operator-booking.functions";
import { companyLocalDateString } from "@/lib/decision-deck";
import { formatBookingTime } from "@/lib/workspace-calendar";
import { findUnansweredRequiredQuestion, isBookingQuestionVisible } from "@/lib/booking-questions";
import { refreshBookingWorkspaces } from "@/lib/booking-queue";

const field = "min-w-0 rounded-md border border-border bg-background px-3 py-2";
const label = "grid min-w-0 gap-1 text-sm";
type Options = Awaited<
  ReturnType<typeof getOperatorBookingOptions | typeof getManagerBookingOptions>
>;
type Answer = string | boolean | number;

export function NewBookingPage({ managedCompanyId }: { managedCompanyId?: string }) {
  const read = useServerFn(getOperatorBookingOptions);
  const readManaged = useServerFn(getManagerBookingOptions);
  const options = useQuery<Options>({
    queryKey: ["operator-booking-options", managedCompanyId],
    queryFn: () =>
      managedCompanyId ? readManaged({ data: { companyId: managedCompanyId } }) : read(),
  });
  return (
    <section className="mx-auto max-w-3xl space-y-5">
      {!managedCompanyId && (
        <h1 className="border-b border-border pb-3 text-2xl font-light">New booking</h1>
      )}
      {options.isPending && <p role="status">Loading booking setup…</p>}
      {options.isError && (
        <div role="alert" className="space-y-2">
          <p>Booking setup could not be loaded. Check your workspace access and try again.</p>
          <button
            type="button"
            className="workspace-panel__link"
            onClick={() => void options.refetch()}
          >
            Retry setup
          </button>
        </div>
      )}
      {options.data && <BookingForm options={options.data} />}
    </section>
  );
}

function BookingForm({ options }: { options: Options }) {
  const [serviceId, setServiceId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [date, setDate] = useState(() => companyLocalDateString(options.timezone, new Date()));
  const [partySize, setPartySize] = useState(1);
  const [time, setTime] = useState("");
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [selectedLocationId, setLocationId] = useState("");
  const [blocklistMatch, setBlocklistMatch] = useState<{
    scope: string;
    entryType: string;
    entryValue: string;
  } | null>(null);
  const [blocklistOverride, setBlocklistOverride] = useState(false);
  const [blocklistOverrideReason, setBlocklistOverrideReason] = useState("");
  const [notice, setNotice] = useState("");
  const [record, setRecord] = useState<{ id: string; scheduled_at: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const operation = useRef<{ fingerprint: string; id: string } | null>(null);
  const busy = useRef(false);
  const readSlots = useServerFn(getAvailableSlots);
  const readScopedSlots = useServerFn(getScopedRoundRobinSlots);
  const submit = useServerFn(createOperatorBooking);
  const cache = useQueryClient();
  const service = options.services.find((item) => item.id === serviceId);
  const professionals = options.professionals.filter(
    (person) => !service?.assignedStaffIds.length || service.assignedStaffIds.includes(person.id),
  );
  const collective = service?.assignmentMode === "collective";
  const any = staffId === "any" && service?.assignmentMode === "round_robin";
  const scopeLocation = options.restrictedLocationId;
  const activeLocations = new Set(options.locations.map((location) => location.id));
  const serviceLocation =
    service?.locationId && activeLocations.has(service.locationId) ? service.locationId : null;
  const requestedStaffId = collective ? service.assignedStaffIds[0] : any ? null : staffId;
  const candidates =
    any || collective
      ? professionals
      : professionals.filter((professional) => professional.id === requestedStaffId);
  const locationChoices = options.locations.filter((location) => {
    if (serviceLocation && location.id !== serviceLocation) return false;
    const atLocation = (professional: (typeof professionals)[number]) =>
      !professional.location_id ||
      !activeLocations.has(professional.location_id) ||
      professional.location_id === location.id;
    return collective
      ? candidates.length > 0 && candidates.every(atLocation)
      : candidates.some(atLocation);
  });
  const locationId =
    scopeLocation ||
    (locationChoices.length === 1
      ? locationChoices[0].id
      : locationChoices.find((location) => location.id === selectedLocationId)?.id);
  const needsLocation = locationChoices.length > 1;
  const hasSelection =
    options.available &&
    Boolean(service && date && (collective || staffId)) &&
    (!needsLocation || !!locationId) &&
    (!options.locations.length || !!locationId);
  const limitedAny = any && (options.returnTo === "/staff/bookings" || !!scopeLocation);
  const slots = useQuery({
    // Location scope (20261215120000): the offered set must be the
    // chosen location's, matching what admission will accept.
    queryKey: [
      "operator-booking-slots",
      options.companyId,
      serviceId,
      staffId,
      date,
      partySize,
      locationId,
      service?.assignedStaffIds,
    ],
    queryFn: () => {
      const query = {
        companyId: options.companyId,
        serviceId,
        date,
        partySize,
        locationId: locationId || undefined,
      };
      return limitedAny
        ? readScopedSlots({
            data: { ...query, managerWorkspace: options.returnTo === "/manager/bookings" },
          })
        : readSlots({ data: { ...query, staffId: requestedStaffId } });
    },
    enabled: hasSelection,
    retry: false,
  });
  const usableTime = (slots.data?.slots ?? []).includes(time);

  if (record) {
    return (
      <div className="space-y-3" role="status">
        <p>Booking created. Reference #{record.id.slice(0, 6)}.</p>
        <Link className="workspace-panel__link" to={options.returnTo}>
          Back to bookings
        </Link>
      </div>
    );
  }

  if (!options.available || !options.services.length || !options.professionals.length) {
    return (
      <div className="space-y-3">
        <p>
          {!options.available
            ? "This workspace must be published and active to admit bookings."
            : "Booking creation needs an available service with individual professional selection."}
        </p>
        <Link className="workspace-panel__link" to={options.returnTo}>
          Back to bookings
        </Link>
      </div>
    );
  }

  return (
    <form
      className="space-y-4 rounded-lg border border-border bg-card p-4 sm:p-6"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy.current || !service || !time) return;
        const missing = findUnansweredRequiredQuestion(service.questions, answers);
        if (missing) {
          setNotice(`Please answer ${missing.label}.`);
          return;
        }
        if (blocklistOverride && !blocklistOverrideReason.trim()) {
          setNotice("Give a reason for overriding the blocklist.");
          return;
        }
        const values = new FormData(event.currentTarget);
        const command = {
          companyId: options.companyId,
          serviceId,
          staffId: requestedStaffId,
          expectedStaffIds: collective ? service.assignedStaffIds : undefined,
          partySize,
          scheduledAt: time,
          answers: Object.fromEntries(
            service.questions
              .filter(
                (question) =>
                  isBookingQuestionVisible(question, answers) &&
                  Object.hasOwn(answers, question.id),
              )
              .map((question) => [question.id, answers[question.id]]),
          ),
          locationId: locationId || null,
          blocklistOverride,
          blocklistOverrideReason: blocklistOverride ? blocklistOverrideReason.trim() : "",
          customerName: String(values.get("name") ?? ""),
          customerEmail: String(values.get("email") ?? ""),
          customerPhone: String(values.get("phone") ?? ""),
          notes: String(values.get("notes") ?? ""),
        };
        const fingerprint = JSON.stringify(command);
        if (!usableTime && operation.current?.fingerprint !== fingerprint) {
          setNotice("Choose a time the current schedule offers.");
          return;
        }
        const request =
          operation.current?.fingerprint === fingerprint
            ? operation.current
            : { fingerprint, id: crypto.randomUUID() };
        operation.current = request;
        busy.current = true;
        setSaving(true);
        setUncertain(false);
        setNotice("");
        try {
          const result = await submit({ data: { ...command, operationId: request.id } });
          if (result.status === "booked") {
            setRecord(result.booking);
            void refreshBookingWorkspaces(cache);
          } else if (result.status === "blocklisted") {
            setBlocklistMatch(result.match);
            setBlocklistOverride(false);
            setNotice(
              result.match
                ? `This customer is blocklisted (${result.match.entryType}: ${result.match.entryValue}). Tick the override and give a reason to book anyway.`
                : "This customer is blocklisted. Tick the override and give a reason to book anyway.",
            );
          } else if (result.status === "location_required") {
            setNotice("Choose a location for this booking.");
          } else if (result.status === "slot_conflict") {
            setTime("");
            void slots.refetch();
            setNotice("That time is no longer available. Choose another offered time.");
          } else {
            setUncertain(result.status === "unavailable");
            setNotice(
              {
                request_conflict:
                  "This request changed or expired. Refresh the page to start a new booking.",
                forbidden: "You no longer have permission to create this booking.",
                questions:
                  "The service questions changed or an answer is missing. Reload the form and try again.",
                invalid:
                  "The booking could not be admitted. Review the service, appointment time, and customer details.",
                unavailable:
                  "The booking result could not be verified. Retry to check the same request.",
              }[result.status],
            );
          }
        } catch {
          setUncertain(true);
          setNotice("The booking result could not be verified. Retry to check the same request.");
        } finally {
          busy.current = false;
          setSaving(false);
        }
      }}
    >
      <fieldset className="grid min-w-0 gap-4 sm:grid-cols-2" disabled={saving}>
        <label className={label}>
          Service
          <select
            className={field}
            required
            aria-label="Service"
            value={serviceId}
            onChange={(event) => {
              setServiceId(event.currentTarget.value);
              setStaffId("");
              setTime("");
              setPartySize(1);
              setAnswers({});
              setLocationId("");
            }}
          >
            <option value="">Choose a service</option>
            {options.services.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        {collective ? (
          <section aria-label="Required team">
            <p className={label}>Required team</p>
            <ul>
              {professionals.map((person) => (
                <li key={person.id}>{person.display_name}</li>
              ))}
            </ul>
          </section>
        ) : (
          <label className={label}>
            Professional
            <select
              className={field}
              required
              aria-label="Professional"
              value={staffId}
              disabled={!service}
              onChange={(event) => {
                setStaffId(event.currentTarget.value);
                setTime("");
              }}
            >
              <option value="">Choose a professional</option>
              {service?.assignmentMode === "round_robin" && (
                <option value="any">Any available</option>
              )}
              {professionals.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.display_name}
                </option>
              ))}
            </select>
          </label>
        )}
        {!scopeLocation &&
          !!options.locations.length &&
          !locationChoices.length &&
          !!service &&
          (collective || !!staffId) && (
            <p role="status">No active location matches this professional assignment.</p>
          )}
        {needsLocation && (
          <label className={label}>
            Location
            <select
              className={field}
              aria-label="Location"
              value={selectedLocationId}
              onChange={(event) => {
                setLocationId(event.currentTarget.value);
                setTime("");
              }}
            >
              <option value="">Choose a location</option>
              {locationChoices.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className={label}>
          Date
          <input
            className={field}
            type="date"
            value={date}
            min={companyLocalDateString(options.timezone, new Date())}
            required
            onChange={(event) => {
              setDate(event.currentTarget.value);
              setTime("");
            }}
          />
        </label>
        <label className={label}>
          Time ({options.timezone})
          <select
            className={field}
            required
            value={usableTime || (uncertain && time) ? time : ""}
            disabled={!hasSelection || slots.isPending}
            onChange={(event) => setTime(event.currentTarget.value)}
          >
            <option value="">
              {hasSelection && slots.isPending
                ? "Loading offered times…"
                : "Choose an offered time"}
            </option>
            {uncertain && time && !usableTime && (
              <option value={time}>
                {formatBookingTime(time, options.timezone)} (awaiting verification)
              </option>
            )}
            {slots.data?.slots.map((slot) => (
              <option key={slot} value={slot}>
                {formatBookingTime(slot, options.timezone)}
              </option>
            ))}
          </select>
        </label>
        {hasSelection && slots.isSuccess && !slots.data.slots.length && (
          <p className="text-sm">No times are offered on this day.</p>
        )}
        {hasSelection && slots.isError && (
          <button
            type="button"
            className="workspace-panel__link"
            onClick={() => void slots.refetch()}
          >
            Retry loading times
          </button>
        )}
        {service && service.maxPartySize > 1 && (
          <label className={label}>
            Party size
            <select
              className={field}
              value={partySize}
              onChange={(event) => {
                setPartySize(Number(event.currentTarget.value));
                setTime("");
              }}
            >
              {Array.from({ length: service.maxPartySize }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  {index + 1}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className={label}>
          Customer name
          <input name="name" className={field} maxLength={200} required />
        </label>
        <label className={label}>
          Customer email
          <input name="email" className={field} type="email" maxLength={254} />
        </label>
        <label className={label}>
          Customer phone
          <input name="phone" className={field} type="tel" maxLength={80} />
        </label>
        <label className={label}>
          Notes
          <textarea name="notes" className={field} maxLength={2000} />
        </label>
        {service?.questions
          .filter((question) => isBookingQuestionVisible(question, answers))
          .map((question) => (
            <label key={question.id} className={label}>
              {question.label}
              {question.required && " (required)"}
              {question.type === "select" || question.type === "checkbox" ? (
                <select
                  className={field}
                  required={question.required}
                  value={String(answers[question.id] ?? "")}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    setAnswers((current) => ({
                      ...current,
                      [question.id]:
                        question.type === "checkbox" && value ? value === "true" : value,
                    }));
                  }}
                >
                  <option value="">Choose an answer</option>
                  {question.type === "checkbox" ? (
                    <>
                      <option value="true">Yes</option>
                      <option value="false">No</option>
                    </>
                  ) : (
                    question.options?.map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))
                  )}
                </select>
              ) : question.type === "textarea" ? (
                <textarea
                  className={field}
                  maxLength={2000}
                  required={question.required}
                  value={String(answers[question.id] ?? "")}
                  onChange={(event) =>
                    setAnswers({ ...answers, [question.id]: event.currentTarget.value })
                  }
                />
              ) : (
                <input
                  className={field}
                  type={question.type === "number" ? "number" : "text"}
                  maxLength={2000}
                  required={question.required}
                  value={String(answers[question.id] ?? "")}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    setAnswers({
                      ...answers,
                      [question.id]:
                        question.type === "number" && value !== "" ? Number(value) : value,
                    });
                  }}
                />
              )}
            </label>
          ))}
      </fieldset>
      {blocklistMatch && (
        <fieldset className="grid gap-2 rounded-md border border-border p-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={blocklistOverride}
              onChange={(event) => setBlocklistOverride(event.currentTarget.checked)}
            />
            Override blocklist ({blocklistMatch.entryType}: {blocklistMatch.entryValue})
          </label>
          {blocklistOverride && (
            <label className={label}>
              Override reason (recorded in the audit log)
              <input
                className={field}
                maxLength={500}
                required
                value={blocklistOverrideReason}
                onChange={(event) => setBlocklistOverrideReason(event.currentTarget.value)}
              />
            </label>
          )}
        </fieldset>
      )}
      {!!notice && (
        <p role="alert" className="text-sm">
          {notice}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          className="workspace-button workspace-button--primary"
          disabled={saving || (!usableTime && !(uncertain && time))}
        >
          {saving ? "Creating booking…" : "Create booking"}
        </button>
        <Link className="workspace-panel__link" to={options.returnTo}>
          Back to bookings
        </Link>
      </div>
    </form>
  );
}
