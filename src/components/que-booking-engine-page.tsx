/**
 * QUE Booking Engine page (/platform/booking-engine) — product experience,
 * per pasted_content_10.txt. 18 sections: hero → the hidden work → booking
 * flow → customer experience → availability engine → booking rules →
 * constraint context → four perspectives → changes → cancellations →
 * booking surfaces → branding → operational visibility → performance →
 * architecture → outcomes → future → FAQ + closing CTA.
 *
 * Same global shell as homepage/Features: PublicSiteNav + QueSiteFooter,
 * flagship design tokens, flagship typography and buttons, and the
 * que-motion-choreography layer for motion that explains booking behaviour
 * only. Every capability described here is verified against the product
 * codebase (booking.functions.ts, reminder-orchestration.ts,
 * notifications.functions.ts, calendar.functions.ts, embed.$.ts and the
 * booking_status enum) — no invented metrics, no unsupported claims.
 */
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BellRing,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  Check,
  Clock3,
  Database,
  Globe,
  Layers,
  Lock,
  MapPin,
  MessageSquare,
  RefreshCw,
  Server,
  ShieldCheck,
  Users,
  X,
  Zap,
} from "@/components/icons";
import { track } from "@/lib/analytics";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import {
  createRevealTimeline,
  createOperationalFlow,
  readMotionContext,
} from "@/lib/que-motion-choreography";

gsap.registerPlugin(ScrollTrigger);

/* ------------------------------------------------------------------ data */

const VISUALS = {
  booking: {
    src: "/marketing/que-product-booking.png",
    alt: "A QUE booking record: customer, service, time, staff, resource, status, notes and activity in one context.",
    label: "QUE — BOOKING RECORD",
  },
  schedule: {
    src: "/marketing/que-product-schedule.png",
    alt: "The QUE schedule surface: working windows, buffers, blackouts and capacity applied to availability.",
    label: "QUE — SCHEDULE SURFACE",
  },
  customer: {
    src: "/marketing/que-product-customer.png",
    alt: "The customer-facing booking path: service selection, availability and confirmation on one responsive surface.",
    label: "QUE — CUSTOMER BOOKING SURFACE",
  },
  team: {
    src: "/marketing/que-product-team.png",
    alt: "The QUE team view: staff availability, assignments and upcoming bookings in one place.",
    label: "QUE — TEAM SURFACE",
  },
  resources: {
    src: "/marketing/que-product-resources.png",
    alt: "Rooms, equipment and capacity tied to the QUE schedule with competing bookings visible.",
    label: "QUE — RESOURCE SURFACE",
  },
  flow: {
    src: "/marketing/que-brand-flow.png",
    alt: "The QUE signal flow: one booking moving through availability, people, resources and notification.",
    label: "QUE — SIGNAL FLOW",
  },
} as const;

/* ------------------------------------------------------------------ piece */

function Section({
  id,
  accent = "dark",
  children,
  className,
}: {
  id?: string;
  accent?: "dark" | "light";
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={`que-flagship__section que-booking-page__section que-booking-page__section--${accent} ${className ?? ""}`}
      aria-labelledby={id ? `${id}-title` : undefined}
    >
      <div className="que-flagship__container que-booking-page__container">{children}</div>
    </section>
  );
}

function SectionIntro({
  label,
  title,
  lead,
}: {
  label: string;
  title: React.ReactNode;
  lead?: string;
}) {
  return (
    <div className="que-flagship__section-intro que-booking-page__reveal">
      <p className="que-flagship__section-label">{label}</p>
      <h2 id={`${label.split(" ")[0]}-title`}>{title}</h2>
      {lead && <p>{lead}</p>}
    </div>
  );
}

/* 3 — Booking flow micro-UI: request → availability → confirm → notify. */
function BookingFlow() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const cards = ref.current.querySelectorAll<HTMLElement>(".que-booking-page__flow-card");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(cards), stepDurationMs: 460 });
  }, []);
  const steps = [
    {
      tag: "REQUEST",
      icon: MessageSquare,
      title: "Customer picks a service",
      detail: "They choose the consult — the engine knows its length, buffer, lead time.",
    },
    {
      tag: "COMPUTE",
      icon: Layers,
      title: "Availability is computed, not listed",
      detail: "Windows, blackouts, buffers, capacity and notice are intersected per staff member.",
    },
    {
      tag: "DECIDE",
      icon: CalendarCheck,
      title: "Slot reserved with a real lock",
      detail: "Database-level reservation: two clicks on the same slot yield one confirmation.",
    },
    {
      tag: "NOTIFY",
      icon: BellRing,
      title: "The right people are told",
      detail: "Customer, staff and calendar sync update in one fan-out, each attempt logged.",
    },
  ];
  return (
    <div ref={ref} className="que-booking-page__flow" aria-label="Booking flow">
      {steps.map((s, i) => (
        <div key={s.tag} className="que-booking-page__flow-card">
          <span className="que-booking-page__flow-tag">{s.tag}</span>
          <span className="que-booking-page__flow-icon" aria-hidden="true">
            <s.icon size={19} strokeWidth={2.2} />
          </span>
          <strong>{s.title}</strong>
          <span className="que-booking-page__flow-detail">{s.detail}</span>
          {i < steps.length - 1 && (
            <span className="que-booking-page__flow-arrow" aria-hidden="true">
              <ArrowDown size={16} strokeWidth={2.6} />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

/* 5 — Naive vs operational availability comparison. */
function AvailabilityCompare() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const cols = ref.current.querySelectorAll<HTMLElement>(".que-booking-page__avail-col");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(cols), stepDurationMs: 500 });
  }, []);
  const naive = [
    "Staff free at 2:30 → slot shows open",
    "No idea the 1:30 needs a 15-min turnover",
    "No idea room three is the only room the service fits",
    "Result: the impossible slot is bookable",
  ];
  const operational = [
    "2:30 is tested against every rule at once",
    "1:30's buffer and turnover are blocking intervals",
    "Resource capacity rejects the overlap",
    "Result: the impossible slot is impossible by construction",
  ];
  return (
    <div ref={ref} className="que-booking-page__avail" aria-label="Availability comparison">
      <div className="que-booking-page__avail-col que-booking-page__avail-col--naive">
        <p className="que-booking-page__avail-head">A naive tool says</p>
        <ul>
          {naive.map((line) => (
            <li key={line}>
              <X size={13} strokeWidth={2.6} aria-hidden="true" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="que-booking-page__avail-col que-booking-page__avail-col--que">
        <p className="que-booking-page__avail-head">
          <Lock size={13} strokeWidth={2.6} aria-hidden="true" /> QUE computes
        </p>
        <ul>
          {operational.map((line) => (
            <li key={line}>
              <Check size={13} strokeWidth={2.6} aria-hidden="true" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* 6 — Booking rules card → availability translation. */
function RulesCard() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const rows = ref.current.querySelectorAll<HTMLElement>(".que-booking-page__rule-row");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(rows), stepDurationMs: 380 });
  }, []);
  const rules = [
    {
      rule: "Service: Consultation — 60 min",
      translates: "Duration becomes the slot length; every candidate slot is 60 minutes.",
    },
    {
      rule: "Buffer: 15 min before · 10 min after",
      translates: "Each booking blocks 85 minutes of the calendar — including your turnover.",
    },
    {
      rule: "Lead time: 24h ahead · Cancel: 12h ahead",
      translates: "Today's 3:00 is closed to new bookings; the cancellation window is enforced.",
    },
    {
      rule: "Location: Room 2 — capacity 1",
      translates: "Nothing else can be placed in Room 2 while this booking stands.",
    },
    {
      rule: "Team: assigned practitioners only",
      translates: "Only practitioners tied to this service receive the slot.",
    },
  ];
  return (
    <div ref={ref} className="que-booking-page__rules" aria-label="Booking rules">
      {rules.map((r) => (
        <div key={r.rule} className="que-booking-page__rule-row">
          <div className="que-booking-page__rule-cell">
            <span className="que-booking-page__rule-mark" aria-hidden="true" />
            <strong>{r.rule}</strong>
          </div>
          <span className="que-booking-page__rule-arrow" aria-hidden="true">
            <ArrowRight size={15} strokeWidth={2.4} />
          </span>
          <div className="que-booking-page__rule-cell que-booking-page__rule-cell--effect">
            <span>{r.translates}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/* 7 — Constraint context diagram: the seven inputs to one bookable moment. */
function ContextDiagram() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const nodes = ref.current.querySelectorAll<HTMLElement>(".que-booking-page__ctx-node");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(nodes), stepDurationMs: 340 });
  }, []);
  const nodes = [
    { icon: MessageSquare, label: "The customer", detail: "Who books, for how many" },
    { icon: CalendarCheck, label: "The service", detail: "Length, buffer, price, questions" },
    { icon: Clock3, label: "The time", detail: "Windows, blackouts, lead time" },
    { icon: Users, label: "The people", detail: "Staff eligibility and eligibility rules" },
    { icon: Layers, label: "The resources", detail: "Rooms, devices, capacity" },
    { icon: MapPin, label: "The location", detail: "Where it must happen" },
    { icon: ShieldCheck, label: "The rules", detail: "Cancellations, deposits, notices" },
  ];
  return (
    <div ref={ref} className="que-booking-page__context" aria-label="Booking constraint context">
      <div className="que-booking-page__ctx-grid">
        {nodes.map((n, i) => (
          <div key={n.label} className="que-booking-page__ctx-node">
            <span className="que-booking-page__ctx-icon" aria-hidden="true">
              <n.icon size={17} strokeWidth={2.2} />
            </span>
            <strong>{n.label}</strong>
            <span>{n.detail}</span>
            {i < nodes.length - 1 && (
              <span className="que-booking-page__ctx-arrow" aria-hidden="true">
                <ArrowRight size={13} strokeWidth={2.6} />
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="que-booking-page__ctx-result">
        <span className="que-booking-page__ctx-result-mark" aria-hidden="true" />
        <strong>A bookable moment — only when every dimension agrees.</strong>
        <span>
          If any dimension says no, the slot never exists. The denial lives in the computation, so
          no one ever has to deny it by hand.
        </span>
      </div>
    </div>
  );
}

/* 8 — Four perspectives split view. */
function Perspectives() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const cards = ref.current.querySelectorAll<HTMLElement>(".que-booking-page__persp-card");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(cards), stepDurationMs: 400 });
  }, []);
  const views = [
    {
      role: "CUSTOMER",
      icon: Users,
      title: "Sees",
      lines: [
        "One service to pick, real times to choose",
        "Their confirmation + a link that manages it",
        "A reminder wave they can act on",
      ],
      note: "Guest checkout is the default; no account wall.",
    },
    {
      role: "TEAM",
      icon: Users,
      title: "Sees",
      lines: [
        "Their own bookings and the day ahead",
        "The change, where it happened",
        "A notification they don't have to chase",
      ],
      note: "Assigned staff get the staff_notify event.",
    },
    {
      role: "RESOURCE",
      icon: Layers,
      title: "Occupies",
      lines: [
        "Room 2 for 85 minutes (60 + buffers)",
        "The laser device for the session window",
        "Capacity that excludes competing slots",
      ],
      note: "Resources are blocking intervals, not labels.",
    },
    {
      role: "OPERATOR",
      icon: Database,
      title: "Sees",
      lines: [
        "Every booking in one record",
        "The sync status, the dispatch log, the audit",
        "What changed and why — not a story to reconstruct",
      ],
      note: "The database is the source of truth, always.",
    },
  ];
  return (
    <div
      ref={ref}
      className="que-booking-page__perspectives"
      aria-label="Four booking perspectives"
    >
      {views.map((v) => (
        <article key={v.role} className="que-booking-page__persp-card">
          <div className="que-booking-page__persp-head">
            <span className="que-booking-page__persp-icon" aria-hidden="true">
              <v.icon size={16} strokeWidth={2.2} />
            </span>
            <strong>{v.role}</strong>
            <em>{v.title}</em>
          </div>
          <ul>
            {v.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <p className="que-booking-page__persp-note">{v.note}</p>
        </article>
      ))}
    </div>
  );
}

/* 9+10 — State transition micro-UI: what a change travels through. */
function StateDiagram() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const nodes = ref.current.querySelectorAll<HTMLElement>(".que-booking-page__state-node");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(nodes), stepDurationMs: 420 });
  }, []);
  return (
    <div ref={ref} className="que-booking-page__states" aria-label="Booking state transitions">
      <div className="que-booking-page__state-track">
        <div className="que-booking-page__state-node que-booking-page__state-node--active">
          <span className="que-booking-page__state-tag" aria-hidden="true">
            CONFIRMED
          </span>
          <strong>Tuesday · 3:00 PM</strong>
          <span>The customer moves it to Wednesday 4:00</span>
        </div>
        <ArrowRight
          size={17}
          strokeWidth={2.6}
          aria-hidden="true"
          className="que-booking-page__state-arrow"
        />
        <div className="que-booking-page__state-node">
          <span className="que-booking-page__state-tag" aria-hidden="true">
            RE-VALIDATED
          </span>
          <strong>New slot tested</strong>
          <span>Windows, buffers, capacity, notice — all re-checked</span>
        </div>
        <ArrowRight
          size={17}
          strokeWidth={2.6}
          aria-hidden="true"
          className="que-booking-page__state-arrow"
        />
        <div className="que-booking-page__state-node que-booking-page__state-node--final">
          <span className="que-booking-page__state-tag" aria-hidden="true">
            RESCHEDULED
          </span>
          <strong>Wednesday · 4:00 PM</strong>
          <span>Customer, staff, resource and calendar all update</span>
        </div>
      </div>
      <p className="que-booking-page__states-note">
        Cancellation runs its own path — the cancellation window, any no-show policy, the calendar
        removal and the cancellation notification are all enforced and logged. A change is one
        atomic operation; the cleanup is not a project.
      </p>
    </div>
  );
}

/* 11 — Booking surfaces. */
function Surfaces() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const cards = ref.current.querySelectorAll<HTMLElement>(".que-booking-page__surf-card");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(cards), stepDurationMs: 400 });
  }, []);
  const surfaces = [
    {
      mode: "Inline",
      tag: "/api/public/embed/{slug}.js",
      title: "A script tag on any site",
      body: "One line of JavaScript drops the full booking flow into a page. The iframe resizes itself with postMessage — no fixed heights, no layout wrestling.",
    },
    {
      mode: "Popup",
      tag: "window.QueBooking.open()",
      title: "A button that opens the flow",
      body: "Any element becomes the book-now trigger. The booking opens in a modal the moment your customer wants it — not on another page.",
    },
    {
      mode: "Floating",
      tag: "fixed position",
      title: "A persistent book button",
      body: "A floating action button lives at the edge of the page with your chosen label and color, ready the whole visit.",
    },
    {
      mode: "Hosted",
      tag: "/u/{slug}/book",
      title: "Your own booking URL",
      body: "Every business gets a dedicated booking surface under its slug — the place management links, SMS and emails point to.",
    },
  ];
  return (
    <div ref={ref} className="que-booking-page__surfaces" aria-label="Booking surfaces">
      {surfaces.map((s) => (
        <article key={s.mode} className="que-booking-page__surf-card">
          <span className="que-booking-page__surf-tag">{s.mode}</span>
          <code>{s.tag}</code>
          <strong>{s.title}</strong>
          <p>{s.body}</p>
        </article>
      ))}
    </div>
  );
}

/* 13 — Operational visibility timeline: created → confirmed → updated → completed. */
function BookingTimeline() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const steps = ref.current.querySelectorAll<HTMLElement>(".que-booking-page__tl-step");
    const lines = ref.current.querySelectorAll<HTMLElement>(".que-booking-page__tl-line");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(steps), stepDurationMs: 440 });
    lines.forEach((line, i) => {
      gsap.fromTo(
        line,
        { scaleX: 0, transformOrigin: "left center" },
        {
          scaleX: 1,
          duration: 0.55,
          ease: "power2.inOut",
          delay: (i + 1) * 0.32,
          scrollTrigger: {
            trigger: ref.current,
            start: "top 80%",
            toggleActions: "play none none none",
            once: true,
          },
        },
      );
    });
  }, []);
  const stages = [
    { label: "Created", detail: "Serialized admission · lock issued" },
    { label: "Confirmed", detail: "Waves planned · calendar pushed" },
    { label: "Updated", detail: "Reschedule · cancellation · deposit" },
    { label: "Completed", detail: "Recorded · follow-up prepared" },
  ];
  return (
    <div ref={ref} className="que-booking-page__timeline" aria-label="Booking lifecycle">
      {stages.map((s, i) => (
        <div key={s.label} className="que-booking-page__tl-track">
          <div className="que-booking-page__tl-step">
            <span className="que-booking-page__tl-index" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <strong>{s.label}</strong>
            <span className="que-booking-page__tl-detail">{s.detail}</span>
          </div>
          {i < stages.length - 1 && (
            <span className="que-booking-page__tl-line" aria-hidden="true" />
          )}
        </div>
      ))}
    </div>
  );
}

/* 15 — Architecture diagram: surface → engine → operations. */
function Architecture() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const blocks = ref.current.querySelectorAll<HTMLElement>(".que-booking-page__arch-block");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(blocks), stepDurationMs: 400 });
  }, []);
  return (
    <div ref={ref} className="que-booking-page__arch" aria-label="Booking engine architecture">
      <div className="que-booking-page__arch-row que-booking-page__arch-row--top">
        <div className="que-booking-page__arch-block">
          <span className="que-booking-page__arch-tag">LAYER 1 — SURFACE</span>
          <strong>Booking surface</strong>
          <p>Widget, popup, floating button or hosted URL — the same flow, delivered four ways.</p>
        </div>
        <ArrowDown
          size={18}
          strokeWidth={2.4}
          aria-hidden="true"
          className="que-booking-page__arch-arrow"
        />
      </div>
      <div className="que-booking-page__arch-row">
        <div className="que-booking-page__arch-block que-booking-page__arch-block--core">
          <span className="que-booking-page__arch-tag">LAYER 2 — THE ENGINE</span>
          <strong>Booking engine</strong>
          <p>
            Availability computation, booking rules, resources, customers, reminders and state
            transitions — validated, serialized and idempotent.
          </p>
          <div className="que-booking-page__arch-inner">
            <span>Availability</span>
            <span>Rules</span>
            <span>Resources</span>
            <span>Customers</span>
            <span>Reminders</span>
            <span>States</span>
          </div>
        </div>
      </div>
      <div className="que-booking-page__arch-row que-booking-page__arch-row--bottom">
        <div className="que-booking-page__arch-block">
          <span className="que-booking-page__arch-tag">LAYER 3 — OPERATIONS</span>
          <strong>Operational system</strong>
          <p>
            Calendar sync, notification fan-out, webhooks, the audit trail. The engine feeds them;
            it never depends on them to be honest.
          </p>
        </div>
      </div>
    </div>
  );
}

/* 17 — Future moment: request → context → decision → action → done. */
function FutureMoment() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const chips = ref.current.querySelectorAll<HTMLElement>(".que-booking-page__future-chip");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(chips), stepDurationMs: 380 });
  }, []);
  const chips = [
    "Customer request",
    "Context assembled",
    "Decision computed",
    "Action executed",
    "Done — no cleanup",
  ];
  return (
    <div ref={ref} className="que-booking-page__future" aria-label="The booking as a single moment">
      {chips.map((c, i) => (
        <div key={c} className="que-booking-page__future-chip">
          <span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
          <strong>{c}</strong>
          {i < chips.length - 1 && (
            <ArrowRight
              size={14}
              strokeWidth={2.4}
              aria-hidden="true"
              className="que-booking-page__future-arrow"
            />
          )}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ page */

export function QueBookingEnginePage() {
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = rootRef.current;
    if (!root) return;
    const { reduced } = readMotionContext();

    const heroEls = root.querySelectorAll<HTMLElement>(
      ".que-booking-page__hero-headline, .que-booking-page__hero-lede, .que-booking-page__hero-actions, .que-booking-page__hero-meta",
    );
    if (heroEls.length) {
      createRevealTimeline(heroEls, {
        delayMs: 120,
        staggerMs: 110,
        distancePx: 26,
        durationMs: 800,
      });
    }

    const intros = root.querySelectorAll<HTMLElement>(".que-booking-page__reveal");
    intros.forEach((el) => {
      gsap.set(el, { opacity: reduced ? 1 : 0, y: reduced ? 0 : 22 });
      gsap.to(el, {
        opacity: 1,
        y: 0,
        duration: reduced ? 0 : 0.7,
        ease: "power3.out",
        scrollTrigger: {
          trigger: el,
          start: "top 86%",
          toggleActions: "play none none none",
          once: true,
        },
      });
    });

    return () => {
      ScrollTrigger.getAll().forEach((t) => t.kill());
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className="que-flagship que-booking-page"
      data-que-page="booking-engine"
      aria-label="QUE booking engine"
    >
      <PublicSiteNav />
      <main id="que-main-content" tabIndex={-1}>
        {/* 1 — HERO */}
        <header className="que-flagship__hero que-booking-page__hero">
          <div className="que-flagship__container que-flagship__hero-grid que-booking-page__hero-grid">
            <div>
              <p className="que-flagship__eyebrow">
                <span className="que-flagship__status-dot" aria-hidden="true" />
                PLATFORM · BOOKING ENGINE
              </p>
              <h1 className="que-booking-page__hero-headline">
                A booking engine that understands{" "}
                <span className="que-flagship__hero-accent">the work around the booking.</span>
              </h1>
              <p className="que-booking-page__hero-lede">
                "Tuesday at 3" looks like a one-line request. Behind it sit availability, buffers,
                staff, rooms, deposits, reminders and sync — and most tools let all of that leak.
                QUE's engine computes the whole chain, so the slot your customer books is a slot
                your operation can actually keep.
              </p>
              <div className="que-booking-page__hero-actions">
                <Link
                  className="que-flagship__primary-button"
                  to="/auth"
                  search={{ mode: "signup" }}
                  onClick={() =>
                    track("cta_click", { name: "get_started", page: "booking_engine" })
                  }
                >
                  Start with QUE <ArrowRight size={16} strokeWidth={2.6} />
                </Link>
                <a
                  className="que-flagship__secondary-button"
                  href="#booking-flow"
                  onClick={() =>
                    track("cta_click", { name: "see_how_booking_works", page: "booking_engine" })
                  }
                >
                  See how booking works
                </a>
              </div>
              <div className="que-booking-page__hero-meta">
                <span>
                  <Lock size={14} strokeWidth={2.4} /> Serialized slot reservations
                </span>
                <span>
                  <Database size={14} strokeWidth={2.4} /> Database is the source of truth
                </span>
                <span>
                  <ShieldCheck size={14} strokeWidth={2.4} /> WCAG 2.2 AA booker
                </span>
              </div>
            </div>
            <figure className="que-flagship__hero-product que-booking-page__hero-visual">
              <img src={VISUALS.booking.src} alt={VISUALS.booking.alt} loading="eager" />
              <figcaption className="que-flagship__hero-caption">
                <span>{VISUALS.booking.label}</span>
                <span>
                  <i aria-hidden="true" /> Illustrative operating surface — not a measured outcome.
                </span>
              </figcaption>
            </figure>
          </div>
        </header>

        <div id="booking-content" />

        {/* 2 — THE HIDDEN WORK */}
        <Section id="hidden-work">
          <SectionIntro
            label="01 — THE HIDDEN WORK"
            title={
              <>
                A booking request looks simple.{" "}
                <span className="que-flagship__hero-accent">Your operation knows better.</span>
              </>
            }
            lead="Behind every “I'd like Tuesday at 3” there is a chain of decisions most booking
            tools never make — they just pretend the calendar agrees. The request arrives
            casually, but the operation behind it is doing serious work: someone has to be free,
            in the right room, with the right credentials, with turnover accounted for, before
            the clock runs out on notice windows and the external calendar stops contradicting
            itself."
          />
          <p
            className="que-booking-page__chain-coda que-booking-page__reveal"
            style={{ marginTop: "1rem" }}
          >
            A slot is not just an empty cell in a grid. It is the intersection of people, rooms,
            durations, buffers, and business rules — and when any one of those disagrees, the slot
            shouldn't exist for the customer to find. That is the standard this page measures every
            feature against.
          </p>
          <ol
            className="que-booking-page__chain"
            aria-label="The hidden decisions behind a booking request"
          >
            {[
              { label: "Is anyone actually free?", detail: "Free ≠ free at 3:00, with turnover." },
              {
                label: "Is the right person in?",
                detail: "The right certification, the right room.",
              },
              {
                label: "Is there buffer before and after?",
                detail: "Cleaning, cooling, handover.",
              },
              {
                label: "Is the room free — or just the person?",
                detail: "Two different questions, same collision.",
              },
              {
                label: "Is it too late to book?",
                detail: "Lead time and notice windows exist for a reason.",
              },
              {
                label: "Does the slot survive sync?",
                detail: "External calendars lie about timing.",
              },
              { label: "Who gets told, and how?", detail: "Customer, staff, calendar, webhook." },
              {
                label: "What if it changes?",
                detail: "Reschedule and cancellation are part of the product, not the aftermath.",
              },
            ].map((d, i, arr) => (
              <li key={d.label} className="que-booking-page__chain-step">
                <span className="que-booking-page__chain-index" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <strong>{d.label}</strong>
                <span className="que-booking-page__chain-detail">{d.detail}</span>
                {i < arr.length - 1 && (
                  <span className="que-booking-page__chain-arrow" aria-hidden="true">
                    <ArrowRight size={14} strokeWidth={2.6} />
                  </span>
                )}
              </li>
            ))}
          </ol>
          <p className="que-booking-page__chain-coda que-booking-page__reveal">
            Eight decisions. Most tools make zero of them and call the result "availability." A
            booking engine is the difference between <em>a slot that was offered</em> and{" "}
            <em>a slot that was promised.</em>
          </p>
        </Section>

        {/* 3 — BOOKING FLOW */}
        <Section id="booking-flow" accent="light">
          <SectionIntro
            label="02 — THE FLOW"
            title={
              <>
                From “Can I book?” to{" "}
                <span className="que-booking-page__light-accent">“You're all set.”</span>
              </>
            }
            lead="A booking on QUE is a pipeline, not a form submission. Each stage is a step the
            engine walks — visibly, in order."
          />
          <BookingFlow />
          <div className="que-booking-page__flow-proof">
            <figure className="que-booking-page__visual-frame que-booking-page__reveal">
              <img src={VISUALS.flow.src} alt={VISUALS.flow.alt} loading="lazy" />
              <figcaption className="que-flagship__hero-caption">
                <span>{VISUALS.flow.label}</span>
                <span>
                  <i aria-hidden="true" /> Illustrative operating surface — not a measured outcome.
                </span>
              </figcaption>
            </figure>
          </div>
        </Section>

        {/* 4 — CUSTOMER EXPERIENCE */}
        <Section id="customer-experience">
          <div className="que-booking-page__split">
            <div className="que-booking-page__split-visual que-booking-page__reveal">
              <figure className="que-booking-page__visual-frame">
                <img src={VISUALS.customer.src} alt={VISUALS.customer.alt} loading="lazy" />
                <figcaption className="que-flagship__hero-caption">
                  <span>{VISUALS.customer.label}</span>
                  <span>
                    <i aria-hidden="true" /> Illustrative operating surface — not a measured
                    outcome.
                  </span>
                </figcaption>
              </figure>
            </div>
            <div className="que-booking-page__split-copy que-booking-page__reveal">
              <p className="que-flagship__section-label">03 — THE CUSTOMER'S SIDE</p>
              <h2 id="customer-experience-title">
                Make booking feel effortless.{" "}
                <span className="que-flagship__hero-accent">Keep it smart everywhere else.</span>
              </h2>
              <p className="que-booking-page__lead">
                The customer should never see the eight decisions from section 01. They see a
                service, real availability, and a confirmation they can manage on their own.
              </p>
              <p>
                Guest checkout is the default — no account wall before a booking can happen. When a
                customer books, their confirmation arrives with a private link that lets them
                reschedule or cancel themselves, within the cancellation window you configured. If
                they later create an account with the same email, their history attaches
                automatically.
              </p>
              <p>
                The booking flow itself is built to accessibility standards — keyboard navigable,
                screen-reader tested, with reduced-motion and large-text variants — because a
                booking tool that excludes people is not a booking tool.
              </p>
              <p>
                For the customer, the whole engine collapses into one honest screen: pick a service,
                pick a time that is actually real, confirm. No waiting for a human to say yes, no
                discovery later that the room was never available. The confirmation email carries
                the details and the private management link, so the booking is theirs to manage —
                not the front desk's to babysit.
              </p>
              <p className="que-booking-page__outcome">
                <span className="que-booking-page__outcome-mark" aria-hidden="true" />
                Simple for the person booking. Smart about everything behind the scenes.
              </p>
            </div>
          </div>
        </Section>

        {/* 5 — AVAILABILITY ENGINE */}
        <Section id="availability" accent="dark">
          <SectionIntro
            label="04 — AVAILABILITY"
            title={
              <>
                Only show availability{" "}
                <span className="que-flagship__hero-accent">you can actually honor.</span>
              </>
            }
            lead="Most tools list availability — someone free, somewhere open, and hope the two
            agree. QUE computes it: every rule is intersected before a slot is ever offered."
          />
          <AvailabilityCompare />
          <div className="que-booking-page__avail-detail que-booking-page__reveal">
            <p>
              Concretely, the engine reads the service's duration, the buffers before and after, the
              staff member's working windows, holidays and time off, the resource capacity of the
              room or equipment, the party size of the request, and the lead-time and notice windows
              — then walks candidate slots and accepts only the ones where the whole interval fits
              inside everything at once. What it returns is not a probability. It is an answer.
            </p>
            <p>
              And because availability is computed rather than cached from someone's assumptions,
              the schedule you see on the wall and the schedule a customer can actually book are the
              same schedule. No one has to remember to reconcile the two — there is nothing to
              reconcile. External calendars stay honest for the same reason: they pull from the same
              record, so a meeting booked in Google cannot quietly collide with a slot the engine
              just promised.
            </p>
          </div>
          <figure className="que-booking-page__visual-frame que-booking-page__reveal">
            <img src={VISUALS.schedule.src} alt={VISUALS.schedule.alt} loading="lazy" />
            <figcaption className="que-flagship__hero-caption">
              <span>{VISUALS.schedule.label}</span>
              <span>
                <i aria-hidden="true" /> Illustrative operating surface — not a measured outcome.
              </span>
            </figcaption>
          </figure>
          <p className="que-booking-page__section-coda que-booking-page__reveal">
            Fewer promises your team has to fix later. That is the entire philosophy of the
            availability engine.
          </p>
        </Section>

        {/* 6 — BOOKING RULES */}
        <Section id="booking-rules" accent="light">
          <SectionIntro
            label="05 — BOOKING RULES"
            title={
              <>
                Turn the way your business works{" "}
                <span className="que-booking-page__light-accent">into booking rules.</span>
              </>
            }
            lead="Every policy your front desk already enforces by hand can live in the engine as a
            rule — and the engine applies it to every slot, every time, without remembering."
          />
          <RulesCard />
          <p className="que-booking-page__rules-note que-booking-page__reveal">
            These are not marketing examples — buffer_before_min, buffer_after_min, capacity,
            min_notice_minutes, booking_window_days, cancellation windows and assignment modes are
            real properties on QUE services. Set them once; every candidate slot is measured against
            them.
          </p>
        </Section>

        {/* 7 — CONTEXT DIAGRAM */}
        <Section id="context">
          <SectionIntro
            label="06 — THE FULL PICTURE"
            title={
              <>
                A good booking engine understands{" "}
                <span className="que-flagship__hero-accent">more than a clock.</span>
              </>
            }
            lead="A bookable moment is the product of seven inputs agreeing at the same time. Drop
            any one of them and the moment stops existing — that is not a limitation, that is the
            point."
          />
          <ContextDiagram />
        </Section>

        {/* 8 — FOUR PERSPECTIVES */}
        <Section id="perspectives" accent="light">
          <SectionIntro
            label="07 — FOUR VIEWS, ONE RECORD"
            title={
              <>
                One booking.{" "}
                <span className="que-booking-page__light-accent">
                  Everyone sees the part that matters to them.
                </span>
              </>
            }
            lead="Because every perspective reads the same booking record, no one has to ask what
            changed — the change is already where it belongs."
          />
          <Perspectives />
        </Section>

        {/* 9+10 — CHANGES, CANCELLATIONS, RESCHEDULING */}
        <Section id="changes">
          <div className="que-booking-page__split">
            <div className="que-booking-page__split-copy que-booking-page__reveal">
              <p className="que-flagship__section-label">08 — WHEN REAL LIFE HAPPENS</p>
              <h2 id="changes-title">
                Because real life{" "}
                <span className="que-flagship__hero-accent">changes the schedule.</span>
              </h2>
              <p className="que-booking-page__lead">
                A reschedule should not become someone's manual cleanup project. On QUE, changing a
                booking is one atomic operation that re-runs the whole pipeline.
              </p>
              <p>
                The new time is re-validated against every rule — windows, buffers, capacity, notice
                — before the change is allowed. When it goes through, the customer's confirmation
                updates, the staff notification fires, the resource releases its old window and
                claims the new one, and the external calendar is rewritten through sync. The old
                slot never sits in a half-updated state: it is free or it is not, and the engine is
                never guessing.
              </p>
              <p>
                Cancellation runs its own path: the cancellation window is enforced, any no-show or
                late-cancel policy applies, the calendar entry is removed, and the cancellation
                event notifies everyone it should. A waitlisted customer can then be offered the
                slot the moment it opens.
              </p>
              <p>
                Every one of these transitions is a real state change on the booking record —
                confirmed, rescheduled, cancelled — with the full history readable afterward. When a
                week's worth of shuffling is done, you can see exactly what moved, when, and what
                the operation did about it.
              </p>
              <p className="que-booking-page__outcome">
                <span className="que-booking-page__outcome-mark" aria-hidden="true" />
                The change is one operation. The cleanup is not a project.
              </p>
            </div>
            <div className="que-booking-page__split-visual que-booking-page__reveal">
              <StateDiagram />
            </div>
          </div>
        </Section>

        {/* 11 — BOOKING SURFACES */}
        <Section id="surfaces" accent="dark">
          <SectionIntro
            label="09 — WHERE BOOKING LIVES"
            title={
              <>
                Put booking where your customers{" "}
                <span className="que-flagship__hero-accent">already are.</span>
              </>
            }
            lead="The same engine serves four surfaces. The flow never changes — only the door to it does."
          />
          <Surfaces />
        </Section>

        {/* 12 — BRANDING */}
        <Section id="branding" accent="light">
          <div className="que-booking-page__split">
            <div className="que-booking-page__split-visual que-booking-page__reveal">
              <figure className="que-booking-page__visual-frame">
                <img src={VISUALS.booking.src} alt={VISUALS.booking.alt} loading="lazy" />
                <figcaption className="que-flagship__hero-caption">
                  <span>{VISUALS.booking.label}</span>
                  <span>
                    <i aria-hidden="true" /> Illustrative operating surface — not a measured
                    outcome.
                  </span>
                </figcaption>
              </figure>
            </div>
            <div className="que-booking-page__split-copy que-booking-page__reveal">
              <p className="que-flagship__section-label">10 — STILL YOUR BUSINESS</p>
              <h2 id="branding-title">
                Your booking experience should still{" "}
                <span className="que-booking-page__light-accent">feel like your business.</span>
              </h2>
              <p className="que-booking-page__lead">
                The engine carries the infrastructure. The surface carries your name.
              </p>
              <p>
                Every business gets its own booking URL and its own widget — served from its slug,
                customizable with your label and your color, accepting your fonts through the host
                page. The popup, the floating button and the inline embed all inherit the frame you
                put them in. Customers experience your brand; QUE owns the machinery underneath.
              </p>
              <p>
                This is the same division of labor as the product itself: the operational record
                stays authoritative and consistent, while the presentation layer stays yours.
              </p>
              <p>
                Your team books through the same record your customers do — so branding never
                fractures the schedule. A booking taken through the website embed and a booking
                taken from the dashboard are the same object, with the same rules applied and the
                same history kept.
              </p>
              <p className="que-booking-page__outcome">
                <span className="que-booking-page__outcome-mark" aria-hidden="true" />
                QUE infrastructure underneath, your customer-facing surface on top.
              </p>
            </div>
          </div>
        </Section>

        {/* 13 — OPERATIONAL VISIBILITY */}
        <Section id="visibility">
          <SectionIntro
            label="11 — AFTER THE CONFIRMATION"
            title={
              <>
                The booking doesn't disappear{" "}
                <span className="que-flagship__hero-accent">after confirmation.</span>
              </>
            }
            lead="Confirmation is the middle of the story, not the end. QUE keeps the booking
            alive as an operational record until it is closed — and the history is readable."
          />
          <BookingTimeline />
          <div className="que-booking-page__viz-note que-booking-page__reveal">
            <p>
              Every notification attempt is logged — sent, failed, suppressed and why. Every state
              transition leaves an audit record. When a front-desk person asks “did the reminder go
              out?”, the answer is a line in the booking's record, not a log-file hunt.
            </p>
            <p>
              That continuity is what makes the booking useful after the customer leaves. The same
              record drives the team calendar, staff assignments, resource windows, the reminder
              waves and the month-end review — so by the time the booking closes, nobody has had to
              ask “where did that booking go?”
            </p>
          </div>
        </Section>

        {/* 14 — PERFORMANCE & RELIABILITY */}
        <Section id="reliability" accent="light">
          <SectionIntro
            label="12 — PERFORMANCE & RELIABILITY"
            title={
              <>
                Fast when it's easy.{" "}
                <span className="que-booking-page__light-accent">Correct when it's not.</span>
              </>
            }
            lead="The two things a booking engine must never trade against each other."
          />
          <div className="que-booking-page__reliability-grid">
            {[
              {
                icon: Lock,
                title: "Serialized admission",
                body: 'Slot reservations are issued through a database function that holds a transaction-scoped lock and re-checks availability, capacity and quotas before writing. Two customers clicking the same slot at the same instant get one confirmation and one honest "just gone" response.',
              },
              {
                icon: RefreshCw,
                title: "Idempotent planning",
                body: "Reminder waves are planned, not fired — scheduled rows with unique idempotency keys per booking, role, channel and wave. The planner can run a hundred times; each wave still sends exactly once.",
              },
              {
                icon: BellRing,
                title: "Honest dispatch",
                body: "Notification sends carry retry attempts with backoff and a per-company rate cap, and every attempt — success, failure, suppression and its reason — is written to a log the console can query.",
              },
              {
                icon: Globe,
                title: "Sync resilience",
                body: "When an external calendar provider is unreachable, QUE keeps booking against its own database as the source of truth. External events stop pulling, but nothing confirmed is un-confirmed — and reconciliation appears when the provider returns.",
              },
            ].map((c) => (
              <article
                key={c.title}
                className="que-booking-page__reliability-card que-booking-page__reveal"
              >
                <span className="que-booking-page__reliability-icon" aria-hidden="true">
                  <c.icon size={19} strokeWidth={2.2} />
                </span>
                <h3>{c.title}</h3>
                <p>{c.body}</p>
              </article>
            ))}
          </div>
          <p className="que-booking-page__reliability-note que-booking-page__reveal">
            The full operational picture — queue behavior, retries, observability and failure
            handling — is documented in the{" "}
            <a href="/documentation" className="que-booking-page__link">
              QUE documentation
            </a>
            .
          </p>
        </Section>

        {/* 15 — TECHNICAL DEPTH / ARCHITECTURE */}
        <Section id="architecture">
          <SectionIntro
            label="13 — UNDER THE HOOD"
            title={
              <>
                A better booking experience needs{" "}
                <span className="que-flagship__hero-accent">a solid system underneath it.</span>
              </>
            }
            lead="Three layers, one direction of truth: the surface asks, the engine decides, the
            operations respond."
          />
          <Architecture />
          <p className="que-booking-page__section-coda que-booking-page__reveal">
            The surface never knows how the answer was computed. The operations never get to argue
            with it. The engine is the only place a booking becomes real — which is why it is also
            the only place a double-booking can be prevented.
          </p>
        </Section>

        {/* 16 — BUSINESS OUTCOMES */}
        <Section id="outcomes" accent="dark">
          <SectionIntro
            label="14 — WHY IT MATTERS"
            title={
              <>
                What a disciplined engine does{" "}
                <span className="que-flagship__hero-accent">for the business.</span>
              </>
            }
            lead="No invented ROI here — these are the four things the engine removes or adds by
            construction."
          />
          <div className="que-booking-page__outcomes">
            {[
              {
                title: "Fewer booking mistakes",
                body: "The impossible slot is impossible by construction. Buffers, capacity, rooms and blackouts are enforced before the offer is made — not discovered at the front desk.",
              },
              {
                title: "Less manual coordination",
                body: "Reschedules, cancellations and notifications are one atomic operation each. The work that used to live in chat threads now lives in the pipeline.",
              },
              {
                title: "A better customer experience",
                body: "Real availability, guest checkout, self-service change links and reminders that land. Customers trust a business that keeps what it promises.",
              },
              {
                title: "More predictable operations",
                body: "One authoritative record feeds the calendar, the notifications and the audit trail. Planning starts from facts instead of reconstruction.",
              },
            ].map((o, i) => (
              <article
                key={o.title}
                className="que-booking-page__outcome-card que-booking-page__reveal"
              >
                <span className="que-booking-page__outcome-index" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3>{o.title}</h3>
                <p>{o.body}</p>
              </article>
            ))}
          </div>
        </Section>

        {/* 17 — FUTURE-ORIENTED MOMENT */}
        <Section id="future" accent="light">
          <SectionIntro
            label="15 — WHERE THIS IS GOING"
            title={
              <>
                The best booking experience is the one{" "}
                <span className="que-booking-page__light-accent">
                  your team barely has to think about.
                </span>
              </>
            }
            lead="Every section on this page is a step toward the same destination: a booking that
            moves from request to done as a single, coherent event."
          />
          <FutureMoment />
          <p className="que-booking-page__future-note que-booking-page__reveal">
            Today the engine already does the computation, the rules, the state and the
            notifications. What remains is the same direction, walked further: deeper context,
            smarter routing, more of the routine decided before it reaches a human. The pipeline is
            built to carry that weight — the work is in adding decisions the engine already knows
            how to make.
          </p>
          <p className="que-booking-page__future-note que-booking-page__reveal">
            The direction is not more screens or more toggles. It is fewer moments where the
            operation has to remember something. Every decision the engine takes on today — the
            buffer, the room, the notice window, the notification — is a decision a person
            previously had to make by hand. The roadmap keeps walking that line until the team's
            attention is reserved for the cases that genuinely need a human.
          </p>
        </Section>

        {/* FAQ */}
        <Section id="faq" accent="light">
          <SectionIntro label="16 — HONEST ANSWERS" title="Questions evaluators ask." />
          <div className="que-booking-page__faq">
            {[
              {
                q: "How do you prevent double bookings under load?",
                a: 'Slot reservations are issued with a lock at the database level. Two people clicking the same slot at the same time gets one confirmation and one honest "that slot just went" message — the denial is built into the admission, not patched over it.',
              },
              {
                q: "Can buffers differ by service?",
                a: "Yes. Buffer, capacity, lead time and notice windows are per-service properties, applied alongside staff windows and location rules when availability is computed.",
              },
              {
                q: "Does the booker work on our existing website?",
                a: "Yes. One script tag delivers the booking flow inline, as a popup or as a floating button. The iframe resizes itself with postMessage and accepts your label and color.",
              },
              {
                q: "What happens if a customer reschedules inside the cancellation window?",
                a: "The new time is re-validated against all rules before the change applies. When it does, the customer's confirmation, the staff notification, the resource window and the calendar sync all update in one operation.",
              },
              {
                q: "Do you support deposits and no-show policies?",
                a: "Deposit amounts and percentages are real service properties, and cancellation windows with their policies are enforced when a booking is changed or cancelled through the private management link.",
              },
              {
                q: "What happens during a calendar provider outage?",
                a: "External events stop pulling, but QUE keeps booking against its own database — the source of truth. When the provider recovers, conflicts surface for reconciliation instead of silently corrupting the schedule.",
              },
              {
                q: "Is the booking flow accessible?",
                a: "Yes — WCAG 2.2 AA, keyboard navigable and screen-reader tested, with large-text and reduced-motion variants. Accessibility is part of the product's CI, not a side project.",
              },
              {
                q: "What does the reminder system actually do?",
                a: "Reminder waves are scheduled at booking time — confirmation, day-before and two-hours-before — for the customer, any appointee and the assigned staff. Each dispatch attempt is logged, retried with backoff, and rate-limited so your sender reputation stays intact.",
              },
            ].map((f) => (
              <div key={f.q} className="que-booking-page__faq-item">
                <h3>{f.q}</h3>
                <p>{f.a}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* 18 — FINAL CTA */}
        <section
          className="que-flagship__closing que-booking-page__closing"
          aria-label="Start with QUE booking engine"
        >
          <div className="que-flagship__container que-flagship__closing-inner que-booking-page__closing-inner">
            <p className="que-flagship__eyebrow">
              <span className="que-flagship__status-dot" aria-hidden="true" />
              THE NEXT STEP
            </p>
            <h2>
              Make every booking <span className="que-flagship__hero-accent">easier to keep.</span>
            </h2>
            <p>
              The engine does the eight decisions no one should have to make by hand — so the slot
              you offer is the slot you can keep, and the promise you make is a promise you keep.
            </p>
            <div className="que-booking-page__closing-actions">
              <Link
                className="que-flagship__primary-button"
                to="/auth"
                search={{ mode: "signup" }}
                onClick={() =>
                  track("cta_click", { name: "get_started", page: "booking_engine_closing" })
                }
              >
                Start with QUE <ArrowRight size={16} strokeWidth={2.6} />
              </Link>
              <a
                href="/documentation"
                className="que-flagship__secondary-button"
                onClick={() =>
                  track("cta_click", {
                    name: "explore_documentation",
                    page: "booking_engine_closing",
                  })
                }
              >
                Explore the documentation <ArrowUpRight size={16} strokeWidth={2.6} />
              </a>
            </div>
          </div>
        </section>
      </main>
      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </div>
  );
}
