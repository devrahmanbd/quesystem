import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { createIsomorphicFn, useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { getBookingConfig, getAvailableSlots, createPublicBooking } from "@/lib/booking.functions";
import {
  bookingQuestionKey,
  bookingQuestionVisible,
  type StoredBookingQuestion,
} from "@/lib/booking-questions";
import { bookingSuccessCopy } from "@/lib/booking-success-copy";
import { resolveGovernedBookingEmbedFramePolicy } from "@/lib/governed-booking-embeds.functions";
import { track } from "@/lib/analytics";
import { makeT, resolveLocale, BOOKER_LOCALES, type BookerLocale } from "@/lib/i18n-booker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { TenantPublicShell } from "@/components/public/tenant-public-shell";
import { BrandStyle, DEFAULT_TENANT_ACCENT } from "@/components/brand-style";
import {
  addMonths,
  buildMonthGrid,
  dayTitle,
  monthTitle,
  WEEKDAY_HEADERS,
} from "@/lib/workspace-calendar";
import { getPublicTenantNav, type PublicNavItem } from "@/lib/public-tenant.server";
import { WaitlistJoin } from "@/components/waitlist-join";
import { companyDayBoundsForDate } from "@/lib/decision-deck";

type Config = NonNullable<Awaited<ReturnType<typeof getBookingConfig>>>;

// Booking questions live on the services row as Json and are selected by
// getBookingConfig; the shape is StoredBookingQuestion (see
// lib/booking-questions.ts): the Services form writes each question with a
// `key`, and the page reads it through bookingQuestionKey (`key`, falling
// back to legacy `id`).
type BookingQuestion = StoredBookingQuestion;

// The config select returns booking_questions as Json; Omit it and re-add
// the typed shape so the page works with BookingQuestion objects.
type ServiceWithQuestions = Omit<Config["services"][number], "booking_questions"> & {
  booking_questions?: BookingQuestion[];
};

/**
 * The client branch deliberately does nothing. During SSR the server branch
 * writes the per-publication CSP returned by the database resolver.
 */
const applyEmbedFrameAncestors = createIsomorphicFn()
  .client((_frameAncestors: string) => undefined)
  .server(async (frameAncestors: string) => {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("content-security-policy", frameAncestors);
  });

export const Route = createFileRoute("/u/$slug/book")({
  validateSearch: (search: Record<string, unknown>) => ({
    embed: search.embed === "1" ? "1" : undefined,
    publication:
      typeof search.publication === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        search.publication,
      )
        ? search.publication
        : undefined,
  }),
  loaderDeps: ({ search }) => ({
    publication: search.publication,
  }),
  loader: async ({ params, deps }) => {
    const [config, navItems] = await Promise.all([
      getBookingConfig({ data: { slug: params.slug } }),
      getPublicTenantNav({ data: { companySlug: params.slug } }).catch(() => [] as PublicNavItem[]),
    ]);
    if (!config) throw notFound();
    const embedPolicy = await resolveGovernedBookingEmbedFramePolicy({
      data: { bookingSlug: params.slug, publicationId: deps.publication },
    });
    await applyEmbedFrameAncestors(embedPolicy.frameAncestors);
    return { config, embedPolicy, navItems: navItems ?? [] };
  },
  head: ({ params }) => {
    const base = `/u/${params.slug}/book`;
    return {
      meta: [
        { title: `Book — ${params.slug}` },
        { name: "description", content: `Book an appointment with ${params.slug}.` },
        { property: "og:url", content: base },
      ],
      links: [
        { rel: "canonical", href: base },
        // hreflang annotations per available locale + x-default. Crawlers use
        // these to surface the right language variant in localized SERPs.
        ...BOOKER_LOCALES.map((loc) => ({
          rel: "alternate" as const,
          hreflang: loc,
          href: `${base}?lang=${loc}`,
        })),
        { rel: "alternate" as const, hreflang: "x-default", href: base },
      ],
    };
  },

  errorComponent: () => <Centered title="Something went wrong" body="Please try again." />,
  notFoundComponent: () => <Centered title="Not found" body="This profile is unavailable." />,
  component: BookingPage,
});

function Centered({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 text-center">
      <div>
        <h1 className="font-display text-3xl">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{body}</p>
      </div>
    </div>
  );
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * cal.com-style day picker: a Monday-first month grid beside the time
 * slots. Past days are disabled; the selected day is a solid accent
 * circle; adjacent-month days navigate the view instead of selecting.
 * Picking a day clears the chosen slot (slots refetch by date).
 */
function BookDayPicker({
  selectedDate,
  onSelect,
}: {
  selectedDate: string;
  onSelect: (dayKey: string) => void;
}) {
  const [cursor, setCursor] = useState(() => {
    const [y, m] = selectedDate.split("-").map(Number);
    return { year: y, month: m - 1 };
  });
  const today = new Date();
  const todayKey = todayISO();
  const isCurrentMonth = cursor.year === today.getFullYear() && cursor.month === today.getMonth();
  const weeks = buildMonthGrid(cursor.year, cursor.month, today);
  const shift = (delta: number) => setCursor((c) => addMonths(c.year, c.month, delta));

  return (
    <div role="group" aria-label="Choose a day">
      <div className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-2">
        <button
          type="button"
          onClick={() => shift(-1)}
          disabled={isCurrentMonth}
          aria-label="Previous month"
          title="Previous month"
          className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-muted-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
        >
          ‹
        </button>
        <p className="min-w-0 truncate text-center text-sm font-semibold tabular-nums">
          {monthTitle(cursor.year, cursor.month)}
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setCursor({ year: today.getFullYear(), month: today.getMonth() })}
            disabled={isCurrentMonth}
            className="rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => shift(1)}
            aria-label="Next month"
            title="Next month"
            className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-muted-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            ›
          </button>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1" aria-hidden="true">
        {WEEKDAY_HEADERS.map((d) => (
          <span
            key={d}
            className="flex h-9 items-center justify-center text-xs text-muted-foreground"
          >
            {d}
          </span>
        ))}
      </div>
      <div className="grid gap-1">
        {weeks.map((week, wi) => (
          <div key={wi} className="grid grid-cols-7 gap-1">
            {week.map((cell) => {
              const past = cell.key < todayKey;
              const selected = cell.key === selectedDate;
              if (!cell.inMonth) {
                return (
                  <button
                    key={cell.key}
                    type="button"
                    aria-label={`Go to ${monthTitle(cell.date.getFullYear(), cell.date.getMonth())}`}
                    onClick={() =>
                      setCursor({ year: cell.date.getFullYear(), month: cell.date.getMonth() })
                    }
                    className="flex h-9 w-9 items-center justify-center rounded-full text-sm text-muted-foreground/50 transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {cell.date.getDate()}
                  </button>
                );
              }
              return (
                <button
                  key={cell.key}
                  type="button"
                  disabled={past}
                  aria-label={dayTitle(cell.key)}
                  aria-pressed={selected}
                  onClick={() => onSelect(cell.key)}
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-sm tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 ${
                    selected
                      ? "bg-primary font-semibold text-primary-foreground"
                      : cell.isToday
                        ? "font-semibold ring-1 ring-inset ring-primary hover:bg-muted"
                        : "hover:bg-muted"
                  }`}
                >
                  {cell.date.getDate()}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

type Step = "service" | "staff" | "slot" | "details" | "done";

function BookingPage() {
  const { slug } = Route.useParams();
  const { config, embedPolicy, navItems } = Route.useLoaderData() as {
    config: Config;
    embedPolicy: { frameAncestors: string; isActive: boolean };
    navItems: PublicNavItem[];
  };
  // Tenant accent: getBookingConfig selects companies.accent_color, so the
  // booking flow renders in the tenant's own brand colour — the same source
  // and the shared DEFAULT_TENANT_ACCENT fallback, as on the public profile page
  // (u.$slug.index.tsx). The /u/$slug shell also injects this accent via
  // BrandStyle; the booking flow's own BrandStyle below restates it so the
  // embed branch (no shell) carries the tenant accent too.
  const accent = config.company.accent_color || DEFAULT_TENANT_ACCENT;
  const slotsFn = useServerFn(getAvailableSlots);
  const createFn = useServerFn(createPublicBooking);

  // ---------------------------------------------------------------------------
  // URL-driven config: ?embed=1, ?lang=es, prefill (?name, ?email, ?phone,
  // ?service, ?staff, ?notes), and UTM passthrough (?utm_source=…).
  // Step 3: the workspace schedule links here with ?staff, ?date (the
  // company-local day), and ?slot (an ISO start). The date and slot are
  // validated — an invalid date falls back to today, and a slot that the
  // authority no longer offers is cleared once slots load.
  // ---------------------------------------------------------------------------
  const urlParams = useMemo(() => {
    if (typeof window === "undefined") return new URLSearchParams();
    return new URLSearchParams(window.location.search);
  }, []);
  const isEmbed = urlParams.get("embed") === "1";
  const publicationId = urlParams.get("publication");
  const rootRef = useRef<HTMLDivElement>(null);
  const parentOrigin = useMemo(() => {
    if (!isEmbed || !embedPolicy.isActive || typeof document === "undefined") return null;
    try {
      const candidate = new URL(document.referrer).origin;
      return candidate.startsWith("https://") ? candidate : null;
    } catch {
      return null;
    }
  }, [embedPolicy.isActive, isEmbed]);

  const locale: BookerLocale = useMemo(
    () =>
      resolveLocale(
        urlParams.get("lang") ||
          (typeof navigator !== "undefined" ? navigator.language : undefined),
      ),
    [urlParams],
  );
  const t = useMemo(() => makeT(locale), [locale]);

  useEffect(() => {
    if (typeof document !== "undefined") document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    if (!isEmbed || !embedPolicy.isActive || !parentOrigin || typeof window === "undefined") return;
    const post = () => {
      const h = rootRef.current?.scrollHeight ?? document.documentElement.scrollHeight;
      window.parent?.postMessage(
        { type: "que:height", queEmbedPublication: publicationId, height: h },
        parentOrigin,
      );
    };
    post();
    const ro = new ResizeObserver(post);
    if (rootRef.current) ro.observe(rootRef.current);
    return () => ro.disconnect();
  }, [embedPolicy.isActive, isEmbed, parentOrigin, publicationId]);

  const [step, setStepState] = useState<Step>("service");
  const [serviceId, setServiceId] = useState<string>(() => urlParams.get("service") ?? "");
  const [chosenLocationId, setChosenLocationId] = useState("");
  const [staffId, setStaffId] = useState<string>(() => urlParams.get("staff") ?? "");
  const [date, setDate] = useState<string>(() => {
    const param = urlParams.get("date");
    if (
      param &&
      /^\d{4}-\d{2}-\d{2}$/.test(param) &&
      !Number.isNaN(Date.parse(`${param}T12:00:00.000Z`))
    ) {
      return param;
    }
    return todayISO();
  });
  const [slot, setSlot] = useState<string>(() => {
    const param = urlParams.get("slot");
    return param && !Number.isNaN(Date.parse(param)) ? param : "";
  });
  // The slot the workspace schedule carried in (?slot) — pickService must
  // not clear it before the authority has had a chance to validate it
  // (D14). A slot the user picked in-session is still cleared on a
  // service change; the carried one survives until the slot step, where
  // the authority effect below is the single gate.
  const carriedSlotRef = useRef(slot);
  const bookingRequest = useRef<{ fingerprint: string; id: string } | null>(null);
  const [customerName, setName] = useState(() => urlParams.get("name") ?? "");
  const [customerEmail, setEmail] = useState(() => urlParams.get("email") ?? "");
  const [customerPhone, setPhone] = useState(() => urlParams.get("phone") ?? "");
  const [notes, setNotes] = useState(() => urlParams.get("notes") ?? "");
  const [partySize, setPartySize] = useState(1);
  const [repeatCount, setRepeatCount] = useState(0);
  const [repeatIntervalDays, setRepeatIntervalDays] = useState(7);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    id: string;
    scheduled_at: string;
    status?: string;
    confirm_deadline?: string | null;
  } | null>(null);
  const [timezone, setTimezone] = useState<string>(() =>
    typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC",
  );
  const [answers, setAnswers] = useState<Record<string, unknown>>({});

  // Capture UTM + referrer once on mount so we ship them to the booking row
  // via question_answers.__utm. No schema change required.
  const utmRef = useRef<Record<string, string> | null>(null);
  useEffect(() => {
    if (utmRef.current || typeof window === "undefined") return;
    const u: Record<string, string> = {};
    ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref"].forEach((k) => {
      const v = urlParams.get(k);
      if (v) u[k] = v.slice(0, 120);
    });
    if (document.referrer) u.referrer = document.referrer.slice(0, 200);
    if (locale) u.locale = locale;
    utmRef.current = Object.keys(u).length ? u : null;
  }, [urlParams, locale]);

  const fmtTime = (iso: string) =>
    new Date(iso).toLocaleTimeString(locale, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: timezone,
    });
  const fmtDateTime = (iso: string) =>
    new Date(iso).toLocaleString(locale, {
      timeZone: timezone,
      dateStyle: "medium",
      timeStyle: "short",
    });

  // The success copy follows the booking's persisted status (returned
  // by createPublicBooking): `pending` renders the awaiting-confirmation
  // copy, never a fixed "Confirmed".
  const successCopy = confirmation
    ? bookingSuccessCopy(
        confirmation.status,
        confirmation.confirm_deadline ? fmtDateTime(confirmation.confirm_deadline) : null,
      )
    : null;

  const startedRef = useRef(false);
  function setStep(next: Step) {
    setStepState(next);
    if (next !== "done" && !isEmbed) {
      track("checkout_step", {
        step: next,
        tenant_id: config.company.id,
        tenant_slug: slug,
        service_id: serviceId || undefined,
        staff_id: staffId || undefined,
        slot: slot || undefined,
      });
    }
  }

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (isEmbed) return;
    track("checkout_started", {
      tenant_id: config.company.id,
      tenant_slug: slug,
    });
  }, [config.company.id, slug, isEmbed]);

  const service = useMemo<ServiceWithQuestions | undefined>(() => {
    const found = config.services.find((s) => s.id === serviceId);
    if (!found) return undefined;
    // booking_questions arrives as Json; narrow it to typed questions only
    // when it is actually an array (the render block checks Array.isArray
    // too). A non-array payload yields no questions rather than a crash.
    const { booking_questions, ...rest } = found;
    return {
      ...rest,
      booking_questions: Array.isArray(booking_questions)
        ? (booking_questions as unknown as BookingQuestion[]).filter(
            (q) => typeof q?.label === "string" && q.label.trim().length > 0,
          )
        : undefined,
    };
  }, [config.services, serviceId]);
  const activeLocationIds = new Set(config.locations.map((location) => location.id));
  const serviceLocationId =
    service?.location_id && activeLocationIds.has(service.location_id) ? service.location_id : null;
  const staffWithAvail = config.staff.filter((staff) => {
    const home =
      staff.location_id && activeLocationIds.has(staff.location_id) ? staff.location_id : null;
    return (
      (!serviceLocationId || !home || home === serviceLocationId) &&
      (!service?.assigned_staff_ids?.length || service.assigned_staff_ids.includes(staff.id))
    );
  });
  const roundRobin = service?.assignment_mode === "round_robin";
  const requiredTeam =
    service?.assignment_mode === "collective" ? (service.assigned_staff_ids ?? []) : [];
  const collective = requiredTeam.length > 0;
  const teamStaff = staffWithAvail.filter((professional) => requiredTeam.includes(professional.id));
  const any = roundRobin && staffId === "any";
  const selectedStaff = staffWithAvail.find((staff) => staff.id === staffId);
  const validSelection = any
    ? staffWithAvail.length > 0
    : collective
      ? teamStaff.length === new Set(requiredTeam).size && !!selectedStaff
      : !!selectedStaff;
  const staffLocationId =
    selectedStaff?.location_id && activeLocationIds.has(selectedStaff.location_id)
      ? selectedStaff.location_id
      : null;
  const eligibleAtLocation = (professional: Config["staff"][number], id: string) =>
    !professional.location_id ||
    !activeLocationIds.has(professional.location_id) ||
    professional.location_id === id;
  const choices = config.locations.filter(
    (location) =>
      (!serviceLocationId || location.id === serviceLocationId) &&
      (any
        ? staffWithAvail.some((professional) => eligibleAtLocation(professional, location.id))
        : collective
          ? teamStaff.every((professional) => eligibleAtLocation(professional, location.id))
          : !staffLocationId || location.id === staffLocationId),
  );
  const locationRequired = choices.length > 1 && validSelection;
  const locationConflict =
    collective &&
    choices.length === 0 &&
    teamStaff.some(
      (professional) => professional.location_id && activeLocationIds.has(professional.location_id),
    );
  const locationId =
    choices.length === 1
      ? choices[0].id
      : choices.find((location) => location.id === chosenLocationId)?.id;
  const staffName = any
    ? "Any available"
    : collective
      ? teamStaff.map((professional) => professional.display_name).join(", ")
      : (selectedStaff?.display_name ?? null);
  const requestedStaffId = any ? null : staffId;

  const slotsQuery = useQuery({
    queryKey: ["slots", config.company.id, staffId, serviceId, date, partySize, locationId],
    queryFn: () =>
      slotsFn({
        data: {
          companyId: config.company.id,
          staffId: requestedStaffId,
          serviceId,
          date,
          partySize,
          locationId,
        },
      }),
    enabled:
      step === "slot" &&
      !!serviceId &&
      validSelection &&
      !locationConflict &&
      !!date &&
      (!locationRequired || !!locationId) &&
      !service?.is_event,
  });
  const availableSlots = useMemo(() => slotsQuery.data?.slots ?? [], [slotsQuery.data?.slots]);
  const scheduleVersion = slotsQuery.data?.scheduleVersion ?? null;
  const priorScheduleVersionRef = useRef<number | null>(null);

  useEffect(() => {
    if (scheduleVersion === null) return;
    const previousVersion = priorScheduleVersionRef.current;
    if (previousVersion !== null && previousVersion !== scheduleVersion && slot) {
      setSlot("");
      toast.message("Availability changed. Please choose a time again.");
    }
    priorScheduleVersionRef.current = scheduleVersion;
  }, [scheduleVersion, slot]);

  // A carried ?slot is only honoured while the authority still offers it:
  // once slots load for the chosen service, staff, and day, a stale slot
  // is cleared instead of being shown as bookable. Instants compare by
  // value, not by string: the schedule links a slot as
  // "...T09:00:00.000Z" while the authority returns the same instant as
  // "...T09:00:00+00:00", so a string includes() cleared every carried
  // slot (D14). When the carried slot matches an offered one, adopt the
  // authority's own string so the selected highlight holds.
  useEffect(() => {
    if (!slot || availableSlots.length === 0) return;
    const slotMs = Date.parse(slot);
    if (!Number.isFinite(slotMs)) {
      setSlot("");
      return;
    }
    const offered = availableSlots.find((candidate) => Date.parse(candidate) === slotMs);
    if (!offered) {
      setSlot("");
    } else if (offered !== slot) {
      setSlot(offered);
    }
  }, [availableSlots, slot]);

  function pickService(s: Config["services"][number]) {
    if (s.id !== serviceId) {
      setAnswers({});
      setChosenLocationId("");
      setStaffId("");
    }
    setServiceId(s.id);
    setPartySize(1);
    // For events, lock the slot to the event time and jump straight to staff → details.
    if (s.is_event && s.event_start_at) {
      setSlot(s.event_start_at);
      setDate(s.event_start_at.slice(0, 10));
    } else if (slot !== carriedSlotRef.current) {
      // A session-picked slot belongs to the previous service; the
      // URL-carried slot survives — the authority effect validates it
      // once slots load for this service (D14).
      setSlot("");
    }
    setStep("staff");
  }

  async function submit() {
    const effectiveSlot = service?.is_event ? service.event_start_at : slot;
    if (
      !serviceId ||
      !validSelection ||
      locationConflict ||
      !effectiveSlot ||
      !customerName ||
      (locationRequired && !locationId)
    )
      return;
    setSubmitting(true);
    try {
      const command = {
        companyId: config.company.id,
        slug,
        serviceId,
        staffId: requestedStaffId,
        expectedStaffIds: collective ? requiredTeam : undefined,
        locationId,
        scheduledAt: effectiveSlot,
        customerName,
        customerEmail: customerEmail || undefined,
        customerPhone: customerPhone || undefined,
        notes: notes || undefined,
        partySize,
        repeatCount: !service?.is_event && repeatCount > 0 ? repeatCount : undefined,
        repeatIntervalDays: !service?.is_event && repeatCount > 0 ? repeatIntervalDays : undefined,
        questionAnswers: (() => {
          const merged: Record<string, unknown> = { ...answers };
          if (utmRef.current) merged.__utm = utmRef.current;
          return Object.keys(merged).length ? merged : undefined;
        })(),
      };
      const fingerprint = JSON.stringify(command);
      if (bookingRequest.current?.fingerprint !== fingerprint) {
        bookingRequest.current = { fingerprint, id: crypto.randomUUID() };
      }
      const res = await createFn({
        data: { ...command, idempotencyKey: bookingRequest.current.id },
      });

      setConfirmation(res);
      setStepState("done");
      if (!isEmbed) {
        track("checkout_completed", {
          tenant_id: config.company.id,
          tenant_slug: slug,
          booking_id: res.id,
          service_id: serviceId,
          staff_id: requestedStaffId ?? undefined,
          scheduled_at: res.scheduled_at,
          amount_cents: service?.price_cents,
        });
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not create booking.";
      if (/location_required|choose a location/i.test(message)) {
        setChosenLocationId("");
        setSlot("");
        setStepState("slot");
        toast.error("Choose a location to continue.");
      } else if (
        !service?.is_event &&
        /available|slot|capacity|full|required team changed/i.test(message)
      ) {
        setSlot("");
        setStepState("slot");
        void slotsQuery.refetch();
        toast.error("That time is no longer available. Choose another time.");
      } else {
        toast.error(message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const stepOrder: Exclude<Step, "done">[] = ["service", "staff", "slot", "details"];
  const stepIndex = step === "done" ? stepOrder.length : stepOrder.indexOf(step);

  const summaryWhen = service?.is_event ? service.event_start_at : slot;
  const bookingContent = (
    <main
      className={
        isEmbed ? "container-editorial max-w-3xl py-6" : "container-editorial max-w-3xl py-12"
      }
      // Inline --primary/--ring on the booking flow itself: the nearest
      // ancestor that sets the variable wins for its subtree, so this holds
      // regardless of <style>-tag order with the shell's tenant-accent rule.
      style={{ "--primary": accent, "--ring": accent } as CSSProperties}
    >
      {/*
        The booking flow uses the tenant accent: the shell's BrandStyle
        sets --primary from the tenant accent on its own div, and this
        BrandStyle restates the same accent inside the booking content so
        the flow keeps the tenant brand in every branch.
      */}
      <BrandStyle accent={accent} />
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
        {t("book.reservation")}
      </p>
      <h1 className="mt-3 font-display text-4xl">{t("book.title")}</h1>

      <ol className="mt-8 flex items-center text-xs" aria-label="Booking progress">
        {stepOrder.map((s, i) => {
          const done = i < stepIndex;
          const current = step === s;
          return (
            <li
              key={s}
              className={i < 3 ? "flex flex-1 items-center" : "flex items-center"}
              aria-current={current ? "step" : undefined}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                  current
                    ? "border-primary bg-primary text-primary-foreground"
                    : done
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground"
                }`}
              >
                {done ? "✓" : i + 1}
              </span>
              <span
                className={`ml-2 hidden whitespace-nowrap sm:inline ${
                  current ? "font-semibold text-foreground" : "text-muted-foreground"
                }`}
              >
                {t(`book.step.${s}`)}
              </span>
              {i < 3 && (
                <span
                  className={`mx-2 h-px flex-1 ${done ? "bg-primary" : "bg-border"}`}
                  aria-hidden="true"
                />
              )}
            </li>
          );
        })}
      </ol>

      <div className="mt-8 rounded-2xl border border-border bg-card p-6 md:p-8">
        {step === "service" && (
          <section>
            <h2 className="font-display text-2xl">Pick a service</h2>
            {config.services.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">No services available.</p>
            ) : (
              <ul className="mt-6 grid gap-4">
                {config.services.map((s) => (
                  <li key={s.id}>
                    <button
                      onClick={() => pickService(s)}
                      className={`flex w-full items-start justify-between gap-4 rounded-xl border p-5 text-left transition hover:border-foreground active:scale-[0.99] ${serviceId === s.id ? "border-foreground" : "border-border"}`}
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-xl">{s.name}</h3>
                          {s.is_event && (
                            <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest">
                              Event
                            </span>
                          )}
                          {s.allow_group && (
                            <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest">
                              Group
                            </span>
                          )}
                        </div>
                        {s.description && (
                          <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>
                        )}
                        {s.is_event && s.event_start_at ? (
                          <p className="mt-2 text-xs uppercase tracking-widest text-muted-foreground">
                            {fmtDateTime(s.event_start_at)}
                          </p>
                        ) : (
                          <p className="mt-2 text-xs uppercase tracking-widest text-muted-foreground">
                            {s.duration_minutes} min
                          </p>
                        )}
                      </div>
                      <span className="font-display text-2xl tabular-nums">
                        ${(s.price_cents / 100).toFixed(0)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {step === "staff" && (
          <section>
            <h2 className="font-display text-2xl">Choose your provider</h2>
            {collective ? (
              <section className="mt-4" aria-label="Required team">
                <h3>Required team</h3>
                <ul>
                  {teamStaff.map((professional) => (
                    <li key={professional.id}>{professional.display_name}</li>
                  ))}
                </ul>
                {teamStaff.length === new Set(requiredTeam).size && (
                  <Button
                    type="button"
                    onClick={() => {
                      setStaffId(requiredTeam[0]);
                      setChosenLocationId("");
                      setSlot("");
                      setStep(
                        service?.is_event && config.locations.length <= 1 ? "details" : "slot",
                      );
                    }}
                  >
                    Continue with team
                  </Button>
                )}
              </section>
            ) : staffWithAvail.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">
                No providers are accepting bookings yet.
              </p>
            ) : (
              <ul className="mt-6 grid gap-4 sm:grid-cols-2">
                {roundRobin && (
                  <li>
                    <button
                      type="button"
                      className="w-full rounded-xl border p-5 text-left"
                      onClick={() => {
                        setStaffId("any");
                        setChosenLocationId("");
                        setSlot("");
                        setStep(
                          service?.is_event && config.locations.length <= 1 ? "details" : "slot",
                        );
                      }}
                    >
                      <h3 className="font-display text-xl">Any available</h3>
                    </button>
                  </li>
                )}
                {!roundRobin &&
                  staffWithAvail.map((m) => (
                    <li key={m.id}>
                      <button
                        onClick={() => {
                          if (staffId !== m.id) {
                            setChosenLocationId("");
                            if (slot !== carriedSlotRef.current) setSlot("");
                          }
                          setStaffId(m.id);
                          const requiresChoice =
                            !serviceLocationId &&
                            !(m.location_id && activeLocationIds.has(m.location_id)) &&
                            config.locations.length > 1;
                          setStep(service?.is_event && !requiresChoice ? "details" : "slot");
                        }}
                        className={`w-full rounded-xl border p-5 text-left transition hover:border-foreground active:scale-[0.99] ${staffId === m.id ? "border-foreground" : "border-border"}`}
                      >
                        <h3 className="font-display text-xl">{m.display_name}</h3>
                        {m.title && (
                          <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
                            {m.title}
                          </p>
                        )}
                      </button>
                    </li>
                  ))}
              </ul>
            )}
            <div className="mt-6">
              <Button variant="ghost" onClick={() => setStep("service")}>
                ← Back
              </Button>
            </div>
          </section>
        )}

        {step === "slot" && (
          <section>
            <h2 className="font-display text-2xl">Choose a time</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {service?.name}
              {staffName ? ` · ${staffName}` : ""}
              {service?.duration_minutes ? ` · ${service.duration_minutes} min` : ""}
            </p>
            {locationConflict && (
              <p role="alert">The required team cannot be booked at the same location.</p>
            )}
            {locationRequired && (
              <div className="mt-4">
                <Label htmlFor="booking-location">Location</Label>
                <select
                  id="booking-location"
                  value={locationId ?? ""}
                  className="mt-1 w-full min-h-[44px] rounded-md border border-input bg-background px-3 py-2 text-sm"
                  onChange={(event) => {
                    setChosenLocationId(event.target.value);
                    setSlot("");
                    if (service?.is_event && event.target.value) setStep("details");
                  }}
                >
                  <option value="">Choose a location</option>
                  {choices.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {(!locationRequired || locationId) && !service?.is_event && (
              <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)]">
                <div>
                  <BookDayPicker
                    selectedDate={date}
                    onSelect={(key) => {
                      // Re-picking the already-selected day must not drop
                      // a carried slot (D14); a different day invalidates it.
                      if (key !== date) {
                        setDate(key);
                        setSlot("");
                      }
                    }}
                  />
                  <div className="mt-4">
                    <Label htmlFor="tz">Your timezone</Label>
                    <select
                      id="tz"
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="mt-1 w-full min-h-[44px] rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      {[
                        timezone,
                        "UTC",
                        "America/New_York",
                        "America/Los_Angeles",
                        "Europe/London",
                        "Europe/Berlin",
                        "Asia/Kolkata",
                        "Asia/Tokyo",
                        "Australia/Sydney",
                      ]
                        .filter((tz, i, a) => a.indexOf(tz) === i)
                        .map((tz) => (
                          <option key={tz} value={tz}>
                            {tz}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div>
                  {slotsQuery.isLoading && (
                    <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
                      {t("book.loading_slots")}
                    </p>
                  )}
                  {slotsQuery.isError && (
                    <div className="flex items-center gap-3" role="status" aria-live="polite">
                      <p className="text-sm text-muted-foreground">
                        Availability is temporarily unavailable.
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void slotsQuery.refetch()}
                      >
                        Try again
                      </Button>
                    </div>
                  )}
                  {slotsQuery.data && availableSlots.length === 0 && (
                    <div>
                      <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
                        {t("book.no_avail")}
                      </p>
                      {service && !service.is_event && (
                        <WaitlistJoin
                          key={`${service.id}-${requestedStaffId ?? "any"}-${date}`}
                          companyId={config.company.id}
                          serviceId={service.id}
                          serviceName={service.name}
                          staffId={selectedStaff ? selectedStaff.id : null}
                          staffName={selectedStaff ? selectedStaff.display_name : null}
                          dateLabel={new Date(`${date}T12:00:00.000Z`).toLocaleDateString(locale, {
                            weekday: "long",
                            month: "long",
                            day: "numeric",
                            timeZone: "UTC",
                          })}
                          preferredFrom={
                            companyDayBoundsForDate(config.company.timezone, date).startIso
                          }
                          preferredTo={new Date(
                            Date.parse(
                              companyDayBoundsForDate(config.company.timezone, date).endIso,
                            ) - 1000,
                          ).toISOString()}
                          partySize={partySize}
                        />
                      )}
                    </div>
                  )}
                  {slotsQuery.data && availableSlots.length > 0 && (
                    <div
                      role="radiogroup"
                      aria-label={t("book.choose_time")}
                      className="grid grid-cols-3 gap-3"
                    >
                      {availableSlots.map((iso) => {
                        const label = fmtTime(iso);
                        // Instant comparison, not string equality (D14):
                        // the carried slot and the offered slot spell the
                        // same instant in different ISO forms.
                        const selected = slot !== "" && Date.parse(slot) === Date.parse(iso);
                        return (
                          <button
                            key={iso}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            aria-label={fmtDateTime(iso)}
                            onClick={() => setSlot(iso)}
                            className={`min-h-[44px] flex items-center justify-center rounded-lg border p-3 text-sm tabular-nums transition active:scale-[0.97] hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-border"}`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
            <div className="mt-6 flex items-center justify-between">
              <Button variant="ghost" onClick={() => setStep("staff")}>
                {t("book.back")}
              </Button>
              <Button
                disabled={
                  locationConflict ||
                  (locationRequired && !locationId) ||
                  (!service?.is_event && !slot)
                }
                onClick={() => setStep("details")}
              >
                {t("book.continue")}
              </Button>
            </div>
          </section>
        )}

        {step === "details" && (
          <section>
            <h2 className="font-display text-2xl">Your details</h2>
            <div className="mt-6 grid gap-4">
              <div>
                <Label htmlFor="name">Full name</Label>
                <Input
                  id="name"
                  required
                  value={customerName}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="phone">Phone</Label>
                  <Input
                    id="phone"
                    value={customerPhone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="notes">Notes (optional)</Label>
                <Textarea
                  id="notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
              {service?.allow_group && (
                <div>
                  <Label htmlFor="party">Party size</Label>
                  <Input
                    id="party"
                    type="number"
                    min={1}
                    max={service.max_party_size ?? 1}
                    value={partySize}
                    onChange={(e) =>
                      setPartySize(
                        Math.max(
                          1,
                          Math.min(service.max_party_size ?? 1, Number(e.target.value) || 1),
                        ),
                      )
                    }
                    className="max-w-[8rem]"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Up to {service.max_party_size} per booking.
                  </p>
                </div>
              )}
              {!service?.is_event && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="repeat">Repeat (extra dates)</Label>
                    <Input
                      id="repeat"
                      type="number"
                      min={0}
                      max={52}
                      value={repeatCount}
                      onChange={(e) =>
                        setRepeatCount(Math.max(0, Math.min(52, Number(e.target.value) || 0)))
                      }
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      0 = single booking. Add weekly/biweekly visits.
                    </p>
                  </div>
                  {repeatCount > 0 && (
                    <div>
                      <Label htmlFor="interval">Every (days)</Label>
                      <Input
                        id="interval"
                        type="number"
                        min={1}
                        max={180}
                        value={repeatIntervalDays}
                        onChange={(e) =>
                          setRepeatIntervalDays(
                            Math.max(1, Math.min(180, Number(e.target.value) || 7)),
                          )
                        }
                      />
                    </div>
                  )}
                </div>
              )}
              {Array.isArray(service?.booking_questions) &&
                service.booking_questions.length > 0 && (
                  <div className="grid gap-4 border-t border-border pt-4">
                    <p className="text-sm font-medium">A few questions</p>
                    {service.booking_questions.map((q: BookingQuestion) => {
                      const qKey = bookingQuestionKey(q);
                      if (!qKey) return null;
                      if (!bookingQuestionVisible(q, answers)) return null;
                      const val = answers[qKey] ?? "";
                      const textVal = typeof val === "string" || typeof val === "number" ? val : "";
                      const set = (v: unknown) => setAnswers((a) => ({ ...a, [qKey]: v }));
                      return (
                        <div key={qKey}>
                          <Label htmlFor={`q-${qKey}`}>
                            {q.label}
                            {q.required ? " *" : ""}
                          </Label>
                          {q.type === "textarea" ? (
                            <Textarea
                              id={`q-${qKey}`}
                              rows={3}
                              value={textVal}
                              onChange={(e) => set(e.target.value)}
                            />
                          ) : q.type === "select" ? (
                            <select
                              id={`q-${qKey}`}
                              value={textVal}
                              onChange={(e) => set(e.target.value)}
                              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                            >
                              <option value="">Select…</option>
                              {(q.options ?? []).map((o: string) => (
                                <option key={o} value={o}>
                                  {o}
                                </option>
                              ))}
                            </select>
                          ) : q.type === "checkbox" ? (
                            <label className="mt-1 flex items-center gap-2 text-sm">
                              <input
                                id={`q-${qKey}`}
                                type="checkbox"
                                checked={!!val}
                                onChange={(e) => set(e.target.checked)}
                              />{" "}
                              Yes
                            </label>
                          ) : (
                            <Input
                              id={`q-${qKey}`}
                              type={q.type === "number" ? "number" : "text"}
                              value={textVal}
                              onChange={(e) => set(e.target.value)}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
            </div>
            <div className="mt-6 rounded-lg border border-border bg-muted p-4 text-sm">
              <p>
                <span className="text-muted-foreground">Service:</span> {service?.name}
              </p>
              {staffName && (
                <p>
                  <span className="text-muted-foreground">Provider:</span> {staffName}
                </p>
              )}
              <p>
                <span className="text-muted-foreground">When:</span>{" "}
                {summaryWhen && fmtDateTime(summaryWhen)}{" "}
                <span className="text-muted-foreground">({timezone})</span>
              </p>

              {service?.allow_group && (
                <p>
                  <span className="text-muted-foreground">Party:</span> {partySize}
                </p>
              )}
              {!service?.is_event && repeatCount > 0 && (
                <p>
                  <span className="text-muted-foreground">Repeats:</span> +{repeatCount} every{" "}
                  {repeatIntervalDays}d
                </p>
              )}
            </div>
            <div className="mt-6 flex items-center justify-between">
              <Button variant="ghost" onClick={() => setStep(service?.is_event ? "staff" : "slot")}>
                ← Back
              </Button>
              <Button disabled={!customerName || submitting} onClick={submit}>
                {submitting ? "Booking…" : "Confirm booking"}
              </Button>
            </div>
          </section>
        )}

        {step === "done" && confirmation && successCopy && (
          <section className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              {successCopy.eyebrow}
            </p>
            <h2 className="mt-3 font-display text-3xl">{successCopy.heading}</h2>
            <p className="mt-3 text-sm text-muted-foreground">
              {fmtDateTime(confirmation.scheduled_at)} ({timezone}) · {service?.name}
              {staffName ? ` · ${staffName}` : ""}
            </p>
            {successCopy.body && (
              <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">
                {successCopy.body}
              </p>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Reference: {confirmation.id.slice(0, 6)}
            </p>
            <Link
              to="/u/$slug"
              params={{ slug }}
              className="mt-8 inline-flex rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Back to profile
            </Link>
          </section>
        )}
      </div>
    </main>
  );

  // The booking flow uses the tenant accent for its primary actions,
  // matching the public profile page. The <BrandStyle> inside the
  // booking content restates the shell's tenant-accent rule; this inline
  // value covers the embed branch, where there is no shell.
  return (
    <div
      ref={rootRef}
      className={isEmbed ? "bg-background" : "min-h-screen bg-background"}
      style={{ "--primary": accent, "--ring": accent } as CSSProperties}
    >
      {isEmbed && !embedPolicy.isActive ? (
        <main
          className="container-editorial max-w-xl py-10"
          aria-labelledby="embed-unavailable-title"
        >
          <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              Booking frame unavailable
            </p>
            <h1 id="embed-unavailable-title" className="mt-2 font-display text-2xl">
              This host is not authorized for the booking frame
            </h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Open the booking page directly to continue. The booking owner can create or update an
              approved embed publication for this host.
            </p>
            <a
              href={`/u/${slug}/book`}
              className="mt-5 inline-flex min-h-11 items-center rounded-md bg-foreground px-4 text-sm font-semibold text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Open booking page
            </a>
          </section>
        </main>
      ) : isEmbed ? (
        bookingContent
      ) : (
        <TenantPublicShell
          company={{
            id: config.company.id,
            slug,
            name: config.company.name,
            logo_url: (config.company as Config["company"] & { logo_url?: string | null }).logo_url,
            accent_color: config.company.accent_color,
          }}
          navItems={navItems ?? []}
        >
          {bookingContent}
        </TenantPublicShell>
      )}
    </div>
  );
}
