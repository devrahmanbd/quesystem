/**
 * QUE — Solutions parent page (the chooser of the Solutions section).
 *
 * The job of this page is recognition, not explanation:
 * Recognition → Possibility → Relevance → Confidence → Explore.
 * It helps a visitor say "That's us" and routes them to one of three
 * dedicated solution pages (clinics, studios, multi-location). The deep
 * industry content lives on those child pages — this page stays a
 * visual decision-making experience built on verified capabilities only.
 *
 * Follows the flagship shell: same nav, footer, tokens, typography,
 * buttons, motion language as Home, Features, Why QUE, Booking Engine
 * and Pricing.
 */
import React, { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowRight,
  Check,
  X,
  MapPin,
  Users,
  Layers,
  BellRing,
  Eye,
  CalendarDays,
  Stethoscope,
  Dumbbell,
  Building2,
} from "@/components/icons";
import { track } from "@/lib/analytics";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { QueLogo } from "@/components/que-logo";
import { createRevealTimeline, readMotionContext } from "@/lib/que-motion-choreography";

gsap.registerPlugin(ScrollTrigger);

/* ------------------------------------------------------------------ data */

type Scenario = "clinics" | "studios" | "multi";

interface SolutionDestination {
  id: Scenario;
  label: string;
  icon: typeof Stethoscope;
  eyebrow: string;
  headline: string;
  copy: string;
  href: string;
  cta: string;
  trackName: string;
  scene: React.ReactNode;
  concepts: { term: string; meaning: string }[];
}

/* The three destination panels — miniature visual stories, not feature lists. */
const SOLUTIONS: SolutionDestination[] = [
  {
    id: "clinics",
    label: "Clinics & Medspas",
    icon: Stethoscope,
    eyebrow: "SOLUTION 01",
    headline: "Gated intake waivers, room locks, and automated deposit holds.",
    copy: "Keep practitioners, consult rooms, medical devices, and patient histories synchronized so front desk never scrambles during afternoon rushes.",
    href: "/solutions/clinics-medspas",
    cta: "Explore Clinics & Medspas \u2192",
    trackName: "clinics",
    scene: <ClinicScene />,
    concepts: [
      { term: "Intake Gating", meaning: "Signed waivers & medical history before arrival" },
      { term: "Room & Device Lock", meaning: "Concurrent specialist, consult room & laser check" },
      { term: "Stripe Card Holds", meaning: "Deposit pre-authorization stops no-show loss" },
      { term: "Post-Care Recall", meaning: "Automated treatment instructions & rebooking" },
    ],
  },
  {
    id: "studios",
    label: "Studios & Salons",
    icon: Dumbbell,
    eyebrow: "SOLUTION 02",
    headline: "Stylist station allocations, class capacity, and zero empty chairs.",
    copy: "Eliminate no-shows with automated card holds, manage stylist commissions, and fill cancellations instantly with automated waitlist promotion.",
    href: "/solutions/studios-salons",
    cta: "Explore Studios & Salons \u2192",
    trackName: "studios",
    scene: <StudioScene />,
    concepts: [
      { term: "Station Locks", meaning: "Chair and room assignments tied to shift hours" },
      {
        term: "Stylist Routing",
        meaning: "Individual portfolios, service menus & commission tiers",
      },
      {
        term: "Waitlist Auto-Fill",
        meaning: "Cancelled slots instantly texted to waiting clients",
      },
      { term: "Retention Recall", meaning: "Timed 4-week haircut and touch-up reminders" },
    ],
  },
  {
    id: "multi",
    label: "Multi-location Teams",
    icon: Building2,
    eyebrow: "SOLUTION 03",
    headline: "Scale from 2 to 50+ locations without operational chaos.",
    copy: "Centralize your master service catalog and pricing while giving local clinic managers shift control and custom opening hours.",
    href: "/solutions/multi-location-teams",
    cta: "Explore Multi-location \u2192",
    trackName: "multi",
    scene: <MultiScene />,
    concepts: [
      { term: "Master Catalog", meaning: "Global service rules with regional pricing overrides" },
      { term: "Role Hierarchy", meaning: "Local managers manage shifts; HQ audits revenue" },
      { term: "Cross-Door Sync", meaning: "Clients book across locations with shared history" },
      {
        term: "Executive Roll-Up",
        meaning: "Consolidated multi-site analytics and occupancy rates",
      },
    ],
  },
];

/* The day-in-the-operation timelines — every scenario is a real product flow. */
interface DaySegment {
  when: string;
  title: string;
  body: string;
}

const DAYS: { id: Scenario; name: string; segments: DaySegment[] }[] = [
  {
    id: "clinics",
    name: "A clinic day",
    segments: [
      {
        when: "Morning",
        title: "Intake before appointments",
        body: "Today's appointments arrive with completed intake, consent and preparation — the front desk sees what is ready and what is not, before the first patient walks in.",
      },
      {
        when: "Midday",
        title: "Changes stay in the room",
        body: "A provider is delayed and two appointments move. The rooms, equipment and buffers move with them, and the affected patients get new reminders automatically.",
      },
      {
        when: "Afternoon",
        title: "The day closes on its own",
        body: "Follow-up reminders, after-care notes and review requests go out on schedule — and the day's bookings, payments and no-shows are already written down.",
      },
    ],
  },
  {
    id: "studios",
    name: "A studio day",
    segments: [
      {
        when: "Morning",
        title: "Classes and capacity",
        body: "Back-to-back classes with clear capacity. The schedule knows who teaches what, which room is free, and how many members are checked in.",
      },
      {
        when: "Midday",
        title: "Walk-ins and substitutions",
        body: "A walk-in takes a spot on the timeline. A teacher cancels and a substitute picks up the class — waitlist members get the open seat without anyone asking.",
      },
      {
        when: "Evening",
        title: "Attendance and what's next",
        body: "End-of-shift cash-out records tips and sales. Tomorrow's classes are filling, and lapsed members are receiving their win-back message.",
      },
    ],
  },
  {
    id: "multi",
    name: "A multi-location day",
    segments: [
      {
        when: "Morning",
        title: "Central overview",
        body: "One dashboard across every location: bookings, occupancy, staffing and today's exceptions — evidence instead of phone calls.",
      },
      {
        when: "Midday",
        title: "Local reality, shared foundation",
        body: "Each location runs its own prices and hours while the shared catalog, roles and templates keep everything consistent — changes cascade where they should.",
      },
      {
        when: "Evening",
        title: "The picture rolls up",
        body: "Revenue, occupancy and booking trends consolidate across regions, ready to export into the reporting tools headquarters already uses.",
      },
    ],
  },
];

/* The shared platform layer — five capabilities, one foundation. */
const FOUNDATION = [
  { term: "Book", body: "Bookings and honest availability.", icon: CalendarDays },
  { term: "Coordinate", body: "Teams and resources in one place.", icon: Users },
  { term: "Understand", body: "Customers and their context.", icon: Eye },
  { term: "Automate", body: "Reminders and recurring work.", icon: BellRing },
  { term: "Operate", body: "Visibility and decision-making.", icon: Layers },
];

/* Simple comparison — orientation, not feature dumping. */
const COMPARE_ROWS: { name: string; clinics: string; studios: string; multi: string }[] = [
  { name: "Bookings", clinics: "✓", studios: "✓", multi: "✓" },
  { name: "Scheduling", clinics: "✓", studios: "✓", multi: "✓" },
  { name: "Resources", clinics: "✓", studios: "✓", multi: "✓" },
  { name: "Teams", clinics: "✓", studios: "✓", multi: "✓" },
  { name: "Customer context", clinics: "✓", studios: "✓", multi: "✓" },
  { name: "Location management", clinics: "—", studios: "—", multi: "✓" },
];

const FIT_GOOD = [
  "Your operation revolves around bookings",
  "Multiple people or resources affect availability",
  "Changes create manual follow-up",
  "Your customer experience matters",
  "You are growing beyond a simple calendar",
  "You need more operational visibility",
];

const FIT_NOT = [
  "A simple calendar fully solves your workflow",
  "Your operation has almost no coordination complexity",
  "You don't need shared operational context",
];

const RESOURCES = [
  {
    label: "Features",
    body: "What the platform does, end to end.",
    href: "/features",
    track: "features",
  },
  {
    label: "Booking Engine",
    body: "The engine underneath every booking.",
    href: "/platform/booking-engine",
    track: "booking_engine",
  },
  {
    label: "Documentation",
    body: "How to configure and build with QUE.",
    href: "/documentation",
    track: "documentation",
  },
  {
    label: "Resources",
    body: "Guides, references and product updates.",
    href: "/resources",
    track: "resources",
  },
  {
    label: "Pricing",
    body: "The commercial model, plainly explained.",
    href: "/pricing",
    track: "pricing",
  },
];

/* ------------------------------------------------------------------ scenes */

const TINY = {
  dot: "que-solutions-page__scene-dot",
  chip: "que-solutions-page__scene-chip",
  rail: "que-solutions-page__scene-rail",
  bar: "que-solutions-page__scene-bar",
};

function ClinicScene() {
  return (
    <div className="que-solutions-page__scene" aria-hidden="true">
      <div className={TINY.chip}>Booking · Laser series #3</div>
      <div className={TINY.rail}>
        <div className={TINY.bar} style={{ width: "34%" }}>
          <span>Intake complete</span>
        </div>
        <div className={TINY.bar} style={{ width: "40%" }}>
          <span>Provider · Room B · 45 min</span>
        </div>
        <div className={TINY.bar} style={{ width: "26%" }}>
          <span>Follow-up sent</span>
        </div>
      </div>
      <div className={TINY.dot} />
      <div className="que-solutions-page__scene-note">
        Provider, room and treatment plan travel with the appointment.
      </div>
    </div>
  );
}

function StudioScene() {
  return (
    <div className="que-solutions-page__scene" aria-hidden="true">
      <div className={TINY.chip}>Class · 6:30 pm · Capacity 14</div>
      <div className={TINY.rail}>
        <div className={TINY.bar} style={{ width: "100%", height: "100%" }}>
          <span>Instructor assigned · 9 / 14 booked</span>
        </div>
      </div>
      <div className="que-solutions-page__scene-row">
        <div className={TINY.dot} />
        <div className={TINY.chip} style={{ opacity: 0.85 }}>
          Waitlist 3
        </div>
        <div className={TINY.dot} />
        <div className={TINY.chip} style={{ opacity: 0.85 }}>
          Sub available
        </div>
      </div>
      <div className="que-solutions-page__scene-note">
        Capacity, waitlists and substitutions sit on the same calendar.
      </div>
    </div>
  );
}

function MultiScene() {
  return (
    <div className="que-solutions-page__scene" aria-hidden="true">
      <div className={TINY.chip}>Overview · 3 locations</div>
      <div className="que-solutions-page__scene-locations">
        <div className={TINY.bar} style={{ width: "88%" }}>
          <span>Location A · 41 bookings</span>
        </div>
        <div className={TINY.bar} style={{ width: "72%" }}>
          <span>Location B · 33 bookings</span>
        </div>
        <div className={TINY.bar} style={{ width: "58%" }}>
          <span>Location C · 26 bookings</span>
        </div>
      </div>
      <div className={TINY.dot} />
      <div className="que-solutions-page__scene-note">
        One shared catalog. Local prices. Central reporting.
      </div>
    </div>
  );
}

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
      className={`que-flagship__section que-solutions-page__section que-solutions-page__section--${accent} ${className ?? ""}`}
      aria-labelledby={id ? `${id}-title` : undefined}
    >
      <div className="que-flagship__container que-solutions-page__container">{children}</div>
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
  lead?: React.ReactNode;
}) {
  return (
    <div className="que-flagship__section-intro que-solutions-page__reveal">
      <p className="que-flagship__section-label">{label}</p>
      <h2 id={`${label.split(" ")[0]}-title`}>{title}</h2>
      {lead && <p>{lead}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ page */

export function QueSolutionsPage() {
  const rootRef = useRef<HTMLElement>(null);
  const [scenario, setScenario] = useState<Scenario>("clinics");
  const [dayId, setDayId] = useState<Scenario>("clinics");
  const wipeRef = useRef<HTMLDivElement>(null);
  const dragPos = useRef(50);
  const [dragX, setDragX] = useState(50);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = rootRef.current;
    if (!root) return;
    const { reduced } = readMotionContext();
    const heroEls = root.querySelectorAll<HTMLElement>(
      ".que-solutions-page__hero-headline, .que-solutions-page__hero-lede, .que-solutions-page__hero-actions, .que-solutions-page__hero-visual",
    );
    if (heroEls.length) {
      createRevealTimeline(heroEls, {
        delayMs: 120,
        staggerMs: 110,
        distancePx: 26,
        durationMs: 800,
      });
    }
    const intros = root.querySelectorAll<HTMLElement>(".que-solutions-page__reveal");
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
    /* The before/after handle — drag within its container. */
    const wipe = wipeRef.current;
    if (wipe) {
      const clamp = (v: number) => Math.min(92, Math.max(8, v));
      const apply = (clientX: number) => {
        const rect = wipe.getBoundingClientRect();
        const pct = ((clientX - rect.left) / rect.width) * 100;
        dragPos.current = clamp(pct);
        setDragX(dragPos.current);
      };
      let active = false;
      const onDown = (e: PointerEvent) => {
        active = true;
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        apply(e.clientX);
      };
      const onMove = (e: PointerEvent) => {
        if (!active) return;
        apply(e.clientX);
      };
      const onUp = () => {
        active = false;
      };
      wipe.addEventListener("pointerdown", onDown);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      return () => {
        wipe.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        ScrollTrigger.getAll().forEach((t) => t.kill());
      };
    }
    return () => {
      ScrollTrigger.getAll().forEach((t) => t.kill());
    };
  }, []);

  const current = SOLUTIONS.find((s) => s.id === scenario)!;
  const day = DAYS.find((d) => d.id === dayId)!;

  return (
    <section
      ref={rootRef}
      className="que-flagship que-solutions-page"
      data-que-page="solutions"
      aria-label="QUE solutions"
    >
      <PublicSiteNav />

      {/* 1 — HERO */}
      <header className="que-flagship__hero que-solutions-page__hero que-mesh-backdrop">
        <div className="que-flagship__container que-flagship__hero-grid que-solutions-page__hero-grid">
          <div>
            <p className="que-flagship__eyebrow que-pill-shimmer">
              <span className="que-flagship__status-dot que-icon-pulse" aria-hidden="true" />
              SOLUTIONS · THE CHOOSER
            </p>
            <h1 className="que-solutions-page__hero-headline">
              Different businesses.{" "}
              <span className="que-flagship__hero-accent">One operational problem.</span>
            </h1>
            <p className="que-solutions-page__hero-lede">
              A clinic, studio, or multi-location team may work very differently. But behind every
              booking are people, schedules, resources, customers and changes that need to stay
              coordinated.
            </p>
            <div className="que-solutions-page__hero-actions">
              <a
                className="que-flagship__primary-button"
                href="#operations"
                onClick={() =>
                  track("cta_click", { name: "find_your_solution", page: "solutions_hero" })
                }
              >
                Find your solution{" "}
                <ArrowRight className="que-icon-hover-slide" size={16} strokeWidth={2.6} />
              </a>
              <Link
                className="que-flagship__secondary-button"
                to="/why-que"
                onClick={() =>
                  track("cta_click", { name: "see_how_que_works", page: "solutions_hero" })
                }
              >
                See how QUE works
              </Link>
            </div>
            <p className="que-flagship__hero-caption">
              One platform, three operating worlds. The deep industry detail lives on each solution
              page — this is where you find yours.
            </p>
          </div>
          <div className="que-solutions-page__hero-visual" aria-hidden="true">
            <div className="que-solutions-page__hero-visual-frame">
              <svg
                className="que-solutions-page__hero-svg"
                viewBox="0 0 420 340"
                fill="none"
                role="img"
                aria-label="Three operating worlds — clinics, studios and multi-location teams — connected by one QUE layer"
              >
                {/* Spine: the shared QUE layer down the center */}
                <line
                  x1="210"
                  y1="18"
                  x2="210"
                  y2="322"
                  stroke="var(--qf-acid)"
                  strokeWidth="1.5"
                />
                <text
                  x="210"
                  y="336"
                  textAnchor="middle"
                  fontSize="11"
                  fontFamily="monospace"
                  fill="var(--qf-acid)"
                >
                  THE QUE LAYER
                </text>

                {/* CLINICS scene — top */}
                <rect
                  x="30"
                  y="30"
                  width="150"
                  height="96"
                  rx="6"
                  stroke="var(--qf-line-strong)"
                  strokeWidth="1.2"
                  fill="var(--qf-paper)"
                  opacity="0.92"
                />
                <text x="42" y="48" fontSize="9" fontFamily="monospace" fill="var(--qf-muted)">
                  CLINICS
                </text>
                <rect
                  x="42"
                  y="58"
                  width="126"
                  height="16"
                  rx="4"
                  fill="var(--qf-ink)"
                  opacity="0.06"
                />
                <text x="48" y="69" fontSize="8.5" fontFamily="monospace" fill="var(--qf-ink)">
                  Booking · Laser #3 of 6
                </text>
                <rect
                  x="42"
                  y="80"
                  width="70"
                  height="14"
                  rx="3"
                  stroke="var(--qf-line-strong)"
                  strokeWidth="0.8"
                  fill="transparent"
                />
                <text x="48" y="90" fontSize="8" fontFamily="monospace" fill="var(--qf-ink)">
                  Provider · Rm B
                </text>
                <rect
                  x="118"
                  y="80"
                  width="50"
                  height="14"
                  rx="3"
                  stroke="var(--qf-line-strong)"
                  strokeWidth="0.8"
                />
                <text x="124" y="90" fontSize="8" fontFamily="monospace" fill="var(--qf-ink)">
                  Intake ✓
                </text>
                <rect
                  x="42"
                  y="100"
                  width="126"
                  height="16"
                  rx="4"
                  fill="var(--qf-ink)"
                  opacity="0.9"
                />
                <text x="48" y="111" fontSize="8.5" fontFamily="monospace" fill="var(--qf-paper)">
                  Follow-up scheduled
                </text>
                <line
                  x1="180"
                  y1="78"
                  x2="210"
                  y2="60"
                  stroke="var(--qf-muted)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />

                {/* STUDIOS scene — bottom left */}
                <rect
                  x="30"
                  y="200"
                  width="150"
                  height="96"
                  rx="6"
                  stroke="var(--qf-line-strong)"
                  strokeWidth="1.2"
                  fill="var(--qf-paper)"
                  opacity="0.92"
                />
                <text x="42" y="218" fontSize="9" fontFamily="monospace" fill="var(--qf-muted)">
                  STUDIOS
                </text>
                <rect
                  x="42"
                  y="228"
                  width="126"
                  height="16"
                  rx="4"
                  fill="var(--qf-ink)"
                  opacity="0.06"
                />
                <text x="48" y="239" fontSize="8.5" fontFamily="monospace" fill="var(--qf-ink)">
                  Class · 6:30 pm · Cap 14
                </text>
                <rect
                  x="42"
                  y="250"
                  width="126"
                  height="6"
                  rx="3"
                  fill="var(--qf-ink)"
                  opacity="0.08"
                />
                <rect
                  x="42"
                  y="250"
                  width="80"
                  height="6"
                  rx="3"
                  fill="var(--qf-ink)"
                  opacity="0.85"
                />
                <rect
                  x="42"
                  y="262"
                  width="70"
                  height="14"
                  rx="3"
                  stroke="var(--qf-line-strong)"
                  strokeWidth="0.8"
                />
                <text x="48" y="272" fontSize="8" fontFamily="monospace" fill="var(--qf-ink)">
                  Waitlist 3
                </text>
                <rect
                  x="118"
                  y="262"
                  width="50"
                  height="14"
                  rx="3"
                  stroke="var(--qf-line-strong)"
                  strokeWidth="0.8"
                />
                <text x="124" y="272" fontSize="8" fontFamily="monospace" fill="var(--qf-ink)">
                  Sub ✓
                </text>
                <line
                  x1="180"
                  y1="248"
                  x2="210"
                  y2="280"
                  stroke="var(--qf-muted)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />

                {/* MULTI-LOCATION scene — bottom right */}
                <rect
                  x="240"
                  y="118"
                  width="150"
                  height="104"
                  rx="6"
                  stroke="var(--qf-line-strong)"
                  strokeWidth="1.2"
                  fill="var(--qf-paper)"
                  opacity="0.92"
                />
                <text x="252" y="136" fontSize="9" fontFamily="monospace" fill="var(--qf-muted)">
                  MULTI-LOCATION
                </text>
                <rect
                  x="252"
                  y="146"
                  width="126"
                  height="14"
                  rx="3"
                  fill="var(--qf-ink)"
                  opacity="0.06"
                />
                <text x="258" y="156" fontSize="8.5" fontFamily="monospace" fill="var(--qf-ink)">
                  Central overview
                </text>
                <rect
                  x="252"
                  y="166"
                  width="100"
                  height="6"
                  rx="3"
                  fill="var(--qf-ink)"
                  opacity="0.08"
                />
                <rect
                  x="252"
                  y="166"
                  width="88"
                  height="6"
                  rx="3"
                  fill="var(--qf-ink)"
                  opacity="0.85"
                />
                <rect
                  x="252"
                  y="178"
                  width="100"
                  height="6"
                  rx="3"
                  fill="var(--qf-ink)"
                  opacity="0.08"
                />
                <rect
                  x="252"
                  y="178"
                  width="72"
                  height="6"
                  rx="3"
                  fill="var(--qf-ink)"
                  opacity="0.85"
                />
                <rect
                  x="252"
                  y="190"
                  width="100"
                  height="6"
                  rx="3"
                  fill="var(--qf-ink)"
                  opacity="0.08"
                />
                <rect
                  x="252"
                  y="190"
                  width="58"
                  height="6"
                  rx="3"
                  fill="var(--qf-ink)"
                  opacity="0.85"
                />
                <text x="252" y="212" fontSize="8" fontFamily="monospace" fill="var(--qf-muted)">
                  A · 41 · B · 33 · C · 26
                </text>
                <line
                  x1="240"
                  y1="170"
                  x2="210"
                  y2="170"
                  stroke="var(--qf-muted)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
              </svg>
              <p className="que-solutions-page__hero-caption">
                Three operating worlds. One shared layer underneath.
              </p>
            </div>
          </div>
        </div>
      </header>

      <main id="que-main-content" tabIndex={-1}>
        {/* 2 — THE COMMON PROBLEM */}
        <Section id="problem">
          <SectionIntro
            label="01 — THE COMMON PROBLEM"
            title="The customer sees a booking. Your team sees everything around it."
            lead={
              <>
                Who is available? Which resource is free? What changed? Who needs to know? What
                happens next?
                <br />
                QUE brings that context together so the team doesn't have to reconstruct it every
                time.
              </>
            }
          />
          <div className="que-solutions-page__chain que-solutions-page__reveal">
            {[
              "Customer request",
              "Booking",
              "People",
              "Schedule",
              "Resources",
              "Payment",
              "Communication",
              "Follow-up",
            ].map((step, i) => (
              <React.Fragment key={step}>
                <div className="que-solutions-page__chain-item">
                  <span className="que-solutions-page__chain-num">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span>{step}</span>
                </div>
                {i < 7 && (
                  <svg
                    className="que-solutions-page__chain-arrow"
                    width="22"
                    height="12"
                    viewBox="0 0 22 12"
                    aria-hidden="true"
                  >
                    <line
                      x1="1"
                      y1="6"
                      x2="18"
                      y2="6"
                      stroke="var(--qf-muted)"
                      strokeWidth="1.2"
                      strokeDasharray="3 3"
                    />
                    <path
                      d="M18 1 L22 6 L18 11"
                      stroke="var(--qf-muted)"
                      strokeWidth="1.2"
                      fill="none"
                    />
                  </svg>
                )}
              </React.Fragment>
            ))}
          </div>
          <p className="que-solutions-page__chain-coda que-solutions-page__reveal">
            A clinic's chain carries intake, provider and room. A studio's chain carries class,
            capacity and substitution. A multi-location chain carries local prices and central
            reporting. The steps are the same — QUE keeps them in one place.
          </p>
          <div className="que-solutions-page__chain-cta que-solutions-page__reveal">
            <a
              className="que-flagship__primary-button"
              href="#operations"
              onClick={() =>
                track("cta_click", { name: "find_your_solution", page: "solutions_problem" })
              }
            >
              Find your solution <ArrowRight size={16} strokeWidth={2.6} />
            </a>
          </div>
        </Section>

        {/* 3 — CHOOSE YOUR OPERATION (the heart of the page) */}
        <Section id="operations" accent="light">
          <SectionIntro
            label="02 — CHOOSE YOUR OPERATION"
            title="Which one looks like your day?"
            lead="Three operating worlds, one product. Each solution page goes deep on the industry that matters to you — this is the doorway."
          />
          <div className="que-solutions-page__destinations">
            {SOLUTIONS.map((sol) => {
              const Icon = sol.icon;
              return (
                <a
                  key={sol.id}
                  className={`que-solutions-page__destination que-interactive-card que-solutions-page__destination--${sol.id} que-solutions-page__reveal`}
                  href={sol.href}
                  onClick={() =>
                    track("cta_click", { name: sol.trackName, page: "solutions_destinations" })
                  }
                >
                  <div className="que-solutions-page__dest-head">
                    <span
                      className="que-solutions-page__dest-icon que-icon-hover-bounce"
                      aria-hidden="true"
                    >
                      <Icon size={17} strokeWidth={2} />
                    </span>
                    <p className="que-solutions-page__dest-eyebrow">{sol.eyebrow}</p>
                  </div>
                  <h3>{sol.headline}</h3>
                  {sol.scene}
                  <p>{sol.copy}</p>
                  <div className="que-solutions-page__dest-concepts">
                    {sol.concepts.map((c) => (
                      <span key={c.term}>
                        <b>{c.term}</b> · {c.meaning}
                      </span>
                    ))}
                  </div>
                  <span className="que-solutions-page__dest-cta">
                    {sol.cta}{" "}
                    <ArrowRight
                      className="que-icon-hover-slide"
                      size={15}
                      strokeWidth={2.6}
                      aria-hidden="true"
                    />
                  </span>
                </a>
              );
            })}
          </div>
        </Section>

        {/* 4 — HOW THE SAME PLATFORM ADAPTS */}
        <Section id="foundation">
          <SectionIntro
            label="03 — ONE FOUNDATION"
            title="Different businesses. Different rules. Same foundation."
            lead="Every solution runs on the same five platform capabilities. Industries differ in the rules; the layer underneath does not."
          />
          <div className="que-solutions-page__foundation que-solutions-page__reveal">
            <div className="que-solutions-page__foundation-core">
              <span className="que-solutions-page__foundation-mark" aria-hidden="true">
                <QueLogo contextual className="h-full w-full" />
              </span>
              <p>
                One platform layer — bookings, coordination, context, automation and visibility —
                shared by every industry it serves.
              </p>
            </div>
            <div className="que-solutions-page__foundation-capabilities">
              {FOUNDATION.map((cap) => {
                const Icon = cap.icon;
                return (
                  <div key={cap.term} className="que-solutions-page__foundation-cap">
                    <Icon size={16} strokeWidth={2} aria-hidden="true" />
                    <div>
                      <h3>{cap.term}</h3>
                      <p>{cap.body}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="que-solutions-page__foundation-links">
              {SOLUTIONS.map((sol) => (
                <a key={sol.id} href={sol.href}>
                  <span aria-hidden="true">·</span> {sol.label}
                </a>
              ))}
            </div>
          </div>
        </Section>

        {/* 5 — SCENARIO SWITCHER */}
        <Section id="switcher" accent="light">
          <SectionIntro
            label="04 — SEE YOUR SCENARIO"
            title="Same product. Different meaning."
            lead="Select your operating world. The same product concepts take on the shape of your business."
          />
          <div
            className="que-solutions-page__switcher que-solutions-page__reveal"
            role="tablist"
            aria-label="Solution scenario"
          >
            {SOLUTIONS.map((sol) => (
              <button
                key={sol.id}
                role="tab"
                aria-selected={scenario === sol.id}
                className={`que-solutions-page__switch-btn ${scenario === sol.id ? "que-solutions-page__switch-btn--active" : ""}`}
                onClick={() => {
                  setScenario(sol.id);
                  track("interaction", {
                    name: "scenario_switch",
                    value: sol.id,
                    page: "solutions_switcher",
                  });
                }}
              >
                {sol.label}
              </button>
            ))}
          </div>
          <div className="que-solutions-page__switcher-stage" key={scenario}>
            <div className="que-solutions-page__switcher-scene">{current.scene}</div>
            <div className="que-solutions-page__switcher-concepts">
              {current.concepts.map((c) => (
                <div key={c.term} className="que-solutions-page__switcher-concept">
                  <b>{c.term}</b>
                  <span>{c.meaning}</span>
                </div>
              ))}
            </div>
          </div>
          <p className="que-solutions-page__switcher-note que-solutions-page__reveal">
            The terminology changes. The product underneath does not.
          </p>
        </Section>

        {/* 6 — A DAY IN THE OPERATION */}
        <Section id="days">
          <SectionIntro
            label="05 — A DAY IN THE OPERATION"
            title="The difference isn't the booking. It's the day around it."
            lead="Three operating days, told in the order they actually happen. Every scenario here is a real product flow."
          />
          <div
            className="que-solutions-page__day-tabs que-solutions-page__reveal"
            role="tablist"
            aria-label="Operating day"
          >
            {DAYS.map((d) => (
              <button
                key={d.id}
                role="tab"
                aria-selected={dayId === d.id}
                className={`que-solutions-page__day-tab ${dayId === d.id ? "que-solutions-page__day-tab--active" : ""}`}
                onClick={() => {
                  setDayId(d.id);
                  track("interaction", { name: "day_switch", value: d.id, page: "solutions_days" });
                }}
              >
                {d.name}
              </button>
            ))}
          </div>
          <div className="que-solutions-page__day que-solutions-page__reveal" key={dayId}>
            {day.segments.map((seg) => (
              <div key={seg.when} className="que-solutions-page__day-segment">
                <span className="que-solutions-page__day-when">{seg.when}</span>
                <h3>{seg.title}</h3>
                <p>{seg.body}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* 7 — BEFORE / AFTER */}
        <Section id="transform" accent="light">
          <SectionIntro
            label="06 — THE TRANSFORMATION"
            title={<>From “which system has the answer?” to “here's what happens next.”</>}
            lead="Drag the handle to move between the two states of the operation."
          />
          <div className="que-solutions-page__wipe que-solutions-page__reveal" ref={wipeRef}>
            <div
              className="que-solutions-page__wipe-before"
              style={{ clipPath: `inset(0 ${100 - dragX}% 0 0)` }}
            >
              <p className="que-solutions-page__wipe-label">BEFORE — FRAGMENTED</p>
              {[
                "Calendar",
                "Messages",
                "Spreadsheet",
                "Separate customer data",
                "Manual coordination",
              ].map((item) => (
                <p key={item}>
                  <X size={13} strokeWidth={2.6} aria-hidden="true" />
                  {item}
                </p>
              ))}
            </div>
            <div
              className="que-solutions-page__wipe-after"
              style={{ clipPath: `inset(0 0 0 ${dragX}%)` }}
            >
              <p className="que-solutions-page__wipe-label">WITH QUE — CONNECTED</p>
              {[
                "Booking",
                "Context",
                "People",
                "Resources",
                "Communication",
                "Operational state",
              ].map((item) => (
                <p key={item}>
                  <Check size={13} strokeWidth={2.6} aria-hidden="true" />
                  {item}
                </p>
              ))}
            </div>
            <div className="que-solutions-page__wipe-handle" style={{ left: `${dragX}%` }}>
              <span aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
                  <circle cx="11" cy="11" r="10" stroke="var(--qf-acid)" strokeWidth="1.5" />
                  <path d="M8 11h6M11 8v6" stroke="var(--qf-acid)" strokeWidth="1.5" />
                </svg>
              </span>
            </div>
          </div>
        </Section>

        {/* 8 — BUSINESS OUTCOMES */}
        <Section id="outcomes">
          <SectionIntro
            label="07 — WHAT CHANGES"
            title="Business outcomes, not feature names."
            lead="What operators actually get when the chain of work around the booking is connected."
          />
          <div className="que-solutions-page__outcomes">
            {[
              {
                term: "Less coordination",
                body: "Teams spend less time reconstructing context — who is coming, what is prepared, what changed — because the operational record is already there.",
                visual: (
                  <svg viewBox="0 0 200 44" aria-hidden="true">
                    <rect
                      x="0"
                      y="14"
                      width="118"
                      height="16"
                      rx="4"
                      fill="var(--qf-paper)"
                      opacity="0.08"
                    />
                    <rect
                      x="24"
                      y="14"
                      width="94"
                      height="16"
                      rx="4"
                      fill="var(--qf-acid)"
                      opacity="0.9"
                    />
                    <text x="32" y="25" fontSize="8.5" fontFamily="monospace" fill="var(--qf-ink)">
                      Context follows the booking
                    </text>
                  </svg>
                ),
              },
              {
                term: "Better visibility",
                body: "Operators see what needs attention today — not what was already discussed in three different tools. Exceptions surface instead of hiding.",
                visual: (
                  <svg viewBox="0 0 200 44" aria-hidden="true">
                    <rect
                      x="0"
                      y="20"
                      width="200"
                      height="10"
                      rx="3"
                      fill="var(--qf-paper)"
                      opacity="0.08"
                    />
                    <rect
                      x="0"
                      y="20"
                      width="140"
                      height="10"
                      rx="3"
                      fill="var(--qf-acid)"
                      opacity="0.9"
                    />
                    <text
                      x="146"
                      y="29"
                      fontSize="8.5"
                      fontFamily="monospace"
                      fill="var(--qf-paper)"
                    >
                      Attention here
                    </text>
                  </svg>
                ),
              },
              {
                term: "More consistency",
                body: "Customers experience a coherent workflow end to end — the same brand, the same confirmations, the same follow-up — wherever the booking happens.",
                visual: (
                  <svg viewBox="0 0 200 44" aria-hidden="true">
                    {[24, 72, 120].map((x, i) => (
                      <g key={i}>
                        <rect
                          x={x}
                          y="10"
                          width="40"
                          height="24"
                          rx="4"
                          stroke="var(--qf-acid)"
                          strokeWidth="1.2"
                        />
                        <text
                          x={x + 8}
                          y="25"
                          fontSize="8"
                          fontFamily="monospace"
                          fill="var(--qf-paper)"
                        >
                          Step {i + 1}
                        </text>
                      </g>
                    ))}
                  </svg>
                ),
              },
              {
                term: "Easier growth",
                body: "New teams, services or locations operate from shared foundations — the catalog, roles and workflows that already work — where supported.",
                visual: (
                  <svg viewBox="0 0 200 44" aria-hidden="true">
                    <rect
                      x="0"
                      y="16"
                      width="70"
                      height="14"
                      rx="4"
                      fill="var(--qf-paper)"
                      opacity="0.08"
                    />
                    <text x="8" y="26" fontSize="8" fontFamily="monospace" fill="var(--qf-paper)">
                      Shared
                    </text>
                    {[84, 124, 164].map((x, i) => (
                      <rect
                        key={i}
                        x={x}
                        y="16"
                        width="28"
                        height="14"
                        rx="3"
                        stroke="var(--qf-acid)"
                        strokeWidth="1"
                      />
                    ))}
                  </svg>
                ),
              },
            ].map((o) => (
              <article
                key={o.term}
                className="que-solutions-page__outcome que-solutions-page__reveal"
              >
                <h3>{o.term}</h3>
                <p>{o.body}</p>
                <div className="que-solutions-page__outcome-visual">{o.visual}</div>
              </article>
            ))}
          </div>
        </Section>

        {/* 9 — WHO SHOULD EXPLORE QUE */}
        <Section id="fit" accent="light">
          <SectionIntro
            label="08 — HONEST FIT"
            title="Should you explore QUE?"
            lead="Trust starts with honesty about fit. Here is where QUE earns its place in your operation — and where it does not."
          />
          <div className="que-solutions-page__fit que-solutions-page__reveal">
            <div className="que-solutions-page__fit-good">
              <h3>You may be a good fit if</h3>
              {FIT_GOOD.map((f) => (
                <p key={f}>
                  <Check size={14} strokeWidth={2.8} aria-hidden="true" />
                  {f}
                </p>
              ))}
            </div>
            <div className="que-solutions-page__fit-not">
              <h3>You may not need QUE if</h3>
              {FIT_NOT.map((f) => (
                <p key={f}>
                  <X size={14} strokeWidth={2.8} aria-hidden="true" />
                  {f}
                </p>
              ))}
            </div>
          </div>
        </Section>

        {/* 10 — SOLUTION COMPARISON */}
        <Section id="compare">
          <SectionIntro
            label="09 — ORIENTATION"
            title="Where each solution focuses."
            lead="A minimal comparison to orient you. Only verified capabilities — the depth of each column lives on its own page."
          />
          <div className="que-solutions-page__compare que-solutions-page__reveal">
            <div className="que-solutions-page__compare-head">
              <span />
              {SOLUTIONS.map((s) => (
                <span key={s.id}>{s.label}</span>
              ))}
            </div>
            {COMPARE_ROWS.map((row) => (
              <div key={row.name} className="que-solutions-page__compare-row">
                <span>{row.name}</span>
                <span className={row.clinics === "✓" ? "" : "que-solutions-page__compare-dash"}>
                  {row.clinics}
                </span>
                <span className={row.studios === "✓" ? "" : "que-solutions-page__compare-dash"}>
                  {row.studios}
                </span>
                <span className={row.multi === "✓" ? "" : "que-solutions-page__compare-dash"}>
                  {row.multi}
                </span>
              </div>
            ))}
          </div>
          <p className="que-solutions-page__compare-note que-solutions-page__reveal">
            Every cell is real product capability. Location management is the multi-location system
            — shared catalog, overrides and roll-up reporting — which does not apply to a
            single-site clinic or studio.
          </p>
        </Section>

        {/* 11 — PRODUCT DEPTH */}
        <Section id="depth" accent="light">
          <SectionIntro
            label="10 — PRODUCT DEPTH"
            title="One platform underneath all three."
            lead="The same design system, the same operational records and the same workflow engine — presented in the shape of each industry. The solution pages are variations of one product."
          />
          <div className="que-solutions-page__depth que-solutions-page__reveal">
            <div className="que-solutions-page__depth-image" aria-hidden="true">
              <img
                src="/marketing/que-sol-clinics.png"
                alt=""
                loading="lazy"
                className={scenario === "clinics" ? "que-solutions-page__depth-img--active" : ""}
              />
              <img
                src="/marketing/que-sol-studios.png"
                alt=""
                loading="lazy"
                className={scenario === "studios" ? "que-solutions-page__depth-img--active" : ""}
              />
              <img
                src="/marketing/que-sol-multiloc.png"
                alt=""
                loading="lazy"
                className={scenario === "multi" ? "que-solutions-page__depth-img--active" : ""}
              />
            </div>
            <div className="que-solutions-page__depth-focus">
              {SOLUTIONS.map((sol) => (
                <a
                  key={sol.id}
                  href={sol.href}
                  className={`que-solutions-page__depth-btn ${scenario === sol.id ? "que-solutions-page__depth-btn--active" : ""}`}
                  onClick={() => {
                    setScenario(sol.id);
                    track("interaction", {
                      name: "depth_focus",
                      value: sol.id,
                      page: "solutions_depth",
                    });
                  }}
                >
                  {sol.label}
                </a>
              ))}
            </div>
            <p className="que-solutions-page__depth-note">
              The interface adapts to the industry; the system underneath is one.
            </p>
          </div>
        </Section>

        {/* 12 — WHY THIS APPROACH */}
        <Section id="approach">
          <SectionIntro
            label="11 — THE STRATEGY"
            title="The industry changes. The operational problem doesn't."
            lead="Every service business lives the same reality: demand arrives, time is the scarce resource, people and resources make it happen, commitments are made, and follow-up decides whether the customer comes back."
          />
          <div className="que-solutions-page__strategy que-solutions-page__reveal">
            {["Customer demand", "Time", "People", "Resources", "Commitments", "Follow-up"].map(
              (step, i) => (
                <React.Fragment key={step}>
                  <div className="que-solutions-page__strategy-step">
                    <span>{step}</span>
                  </div>
                  {i < 5 && (
                    <span className="que-solutions-page__strategy-arrow" aria-hidden="true">
                      →
                    </span>
                  )}
                </React.Fragment>
              ),
            )}
          </div>
          <p className="que-solutions-page__strategy-note que-solutions-page__reveal">
            QUE provides an operational layer around that reality — whatever industry the business
            belongs to. That is why one platform serves three very different worlds.{" "}
            <Link to="/why-que">
              Why QUE <ArrowRight size={13} strokeWidth={2.6} aria-hidden="true" />
            </Link>
          </p>
        </Section>

        {/* 13 — SUPPORTING RESOURCES */}
        <Section id="resources" accent="light">
          <SectionIntro
            label="12 — SUPPORTING PATHS"
            title="Take the path you need."
            lead="Supporting pages for context beyond the industry fit."
          />
          <div className="que-solutions-page__resource-links que-solutions-page__reveal">
            {RESOURCES.map((r) => (
              <a
                key={r.label}
                href={r.href}
                onClick={() => track("cta_click", { name: r.track, page: "solutions_resources" })}
              >
                <b>{r.label}</b>
                <span>{r.body}</span>
                <ArrowRight size={13} strokeWidth={2.4} aria-hidden="true" />
              </a>
            ))}
          </div>
        </Section>

        {/* Feature capability illustrations */}
        <Section id="capabilities">
          <SectionIntro
            label="13 — PLATFORM CAPABILITIES"
            title="Every industry, one engine."
            lead="The same security, automation, analytics, and integration layer underneath every industry surface."
          />
          <div
            className="que-feature-illustration-grid que-solutions-page__reveal"
            aria-label="QUE platform capabilities"
          >
            <div className="que-feature-illustration-card">
              <img src="/images/feature-security.png" alt="Security" loading="lazy" />
              <span>Security & Isolation</span>
            </div>
            <div className="que-feature-illustration-card">
              <img src="/images/feature-automation.png" alt="Automation" loading="lazy" />
              <span>Automation</span>
            </div>
            <div className="que-feature-illustration-card">
              <img src="/images/feature-analytics.png" alt="Analytics" loading="lazy" />
              <span>Analytics</span>
            </div>
            <div className="que-feature-illustration-card">
              <img src="/images/feature-embed.png" alt="Embed" loading="lazy" />
              <span>Embed Widget</span>
            </div>
            <div className="que-feature-illustration-card">
              <img src="/images/feature-multi-location.png" alt="Multi-location" loading="lazy" />
              <span>Multi-Location</span>
            </div>
            <div className="que-feature-illustration-card">
              <img src="/images/feature-partners.png" alt="Partners" loading="lazy" />
              <span>Partners</span>
            </div>
          </div>
        </Section>

        {/* 14 — FINAL CTA */}
        <section
          className="que-flagship__closing que-solutions-page__closing"
          aria-label="Find your QUE solution"
        >
          <div className="que-flagship__container que-flagship__closing-inner que-solutions-page__closing-inner">
            <p className="que-flagship__eyebrow">
              <span className="que-flagship__status-dot" aria-hidden="true" />
              THE NEXT STEP
            </p>
            <h2>
              Find the version of QUE{" "}
              <span className="que-flagship__hero-accent">that fits the way you work.</span>
            </h2>
            <p>
              Explore your workflow, see the product in context, and understand where QUE can take
              you. The solution page carries the deep detail — the conversation carries everything
              else.
            </p>
            <div className="que-solutions-page__closing-actions">
              <a
                className="que-flagship__primary-button"
                href="#operations"
                onClick={() =>
                  track("cta_click", { name: "explore_a_solution", page: "solutions_closing" })
                }
              >
                Explore a solution <ArrowRight size={16} strokeWidth={2.6} />
              </a>
              <Link
                className="que-flagship__secondary-button"
                to="/contact"
                onClick={() =>
                  track("cta_click", { name: "talk_to_que", page: "solutions_closing" })
                }
              >
                Talk to QUE
              </Link>
            </div>
          </div>
        </section>
      </main>

      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </section>
  );
}
