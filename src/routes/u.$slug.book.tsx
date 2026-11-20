// @ts-nocheck
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { createIsomorphicFn, useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { getBookingConfig, getAvailableSlots, createPublicBooking } from "@/lib/booking.functions";
import { resolveGovernedBookingEmbedFramePolicy } from "@/lib/governed-booking-embeds.functions";
import { track } from "@/lib/analytics";
import { makeT, resolveLocale, BOOKER_LOCALES, type BookerLocale } from "@/lib/i18n-booker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { TenantPublicShell } from "@/components/public/tenant-public-shell";
import { getPublicTenantNav, type PublicNavItem } from "@/lib/public-tenant.server";

type Config = NonNullable<Awaited<ReturnType<typeof getBookingConfig>>>;

/**
 * The client branch deliberately does nothing. During SSR the server branch
 * writes the per-publication CSP returned by the database resolver.
 */
const applyEmbedFrameAncestors = createIsomorphicFn()
  .client(() => undefined)
  .server(async (frameAncestors: string) => {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("content-security-policy", frameAncestors);
  });

export const Route = createFileRoute("/u/$slug/book")({ // @ts-nocheck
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
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

type Step = "service" | "staff" | "slot" | "details" | "done";

function BookingPage() {
  const { slug } = Route.useParams();
  const { config, embedPolicy, navItems } = Route.useLoaderData() as {
    config: Config;
    embedPolicy: { frameAncestors: string; isActive: boolean };
    navItems: PublicNavItem[];
  };
  const slotsFn = useServerFn(getAvailableSlots);
  const createFn = useServerFn(createPublicBooking);

  // ---------------------------------------------------------------------------
  // URL-driven config: ?embed=1, ?lang=es, prefill (?name, ?email, ?phone,
  // ?service, ?staff, ?notes), and UTM passthrough (?utm_source=…).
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
  const [staffId, setStaffId] = useState<string>(() => urlParams.get("staff") ?? "");
  const [date, setDate] = useState<string>(todayISO());
  const [slot, setSlot] = useState<string>("");
  const [customerName, setName] = useState(() => urlParams.get("name") ?? "");
  const [customerEmail, setEmail] = useState(() => urlParams.get("email") ?? "");
  const [customerPhone, setPhone] = useState(() => urlParams.get("phone") ?? "");
  const [notes, setNotes] = useState(() => urlParams.get("notes") ?? "");
  const [partySize, setPartySize] = useState(1);
  const [repeatCount, setRepeatCount] = useState(0);
  const [repeatIntervalDays, setRepeatIntervalDays] = useState(7);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<{ id: string; scheduled_at: string } | null>(
    null,
  );
  const [timezone, setTimezone] = useState<string>(() =>
    typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC",
  );
  const [answers, setAnswers] = useState<Record<string, any>>({});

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
  }, [config.company.id, slug]);

  const service = useMemo(
    () => config.services.find((s) => s.id === serviceId) as any,
    [config.services, serviceId],
  );
  const staffWithAvail = useMemo(() => {
    const ids = new Set(config.availability.map((a) => a.staff_id));
    return config.staff.filter((s) => ids.has(s.id));
  }, [config.staff, config.availability]);

  const slotsQuery = useQuery({
    queryKey: ["slots", config.company.id, staffId, serviceId, date, partySize],
    queryFn: () =>
      slotsFn({ data: { companyId: config.company.id, staffId, serviceId, date, partySize } }),
    enabled: step === "slot" && !!serviceId && !!staffId && !!date && !service?.is_event,
  });
  const availableSlots = slotsQuery.data?.slots ?? [];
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

  const accent = config.company.accent_color || "#af3003";

  function pickService(s: any) {
    setServiceId(s.id);
    setPartySize(1);
    // For events, lock the slot to the event time and jump straight to staff → details.
    if (s.is_event && s.event_start_at) {
      setSlot(s.event_start_at);
      setDate(s.event_start_at.slice(0, 10));
    } else {
      setSlot("");
    }
    setStep("staff");
  }

  async function submit() {
    const effectiveSlot = service?.is_event ? service.event_start_at : slot;
    if (!serviceId || !staffId || !effectiveSlot || !customerName) return;
    setSubmitting(true);
    try {
      const res = await createFn({
        data: {
          companyId: config.company.id,
          serviceId,
          staffId,
          scheduledAt: effectiveSlot,
          customerName,
          customerEmail: customerEmail || undefined,
          customerPhone: customerPhone || undefined,
          notes: notes || undefined,
          partySize,
          repeatCount: !service?.is_event && repeatCount > 0 ? repeatCount : undefined,
          repeatIntervalDays:
            !service?.is_event && repeatCount > 0 ? repeatIntervalDays : undefined,
          questionAnswers: (() => {
            const merged: Record<string, any> = { ...answers };
            if (utmRef.current) merged.__utm = utmRef.current;
            return Object.keys(merged).length ? merged : undefined;
          })(),
        },
      });

      setConfirmation(res);
      setStepState("done");
      if (!isEmbed) {
        track("checkout_completed", {
          tenant_id: config.company.id,
          tenant_slug: slug,
          booking_id: res.id,
          service_id: serviceId,
          staff_id: staffId,
          scheduled_at: res.scheduled_at,
          amount_cents: service?.price_cents,
        });
      }
    } catch (e: any) {
      const message = e?.message ?? "Could not create booking.";
      if (!service?.is_event && /available|slot|capacity|full/i.test(message)) {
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

  const stepOrder: Step[] = ["service", "staff", "slot", "details"];
  const stepIndex = step === "done" ? stepOrder.length : stepOrder.indexOf(step);

  const bookingContent = (
    <main
      className={
        isEmbed ? "container-editorial max-w-3xl py-6" : "container-editorial max-w-3xl py-12"
      }
    >
        <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: accent }}>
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
                      ? "border-[#2459F3] bg-[#2459F3] text-white"
                      : done
                        ? "border-[#2459F3] bg-[#2459F3]/10 text-[#2459F3]"
                        : "border-border bg-background text-muted-foreground"
                  }`}
                >
                  {done ? "✓" : i + 1}
                </span>
                <span
                  className={`ml-2 whitespace-nowrap ${
                    current ? "font-semibold text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {t(`book.step.${s}` as any)}
                </span>
                {i < 3 && (
                  <span
                    className={`mx-2 h-px flex-1 ${done ? "bg-[#2459F3]" : "bg-border"}`}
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
                  {config.services.map((s: any) => (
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
              {staffWithAvail.length === 0 ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  No providers are accepting bookings yet.
                </p>
              ) : (
                <ul className="mt-6 grid gap-4 sm:grid-cols-2">
                  {staffWithAvail.map((m) => (
                    <li key={m.id}>
                      <button
                        onClick={() => {
                          setStaffId(m.id);
                          setStep(service?.is_event ? "details" : "slot");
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
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="date">Date</Label>
                  <Input
                    id="date"
                    type="date"
                    value={date}
                    min={todayISO()}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setSlot("");
                    }}
                    className="mt-1 min-h-[44px]"
                  />
                </div>
                <div>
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

              <div className="mt-6">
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
                  <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
                    {t("book.no_avail")}
                  </p>
                )}
                {slotsQuery.data && availableSlots.length > 0 && (
                  <div
                    role="radiogroup"
                    aria-label={t("book.choose_time")}
                    className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5"
                  >
                    {availableSlots.map((iso) => {
                      const label = fmtTime(iso);
                      const selected = slot === iso;
                      return (
                        <button
                          key={iso}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          aria-label={fmtDateTime(iso)}
                          onClick={() => setSlot(iso)}
                          className={`min-h-[44px] flex items-center justify-center rounded-lg border p-3 text-sm tabular-nums transition active:scale-[0.97] hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground ${selected ? "border-foreground bg-muted font-semibold" : "border-border"}`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="mt-6 flex items-center justify-between">
                <Button variant="ghost" onClick={() => setStep("staff")}>
                  {t("book.back")}
                </Button>
                <Button disabled={!slot} onClick={() => setStep("details")}>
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
                      {service.booking_questions.map((q: any) => {
                        const visible =
                          !q.visibleIf || answers[q.visibleIf.questionId] === q.visibleIf.equals;
                        if (!visible) return null;
                        const val = answers[q.id] ?? "";
                        const set = (v: any) => setAnswers((a) => ({ ...a, [q.id]: v }));
                        return (
                          <div key={q.id}>
                            <Label htmlFor={`q-${q.id}`}>
                              {q.label}
                              {q.required ? " *" : ""}
                            </Label>
                            {q.type === "textarea" ? (
                              <Textarea
                                id={`q-${q.id}`}
                                rows={3}
                                value={val}
                                onChange={(e) => set(e.target.value)}
                              />
                            ) : q.type === "select" ? (
                              <select
                                id={`q-${q.id}`}
                                value={val}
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
                                  type="checkbox"
                                  checked={!!val}
                                  onChange={(e) => set(e.target.checked)}
                                />{" "}
                                Yes
                              </label>
                            ) : (
                              <Input
                                id={`q-${q.id}`}
                                type={q.type === "number" ? "number" : "text"}
                                value={val}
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
                <p>
                  <span className="text-muted-foreground">When:</span>{" "}
                  {(service?.is_event ? service.event_start_at : slot) &&
                    fmtDateTime(service?.is_event ? service.event_start_at : slot)}{" "}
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
                <Button
                  variant="ghost"
                  onClick={() => setStep(service?.is_event ? "staff" : "slot")}
                >
                  ← Back
                </Button>
                <Button disabled={!customerName || submitting} onClick={submit}>
                  {submitting ? "Booking…" : "Confirm booking"}
                </Button>
              </div>
            </section>
          )}

          {step === "done" && confirmation && (
            <section className="text-center">
              <p
                className="text-xs font-semibold uppercase tracking-[0.2em]"
                style={{ color: accent }}
              >
                Confirmed
              </p>
              <h2 className="mt-3 font-display text-3xl">You're booked.</h2>
              <p className="mt-3 text-sm text-muted-foreground">
                {fmtDateTime(confirmation.scheduled_at)} ({timezone}) · {service?.name}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Reference: {confirmation.id.slice(0, 8)}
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

    // Book page only: the booking flow uses the QUE brand blue for its
    // primary actions instead of the tenant accent (the tenant accent still
    // applies on the public profile page, which has no override).
    return (
      <div
        ref={rootRef}
        className={isEmbed ? "bg-background" : "min-h-screen bg-background"}
        style={{ "--primary": "#2459F3", "--ring": "#2459F3" } as CSSProperties}
      >
        {isEmbed && !embedPolicy.isActive ? (
          <main className="container-editorial max-w-xl py-10" aria-labelledby="embed-unavailable-title">
            <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
                Booking frame unavailable
              </p>
              <h1 id="embed-unavailable-title" className="mt-2 font-display text-2xl">
                This host is not authorized for the booking frame
              </h1>
              <p className="mt-3 text-sm text-muted-foreground">
                Open the booking page directly to continue. The booking owner can create or update an approved embed publication for this host.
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
              logo_url: config.company.logo_url,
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
