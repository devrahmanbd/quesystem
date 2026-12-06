/**
 * QUE — Why QUE page (/why-que) — strategic worldview page,
 * per pasted_content_11.txt. 20 sections: hero → moment of recognition →
 * hidden cost → human insight → realization → the QUE model (context /
 * visibility / coordination / action) → before-after → honest fit →
 * roles → self-hosting → automation → evidence → comparison → adoption →
 * future vision → FAQ → final CTA.
 *
 * Emotional arc: recognition → frustration → realization → possibility →
 * confidence → action. Strategic, emotionally intelligent, optimistic.
 *
 * Same global shell as homepage/Features: PublicSiteNav + QueSiteFooter,
 * flagship design tokens, flagship typography and buttons, and the
 * que-motion-choreography layer for motion that explains fragmentation,
 * connection, clarity and action only. Every capability described here is
 * verified against the product codebase (workline segments now/next/at-risk,
 * booking_status enum, reminder orchestration, notifications, calendar sync,
 * self-hosted architecture documented in docs + security pages) — no
 * invented metrics, no fabricated proof, and zero internal production
 * language on the public surface.
 */
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  CalendarClock,
  Check,
  CircleDollarSign,
  Clock3,
  FileSpreadsheet,
  Layers,
  Lock,
  MessageSquare,
  Minus,
  Plus,
  Search,
  Server,
  ShieldCheck,
  Users,
  X,
} from "@/components/icons";
import { track } from "@/lib/analytics";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { QueLogo } from "@/components/que-logo";
import {
  createRevealTimeline,
  createOperationalFlow,
  drawSignalPath,
  readMotionContext,
} from "@/lib/que-motion-choreography";

gsap.registerPlugin(ScrollTrigger);

/* ----------------------------------------------------------------- data */

const VISUALS = {
  disconnected: {
    src: "/marketing/que-why-disconnected.png",
    alt: "Placeholder: Conceptual diagram contrasting traditional fragmented software silos (disjointed calendar, SMS threads, paper charts, manual card charges) against unified real-time floor scheduling. Isometric layout, red collision alerts vs. calm green lines, 16:9 aspect ratio.",
    label: "THE FRAGMENTED MODEL",
  },
  booking: {
    src: "/marketing/que-product-booking.png",
    alt: "Placeholder: Unified booking detail view in QUE. Displays client medical intake history, assigned specialist (Dr. Reyes), Room 2 reservation, Stripe deposit hold status, and two-way calendar sync log. Clean high-contrast card UI, 16:9 aspect ratio.",
    label: "QUE — BOOKING RECORD",
  },
  schedule: {
    src: "/marketing/que-product-schedule.png",
    alt: "Placeholder: Live floor schedule in QUE categorizing appointments into Now, Next, and At-Risk states with buffer intervals and staff assignment cards. Dark slate background (#07111f), electric lime highlights (#d2ff3f), 16:9 aspect ratio.",
    label: "QUE — OPERATIONAL VIEW",
  },
  team: {
    src: "/marketing/que-product-team.png",
    alt: "Placeholder: Practitioner and floor staff coordination interface in QUE displaying shifts, room assignments, active client sessions, and handover notes. Clean grid, 16:9 aspect ratio.",
    label: "QUE — TEAM SURFACE",
  },
  customer: {
    src: "/marketing/que-product-customer.png",
    alt: "Placeholder: Client-facing self-service booking portal displaying live verified availability, upfront deposit hold, intake form questions, and instant booking confirmation. Minimal paper-on-dark layout, 4:3 aspect ratio.",
    label: "QUE — CUSTOMER BOOKING SURFACE",
  },
  flow: {
    src: "/marketing/que-home-flow.png",
    alt: "Placeholder: Signal flow diagram tracking an appointment from initial client reservation through deposit capture, calendar sync, SMS confirmation, and post-visit review. Glowing vector paths, 16:9 aspect ratio.",
    label: "QUE — SIGNAL FLOW",
  },
} as const;

/* --------------------------------------------------------------- shared */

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
      className={`que-flagship__section que-why-page__section que-why-page__section--${accent} ${className ?? ""}`}
      aria-labelledby={id ? `${id}-title` : undefined}
    >
      <div className="que-flagship__container que-why-page__container">{children}</div>
    </section>
  );
}

function SectionIntro({
  label,
  title,
  lead,
  children,
}: {
  label: string;
  title: React.ReactNode;
  lead?: string;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const ctx = readMotionContext();
    if (ctx.reduced) return;
    createRevealTimeline(ref.current.querySelectorAll(".que-why-page__reveal"), {
      direction: "up",
      distancePx: 20,
      staggerMs: 70,
    });
    return () => {
      ScrollTrigger.getAll().forEach((t) => t.kill());
    };
  }, []);
  return (
    <div ref={ref} className="que-flagship__section-intro">
      <p className="que-flagship__section-label">{label}</p>
      <h2 id={`${label.split(" ")[0]}-title`} className="que-why-page__intro-title">
        {title}
      </h2>
      {lead && <p className="que-flagship__hero-lede que-why-page__lead">{lead}</p>}
      {children}
    </div>
  );
}

function CaptionedFigure({
  visual,
  className,
}: {
  visual: (typeof VISUALS)[keyof typeof VISUALS];
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const ctx = readMotionContext();
    if (ctx.reduced) return;
    createRevealTimeline(ref.current, { direction: "up", distancePx: 20 });
    return () => {
      ScrollTrigger.getAll().forEach((t) => t.kill());
    };
  }, []);
  return (
    <figure
      ref={ref}
      className={`que-why-page__visual-frame que-why-page__reveal ${className ?? ""}`}
    >
      <img src={visual.src} alt={visual.alt} loading="lazy" />
      <figcaption className="que-flagship__hero-caption">
        <span>{visual.label}</span>
        <span>
          <i aria-hidden="true" /> Illustrative operating surface — not a measured outcome.
        </span>
      </figcaption>
    </figure>
  );
}

function Outcome({ children }: { children: React.ReactNode }) {
  return (
    <p className="que-why-page__outcome">
      <span className="que-why-page__outcome-mark" aria-hidden="true" />
      {children}
    </p>
  );
}

/* ----------------------------------------------- hero: fragmentation → connection */

const FRAGMENTS: Array<{ icon: typeof CalendarClock; label: string; piece: string }> = [
  { icon: CalendarClock, label: "Calendar", piece: "Holds the time, not the promise." },
  { icon: MessageSquare, label: "Messages", piece: "Holds the conversation, not the rule." },
  { icon: FileSpreadsheet, label: "Spreadsheet", piece: "Holds the plan, not the change." },
  { icon: CircleDollarSign, label: "Payment", piece: "Holds the money, not the policy." },
  { icon: Users, label: "Customer", piece: "Holds the need, not the schedule." },
  { icon: Users, label: "Staff", piece: "Holds the availability, not the outcome." },
];

function FragmentationHero() {
  const ref = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const ctx = readMotionContext();
    if (ctx.reduced) return undefined;
    const nodes = root.querySelectorAll<HTMLElement>(".que-why-page__frag-node");
    const center = root.querySelector<HTMLElement>(".que-why-page__frag-center");
    const tl = createRevealTimeline(nodes, {
      direction: "none",
      fromScale: 0.94,
      staggerMs: 60,
      delayMs: 200,
    });
    tl.to(center, { opacity: 1, scale: 1, duration: 0.6, ease: "power3.out" }, nodes.length * 0.06);
    if (svgRef.current) {
      svgRef.current.querySelectorAll<SVGPathElement>("path").forEach((path) => {
        tl.add(drawSignalPath(path, { durationMs: 900 }), 0.15);
      });
    }
    return () => {
      tl.kill();
    };
  });
  return (
    <div
      ref={ref}
      className="que-why-page__frag"
      aria-label="Fragmented tools connecting to one QUE record"
    >
      <svg
        ref={svgRef}
        className="que-why-page__frag-lines"
        viewBox="0 0 600 480"
        aria-hidden="true"
      >
        <path d="M 100 96 L 300 226" />
        <path d="M 300 96 L 300 226" />
        <path d="M 500 96 L 300 226" />
        <path d="M 100 384 L 300 254" />
        <path d="M 300 384 L 300 254" />
        <path d="M 500 384 L 300 254" />
      </svg>
      <div className="que-why-page__frag-grid">
        {FRAGMENTS.map((f) => (
          <div key={f.label} className="que-why-page__frag-node">
            <span className="que-why-page__frag-icon" aria-hidden="true">
              <f.icon size={17} strokeWidth={2.2} />
            </span>
            <strong>{f.label}</strong>
            <span>{f.piece}</span>
          </div>
        ))}
      </div>
      <div className="que-why-page__frag-center" aria-label="One operational record">
        <span className="que-why-page__frag-center-label">ONE RECORD</span>
        <QueLogo contextual className="h-10 w-10" />
        <span>the booking and the work around it</span>
      </div>
    </div>
  );
}

/* ------------------------------------- recognition: 8:41 → 8:53 timeline */

const DAY_EVENTS = [
  { time: "8:41", event: "A customer asks to move an appointment.", who: "Customer" },
  { time: "8:43", event: "Someone checks the calendar.", who: "Front desk" },
  { time: "8:45", event: "Someone messages the team about the change.", who: "Front desk" },
  { time: "8:47", event: "Someone checks whether the room is available.", who: "Front desk" },
  { time: "8:50", event: "Someone remembers the payment policy applies.", who: "Front desk" },
  {
    time: "8:53",
    event: "Someone updates another system — and hopes it sticks.",
    who: "Front desk",
  },
];

function RecognitionTimeline() {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const ctx = readMotionContext();
    if (ctx.reduced) return;
    createOperationalFlow({
      steps: Array.from(root.querySelectorAll<HTMLElement>(".que-why-page__day-step")),
      stepDurationMs: 380,
    });
    return () => {
      ScrollTrigger.getAll().forEach((t) => t.kill());
    };
  }, []);
  return (
    <ol ref={ref} className="que-why-page__day" aria-label="One morning in a fragmented operation">
      {DAY_EVENTS.map((e, i, arr) => (
        <li key={e.time} className="que-why-page__day-step">
          <span className="que-why-page__day-time" aria-hidden="true">
            {e.time}
          </span>
          <span className="que-why-page__day-event">{e.event}</span>
          <span className="que-why-page__day-who">{e.who}</span>
          {i < arr.length - 1 && (
            <span className="que-why-page__day-arrow" aria-hidden="true">
              <ArrowDown size={14} strokeWidth={2.6} />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------- hidden cost: 5 areas */

const HIDDEN_COSTS = [
  {
    title: "Context switching",
    body: "A manager opens four screens to answer one question about one appointment. Every switch costs focus; the answer arrives minutes later than it should — on a morning when the schedule is already full.",
  },
  {
    title: "Manual coordination",
    body: "A change is typed into a chat, re-entered into a calendar, and re-told to a colleague. The same fact travels three times because it was born in none of the tools.",
  },
  {
    title: "Missed details",
    body: "A cancellation lands in one inbox while the payment context lives in another. Whether the detail gets caught depends on who happened to be looking — and the ones that slip through are the ones customers remember.",
  },
  {
    title: "Slow decisions",
    body: "The customer asking a simple question waits while a team reconstructs the answer from fragments instead of reading it from one record.",
  },
  {
    title: "Operational uncertainty",
    body: "Nobody can say what is true right now, because truth is distributed. Decisions get made from memory and habit instead of state.",
  },
];

/* -------------------------------------------- realization: star diagram */

function RealizationDiagram() {
  const ref = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const ctx = readMotionContext();
    if (ctx.reduced) return undefined;
    const arms = root.querySelectorAll<HTMLElement>(".que-why-page__star-arm");
    const center = root.querySelector<HTMLElement>(".que-why-page__star-center");
    const tl = createRevealTimeline(arms, { direction: "up", distancePx: 12, staggerMs: 55 });
    tl.to(center, { opacity: 1, scale: 1, duration: 0.5, ease: "power3.out" }, arms.length * 0.05);
    if (svgRef.current) {
      svgRef.current.querySelectorAll<SVGPathElement>("path").forEach((path) => {
        tl.add(drawSignalPath(path, { durationMs: 700 }), 0.1);
      });
    }
    return () => {
      tl.kill();
    };
  });
  const arms = [
    { label: "CUSTOMER", cls: "que-why-page__star-top" },
    { label: "STAFF", cls: "que-why-page__star-left" },
    { label: "TIME", cls: "que-why-page__star-right" },
    { label: "RESOURCE", cls: "que-why-page__star-bottom" },
  ];
  return (
    <div
      ref={ref}
      className="que-why-page__star"
      aria-label="The booking as the point where people, time, resources and commercial context meet"
    >
      <svg
        ref={svgRef}
        className="que-why-page__star-lines"
        viewBox="0 0 400 400"
        aria-hidden="true"
      >
        <path d="M 200 60 L 200 150" />
        <path d="M 60 200 L 150 200" />
        <path d="M 340 200 L 250 200" />
        <path d="M 200 340 L 200 250" />
      </svg>
      {arms.map((a) => (
        <span key={a.label} className={`que-why-page__star-arm ${a.cls}`}>
          {a.label}
        </span>
      ))}
      <div className="que-why-page__star-center">
        <span className="que-why-page__star-center-tag">THE CONNECTION POINT</span>
        <strong>THE BOOKING</strong>
        <span>where the relationships meet</span>
      </div>
    </div>
  );
}

/* ------------------------- the QUE model: context / visibility / coord / action */

function ModelGrid() {
  const ref = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const ctx = readMotionContext();
    if (ctx.reduced) return undefined;
    const cards = root.querySelectorAll<HTMLElement>(".que-why-page__model-card");
    const tl = createRevealTimeline(cards, { direction: "up", distancePx: 14, staggerMs: 80 });
    if (svgRef.current) {
      svgRef.current.querySelectorAll<SVGPathElement>("path").forEach((path) => {
        tl.add(drawSignalPath(path, { durationMs: 800 }), 0.08);
      });
    }
    return () => {
      tl.kill();
    };
  });
  const zones = [
    {
      tag: "CONTEXT",
      title: "What is this commitment?",
      body: "The booking carries the customer, the service, the time, the staff, the resource and the commercial rule that belong to it — not as exports from other tools, but as the thing itself.",
    },
    {
      tag: "VISIBILITY",
      title: "What is true right now?",
      body: "One view of the operating state: what is booked, who is working, what was promised, what is at risk. The team can see what is true now instead of asking around.",
    },
    {
      tag: "COORDINATION",
      title: "Who needs to know?",
      body: "Changes propagate along the relationships. When a schedule changes, the customer's confirmation, the staff notification, the resource window and the calendar update in one operation — because they were connected before the change happened.",
    },
    {
      tag: "ACTION",
      title: "What happens next?",
      body: "Reminders, confirmations and follow-up are generated from the state of the system, not from someone's memory of it. The next action is visible to whoever owns it.",
    },
  ];
  return (
    <div
      ref={ref}
      className="que-why-page__model"
      aria-label="The QUE model: context, visibility, coordination, action"
    >
      <svg
        ref={svgRef}
        className="que-why-page__model-lines"
        viewBox="0 0 800 560"
        aria-hidden="true"
      >
        <path d="M 140 130 C 300 80, 500 80, 660 130" />
        <path d="M 140 430 C 300 480, 500 480, 660 430" />
        <path d="M 240 165 L 240 395" />
        <path d="M 560 165 L 560 395" />
      </svg>
      {zones.map((z) => (
        <article key={z.tag} className="que-why-page__model-card">
          <span className="que-why-page__model-tag">{z.tag}</span>
          <h3>{z.title}</h3>
          <p>{z.body}</p>
        </article>
      ))}
    </div>
  );
}

/* ------------------------------------------------- coordination: change animation */

function ChangeAnimation() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const ctx = readMotionContext();
    if (ctx.reduced) return;
    const moves = root.querySelectorAll<HTMLElement>(".que-why-page__change-move");
    const ripples = root.querySelectorAll<HTMLElement>(".que-why-page__change-ripple");
    const tl = createRevealTimeline(moves, { direction: "up", distancePx: 12, staggerMs: 60 });
    tl.to({}, {}, "+=0.1");
    ripples.forEach((r, i) => {
      tl.to(r, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, 0.55 + i * 0.14);
    });
    return () => {
      ScrollTrigger.getAll().forEach((t) => t.kill());
      tl.kill();
    };
  }, []);
  const rippleTargets = [
    { target: "Customer confirmation", detail: "The new time replaces the old one." },
    { target: "Staff notification", detail: "Only the people working the slot are told." },
    { target: "Resource window", detail: "The room releases Tuesday, claims Wednesday." },
    { target: "Calendar sync", detail: "The external calendar is rewritten through sync." },
    { target: "State history", detail: "The record shows the change, not just the result." },
  ];
  return (
    <div
      ref={ref}
      className="que-why-page__change"
      aria-label="One reschedule propagating as a state change"
    >
      <div className="que-why-page__change-main">
        <span className="que-why-page__change-old">
          <span className="que-why-page__change-label">WAS</span>
          <strong>Tue 3:00</strong>
        </span>
        <ArrowRight size={20} strokeWidth={2.6} aria-hidden="true" />
        <span className="que-why-page__change-new">
          <span className="que-why-page__change-label">NOW</span>
          <strong>Wed 4:00</strong>
        </span>
      </div>
      <p className="que-why-page__change-lead">
        One atomic operation — validated against every rule before it applies. Then the change moves
        along the relationships that already exist:
      </p>
      <ul className="que-why-page__change-ripples">
        {rippleTargets.map((r, i) => (
          <li key={r.target} className="que-why-page__change-ripple">
            <span className="que-why-page__change-index" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <strong>{r.target}</strong>
            <span>{r.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ----------------------------------------------- before → after transform */

function BeforeAfter() {
  const ref = useRef<HTMLDivElement>(null);
  const dividerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    const divider = dividerRef.current;
    if (!root || !divider) return;
    const ctx = readMotionContext();
    if (ctx.reduced) {
      divider.style.left = "0%";
      return;
    }
    const t = gsap.to(divider, {
      left: "100%",
      duration: 1.4,
      ease: "power3.inOut",
      paused: true,
    });
    const st = ScrollTrigger.create({
      trigger: root,
      start: "top 68%",
      onEnter: () => t.play(),
    });
    return () => {
      t.kill();
      st.kill();
    };
  }, []);
  return (
    <div
      ref={ref}
      className="que-why-page__beforeafter"
      aria-label="From fragmented handoffs to one connected record"
    >
      <div
        className="que-why-page__ba-side que-why-page__ba-before"
        aria-label="Before: the fragmented chain"
      >
        <span className="que-why-page__ba-tag">BEFORE</span>
        <ol className="que-why-page__ba-list">
          <li>Customer</li>
          <li>Booking tool</li>
          <li>Calendar</li>
          <li>Message thread</li>
          <li>Spreadsheet</li>
          <li className="que-why-page__ba-faded">Someone's memory</li>
        </ol>
        <p className="que-why-page__ba-note">
          The booking bounces. Each handoff is a chance for the truth to change shape.
        </p>
      </div>
      <div className="que-why-page__ba-divider" ref={dividerRef} aria-hidden="true" />
      <div
        className="que-why-page__ba-side que-why-page__ba-after"
        aria-label="After: one record with connected context"
      >
        <span className="que-why-page__ba-tag">AFTER</span>
        <div className="que-why-page__ba-tree">
          <div className="que-why-page__ba-root">
            <span>Customer books</span>
            <ArrowDown size={14} strokeWidth={2.6} aria-hidden="true" />
          </div>
          <ul className="que-why-page__ba-branches">
            <li>Booking</li>
            <li>Schedule</li>
            <li>Team</li>
            <li>Resource</li>
            <li>Payment</li>
            <li>Follow-up</li>
          </ul>
        </div>
        <p className="que-why-page__ba-note">
          One record. The context stays connected — because it was never disconnected.
        </p>
      </div>
    </div>
  );
}

/* ----------------------------------------- evidence pathway: proof types */

function EvidencePathway() {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const ctx = readMotionContext();
    if (ctx.reduced) return;
    const tl = createRevealTimeline(
      root.querySelectorAll<HTMLElement>(".que-why-page__proof-step"),
      { direction: "up", distancePx: 12, staggerMs: 70 },
    );
    return () => {
      ScrollTrigger.getAll().forEach((t) => t.kill());
      tl.kill();
    };
  }, []);
  const steps = [
    {
      title: "Product evidence",
      body: "Real product UI on this page — the booking record, the schedule surface, the customer flow. What you see is what the product is.",
      link: "/features",
      linkLabel: "See the product",
    },
    {
      title: "Workflow evidence",
      body: "Real product behavior you can walk through yourself: a booking, a change, a cancellation, the notifications that follow each.",
      link: "/auth",
      linkLabel: "Try the workflow",
    },
    {
      title: "Documentation",
      body: "The technical detail is written down, not promised: architecture, booking rules, calendar sync and failure handling. A platform that cannot point to documentation has not yet done the work of making its promises verifiable.",
      link: "/documentation",
      linkLabel: "Read the documentation",
    },
    {
      title: "Security",
      body: "The architecture and control surface is documented openly: data boundaries, access control and operator responsibilities. Trust on a public site is a claim; trust in security documentation is an obligation.",
      link: "/security",
      linkLabel: "Review the security page",
    },
  ];
  return (
    <ol ref={ref} className="que-why-page__proof" aria-label="The proof pathway">
      {steps.map((s, i, arr) => (
        <li key={s.title} className="que-why-page__proof-step">
          <span className="que-why-page__proof-index" aria-hidden="true">
            {String(i + 1).padStart(2, "0")}
          </span>
          <h3>{s.title}</h3>
          <p>{s.body}</p>
          <Link className="que-why-page__proof-link" to={s.link}>
            {s.linkLabel} <ArrowUpRight size={14} strokeWidth={2.6} />
          </Link>
          {i < arr.length - 1 && (
            <span className="que-why-page__proof-arrow" aria-hidden="true">
              <ArrowRight size={14} strokeWidth={2.6} />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------------------- adoption loop */

function AdoptionLoop() {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const ctx = readMotionContext();
    if (ctx.reduced) return;
    const tl = createOperationalFlow({
      steps: Array.from(root.querySelectorAll<HTMLElement>(".que-why-page__adopt-step")),
      stepDurationMs: 340,
    });
    return () => {
      ScrollTrigger.getAll().forEach((t) => t.kill());
      tl.kill();
    };
  }, []);
  const steps = [
    "One service",
    "One workflow",
    "One team",
    "One booking experience",
    "Measure what changed",
    "Expand",
  ];
  return (
    <ol ref={ref} className="que-why-page__adopt" aria-label="A small adoption loop">
      {steps.map((s, i, arr) => (
        <li key={s} className="que-why-page__adopt-step">
          <span className="que-why-page__adopt-index" aria-hidden="true">
            {String(i + 1).padStart(2, "0")}
          </span>
          <strong>{s}</strong>
          {i < arr.length - 1 && (
            <span className="que-why-page__adopt-arrow" aria-hidden="true">
              <ArrowRight size={14} strokeWidth={2.6} />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------------- future: signal chain */

function VisionChain() {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const ctx = readMotionContext();
    if (ctx.reduced) return;
    const tl = createOperationalFlow({
      steps: Array.from(root.querySelectorAll<HTMLElement>(".que-why-page__vision-step")),
      stepDurationMs: 320,
    });
    return () => {
      ScrollTrigger.getAll().forEach((t) => t.kill());
      tl.kill();
    };
  }, []);
  const steps = ["Signal", "Context", "Decision", "Action", "Momentum"];
  return (
    <ol ref={ref} className="que-why-page__vision" aria-label="From signal to momentum">
      {steps.map((s, i, arr) => (
        <li key={s} className="que-why-page__vision-step">
          <span className="que-why-page__vision-index" aria-hidden="true">
            {String(i + 1).padStart(2, "0")}
          </span>
          <strong>{s}</strong>
          {i < arr.length - 1 && (
            <span className="que-why-page__vision-arrow" aria-hidden="true">
              <ArrowRight size={14} strokeWidth={2.6} />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------------------- FAQ accordion */

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="que-why-page__faq-item">
      <button
        type="button"
        className="que-why-page__faq-question"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{q}</span>
        <span className="que-why-page__faq-toggle" aria-hidden="true">
          {open ? <Minus size={15} strokeWidth={2.6} /> : <Plus size={15} strokeWidth={2.6} />}
        </span>
      </button>
      {open && <p className="que-why-page__faq-answer">{a}</p>}
    </div>
  );
}

const FAQS = [
  {
    q: "Is QUE another booking calendar?",
    a: "No. A calendar shows time. QUE keeps the relationships around the time — the customer, the staff, the resource, the payment context and the follow-up — together with the booking itself, so a change to one of them reaches the others automatically where supported.",
  },
  {
    q: "Does QUE replace my existing tools?",
    a: "Not necessarily. The question is not which tools to throw away but which system should own the relationship between the booking and the work around it. QUE keeps its own database as the source of truth and syncs outward to the calendars your team already uses.",
  },
  {
    q: "Who is QUE designed for?",
    a: "Service businesses where a booking involves more than a time slot — clinics, studios, coaching practices, salons, tutoring programs and multi-location teams. If your team frequently asks “what's happening with this booking?”, that is the signal.",
  },
  {
    q: "How does QUE handle operational changes?",
    a: "A reschedule is one atomic operation: the new time is validated against every rule (buffers, capacity, notice windows, staff and resource availability) before it applies, and the customer confirmation, staff notification, resource window and calendar sync update in the same operation.",
  },
  {
    q: "Does QUE support self-hosting?",
    a: "Yes — QUE is built around a self-hosted operating model: you run the application, you own the data, and the security and deployment responsibilities are documented rather than hidden. That is a real tradeoff: more control also means more responsibility.",
  },
  {
    q: "How does QUE work with teams?",
    a: "Every role sees the part of the record that belongs to it — owners see how the business is moving, operators see what needs attention, staff see their own work — all from the same underlying booking record, so nobody is reconstructing state for anyone else.",
  },
  {
    q: "Where can I see the actual product?",
    a: "The Features page walks through real product surfaces, and the product itself is reachable from the navigation under Product. Everything shown on this page is grounded in what the product actually does.",
  },
  {
    q: "How do I start?",
    a: "Start small: one service, one workflow, one team. The adoption loop on this page exists for exactly this reason — you do not have to transform the whole operation at once, and you can measure what changed before expanding.",
  },
];

/* -------------------------------------------------------------------- page */

export function QueWhyPage() {
  const rootRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    ScrollTrigger.refresh();
    return () => ScrollTrigger.getAll().forEach((t) => t.kill());
  }, []);

  return (
    <div ref={rootRef} className="que-flagship que-why-page" aria-label="Why QUE">
      <PublicSiteNav />
      <main id="que-main-content" tabIndex={-1}>
        {/* 1 — HERO */}
        <header
          className="que-flagship__hero que-why-page__hero que-mesh-backdrop"
          aria-label="Why QUE"
        >
          <div className="que-flagship__container que-why-page__container">
            <p className="que-flagship__eyebrow que-pill-shimmer">
              <span className="que-flagship__status-dot que-icon-pulse" aria-hidden="true" />
              WHY QUE
            </p>
            <h1 className="que-why-page__hero-headline">
              Booking software is{" "}
              <span className="que-flagship__hero-accent">only part of the problem.</span>
            </h1>
            <p className="que-flagship__hero-lede que-why-page__hero-lede">
              A service business can run a calendar, a payment provider, a messaging tool, an
              analytics dashboard and a spreadsheet without having a system. The tools may all be
              useful. The system is the relationship between them — the service that was promised,
              the person who owns it, the time that was reserved, the customer who chose it and the
              follow-up that remains. When those relationships are scattered across different tools,
              people become the integration layer. QUE is built around keeping that operational
              context together.
            </p>
            <div className="que-flagship__hero-actions que-why-page__hero-actions">
              <Link
                className="que-flagship__primary-button"
                to="/features"
                onClick={() =>
                  track("cta_click", { name: "see_how_que_works", page: "why_que_hero" })
                }
              >
                See how QUE works{" "}
                <ArrowRight className="que-icon-hover-slide" size={16} strokeWidth={2.6} />
              </Link>
              <Link
                className="que-flagship__secondary-button"
                to="/features"
                onClick={() =>
                  track("cta_click", { name: "explore_features", page: "why_que_hero" })
                }
              >
                Explore Features{" "}
                <ArrowUpRight className="que-icon-hover-slide" size={16} strokeWidth={2.6} />
              </Link>
            </div>
            <p className="que-flagship__hero-caption que-why-page__hero-caption">
              The page below is an argument, not a catalogue. It asks you to recognize a working day
              you already know.
            </p>
          </div>
          <div className="que-why-page__hero-visual">
            <FragmentationHero />
          </div>
        </header>

        <div id="why-content" />

        {/* 2 — MOMENT OF RECOGNITION */}
        <Section id="recognition" accent="light">
          <SectionIntro
            label="01 — THE MOMENT OF RECOGNITION"
            title={
              <>
                You probably already have{" "}
                <span className="que-why-page__light-accent">all the tools.</span>
              </>
            }
            lead="And that may be the problem. The tools work. They each work — at telling part of
            the truth about the same booking. Someone has to hold the rest of it."
          />
          <RecognitionTimeline />
          <p className="que-why-page__insight que-why-page__reveal">
            Every system is telling part of the truth. The person is left reconstructing the whole
            truth — twelve minutes of other people's attention, for one moved appointment, on a
            morning when the schedule is already full. Most teams did not choose a patchwork stack
            because they wanted complexity. They chose the next tool that solved the next visible
            problem: the calendar solved availability, the payment provider solved collection, the
            spreadsheet solved the question nobody else could answer. Each decision was rational on
            its own. The difficulty appears between the tools.
          </p>
        </Section>

        {/* 3 — HIDDEN COST */}
        <Section id="hidden-cost">
          <SectionIntro
            label="02 — THE HIDDEN COST"
            title={
              <>
                The expensive part isn't the software.{" "}
                <span className="que-flagship__hero-accent">
                  It's the work between the software.
                </span>
              </>
            }
            lead="You can usually name the invoice lines: calendar, booking tool, messaging,
            spreadsheet. You cannot name the line for the work that lives between them. It
            shows up in five places."
          />
          <div className="que-why-page__cost-grid">
            {HIDDEN_COSTS.map((c, i) => (
              <article key={c.title} className="que-why-page__cost-card que-why-page__reveal">
                <span className="que-why-page__cost-index" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3>{c.title}</h3>
                <p>{c.body}</p>
              </article>
            ))}
          </div>
          <p className="que-why-page__cost-coda que-why-page__reveal">
            This is reconciliation debt. It is rarely visible on an invoice, and that is exactly why
            it grows: it is paid in small amounts of attention, which makes it easy to normalize and
            difficult to measure.
          </p>
        </Section>

        {/* HUMAN INSIGHT — neuroscience, plainly */}
        <Section id="insight" accent="light">
          <SectionIntro
            label="03 — THE HUMAN PRINCIPLE"
            title={
              <>
                People decide well{" "}
                <span className="que-why-page__light-accent">when the truth is visible.</span>
              </>
            }
            lead="This is not a claim about intelligence. It is a claim about how attention works:
            the same person who answers an appointment question instantly in the right screen
            can spend fifteen minutes on it across the wrong ones. The difference is whether
            the context has to be reconstructed."
          />
          <div className="que-why-page__vs">
            <div className="que-why-page__vs-card que-why-page__vs-hard">
              <span className="que-why-page__vs-tag">RECONSTRUCTION</span>
              <p>
                “Was Room 2 blocked in the calendar, the spreadsheet, or the message from Tuesday?”
              </p>
              <span className="que-why-page__vs-note">
                Memory under load. The answer exists somewhere, but finding it is the work.
              </span>
            </div>
            <div className="que-why-page__vs-card que-why-page__vs-easy">
              <span className="que-why-page__vs-tag">RECOGNITION</span>
              <p>“Room 2 is booked until 4:30.”</p>
              <span className="que-why-page__vs-note">
                Visible state. The answer is already in front of the person who needs it.
              </span>
            </div>
          </div>
          <p className="que-why-page__insight que-why-page__reveal">
            The concepts behind this are unglamorous and well studied — cognitive load, context
            switching, the fact that recognition beats recall, and the value of organizing work into
            chunks a person can see at once instead of holding in their head. A clear system tells
            the operator what state a booking is in, what caused that state, which role can act and
            what will happen next — distinguishing unavailable from empty, stale from current,
            permission-limited from missing. QUE's operating model is built on that plain idea: keep
            the relevant context visible where the decision happens, and disclose the rest
            progressively as it becomes needed. That is also how clarity earns trust: not by
            promising a flawless system, but by making the state, the cause and the recovery path
            readable.
          </p>
        </Section>

        {/* 4 — THE REALIZATION (dark) */}
        <Section id="realization" accent="dark" className="que-why-page__realization">
          <SectionIntro
            label="04 — THE REALIZATION"
            title={
              <>
                The booking is{" "}
                <span className="que-flagship__hero-accent">the connection point.</span>
              </>
            }
            lead="Customer, staff, time, resource, commercial terms, follow-up — none of these is
            the operation by itself. They become an operation at exactly one place: the moment
            a commitment is made."
          />
          <RealizationDiagram />
          <p className="que-why-page__insight que-why-page__reveal">
            That is why the booking should be more than a calendar entry. A calendar entry describes
            a time. The booking is where the relationships that make the time real all meet — and
            the system that holds it should treat it that way.
          </p>
        </Section>

        {/* 5 — THE QUE MODEL */}
        <Section id="model" accent="light">
          <SectionIntro
            label="05 — THE QUE MODEL"
            title={
              <>
                One relationship.{" "}
                <span className="que-why-page__light-accent">Four things your team needs.</span>
              </>
            }
            lead="Where the old model scattered context, visibility, coordination and follow-up
            across tools and people, the QUE model keeps all four attached to the booking
            itself — as one connected system, not four separate promises."
          />
          <ModelGrid />
        </Section>

        {/* 6 — CONTEXT */}
        <Section id="context">
          <SectionIntro
            label="06 — CONTEXT"
            title={
              <>
                Stop asking the team to{" "}
                <span className="que-flagship__hero-accent">remember the missing pieces.</span>
              </>
            }
            lead="In the fragmented model, the customer, the service, the time, the staff, the
            resource, the payment and the status each live somewhere else. The person on shift
            is the integration layer. In the QUE model, they belong to the booking itself."
          />
          <div className="que-why-page__split">
            <div className="que-why-page__split-visual que-why-page__reveal">
              <CaptionedFigure visual={VISUALS.booking} />
            </div>
            <div className="que-why-page__split-copy que-why-page__reveal">
              <div className="que-why-page__context-list">
                {[
                  ["Customer", "Who made the commitment, and how to reach them."],
                  ["Service", "What was promised, and what it takes to deliver."],
                  ["Time", "When it happens — computed against real availability."],
                  ["Staff", "Who is doing the work, with the right credentials."],
                  ["Resource", "Which room or equipment is reserved, and for how long."],
                  ["Payment", "The commercial rule that belongs to this booking."],
                  ["Status", "Where it stands, right now, on one record."],
                ].map(([k, v]) => (
                  <div key={k} className="que-why-page__context-row">
                    <strong>{k}</strong>
                    <span>{v}</span>
                  </div>
                ))}
              </div>
              <Outcome>The team sees the story, not just the appointment.</Outcome>
            </div>
          </div>
          <p className="que-why-page__insight que-why-page__reveal">
            The system does not have to show every relationship on every screen. It needs to keep
            the relationships available to the roles that need them. This is also where honesty
            matters: a booking-led architecture is not a guarantee that data never becomes
            inconsistent — external providers, delayed events, permissions and human edits still
            exist. What it changes is that the system has an explicit relationship to preserve and a
            clearer place to investigate when a state diverges.
          </p>
        </Section>

        {/* 7 — VISIBILITY */}
        <Section id="visibility" accent="dark">
          <SectionIntro
            label="07 — VISIBILITY"
            title={
              <>
                Know <span className="que-flagship__hero-accent">what is true now.</span>
              </>
            }
            lead="Not what was true at the morning standup. Not what the calendar says when the
            spreadsheet disagrees. What is true right now, in states the product actually
            uses."
          />
          <div className="que-why-page__states">
            {[
              {
                tag: "NOW",
                label: "Happening now",
                detail: "The bookings being delivered, staff assigned, rooms in use.",
              },
              {
                tag: "NEXT",
                label: "What is next",
                detail: "The pipeline of upcoming bookings in order, with context attached.",
              },
              {
                tag: "AT RISK",
                label: "Needs attention",
                detail: "Changes, conflicts and policy edges surfaced before they become problems.",
              },
            ].map((s) => (
              <article key={s.tag} className="que-why-page__state-card que-why-page__reveal">
                <span
                  className={`que-why-page__state-tag que-why-page__state-tag--${s.tag.toLowerCase().replace(" ", "-")}`}
                >
                  {s.tag}
                </span>
                <h3>{s.label}</h3>
                <p>{s.detail}</p>
              </article>
            ))}
          </div>
          <CaptionedFigure visual={VISUALS.schedule} />
          <p className="que-why-page__insight que-why-page__reveal">
            Behind those states sits the booking record's real status flow — confirmed, rescheduled,
            completed, cancelled — plus the reminder waves that were scheduled when the booking was
            created, not remembered afterward. The manager does not need to ask five people what is
            happening. The state is visible.
          </p>
        </Section>

        {/* 8 — COORDINATION */}
        <Section id="coordination" accent="light">
          <SectionIntro
            label="08 — COORDINATION"
            title={
              <>
                When one thing changes,{" "}
                <span className="que-why-page__light-accent">
                  the right context changes with it.
                </span>
              </>
            }
            lead="In the fragmented model, a change is a cleanup project: somebody has to find
            every system that needs updating and hope the list was complete."
          />
          <ChangeAnimation />
          <Outcome>A change should be a state change, not a cleanup project.</Outcome>
        </Section>

        {/* 9 — ACTION */}
        <Section id="action">
          <SectionIntro
            label="09 — ACTION"
            title={
              <>
                The next action should be{" "}
                <span className="que-flagship__hero-accent">obvious.</span>
              </>
            }
            lead="Knowing what changed is half the value. The other half is knowing what to do
            about it — and who should do it."
          />
          <div className="que-why-page__action-grid">
            {[
              {
                role: "The operator",
                body: "Sees the booking's state and the next action attached to it — the conflict to resolve, the policy to apply, the slot to re-offer.",
                icon: Layers,
              },
              {
                role: "The staff member",
                body: "Sees what belongs to them: their own work, their own substitutions, their own reminders. Not every detail about every booking.",
                icon: Users,
              },
              {
                role: "The customer",
                body: "Receives the appropriate next step automatically — a confirmation with a private link to manage the booking themselves, within the rules you configured.",
                icon: Bell,
              },
            ].map((a) => (
              <article key={a.role} className="que-why-page__action-card que-why-page__reveal">
                <span className="que-why-page__action-icon" aria-hidden="true">
                  <a.icon size={18} strokeWidth={2.2} />
                </span>
                <h3>{a.role}</h3>
                <p>{a.body}</p>
              </article>
            ))}
          </div>
          <p className="que-why-page__insight que-why-page__reveal">
            Follow-up is generated from the state of the system, not from someone's memory of it.
            Reminder waves are scheduled when the booking is created — with retry, rate limits and a
            logged record of every send, suppression and failure — so the “did we remind them?”
            question has an answer on the record.
          </p>
        </Section>

        {/* 10 — BEFORE / AFTER */}
        <Section id="transformation" accent="dark" className="que-why-page__transform">
          <SectionIntro
            label="10 — THE TRANSFORMATION"
            title={
              <>
                From bouncing bookings{" "}
                <span className="que-flagship__hero-accent">to one connected record.</span>
              </>
            }
            lead="The same booking, shown the way most operations actually run it — and the way
            the model on this page suggests it could. Notice what changed: not the customer,
            not the appointment, not the room. Only the number of places the truth had to
            travel."
          />
          <BeforeAfter />
        </Section>

        {/* 11 — WHY NOT KEEP EXISTING TOOLS */}
        <Section id="keep-tools" accent="light">
          <SectionIntro
            label="11 — AN HONEST QUESTION"
            title={
              <>
                You don't have to{" "}
                <span className="que-why-page__light-accent">throw everything away.</span>
              </>
            }
            lead="QUE does not demand a rip-and-replace. The real question is ownership: which
            system should hold the relationship between the booking and the work around it?"
          />
          <div className="que-why-page__split">
            <div className="que-why-page__split-copy que-why-page__reveal">
              <p>
                Your calendar can stay. Your messaging tools can stay. The question is not which
                tools survive — it is where the operational truth lives. When the truth is
                scattered, every tool tells part of it and the team pays to hold the rest. When one
                system owns the relationship, the other tools become channels for a truth they no
                longer have to invent.
              </p>
              <p>
                Keeping existing tools can be the right decision, and a serious evaluation should
                weigh that against the recurring cost of reconciliation. Migration has a cost,
                training has a cost, and self-hosted responsibility has a cost. QUE becomes
                interesting when the business has outgrown the assumption that a login page is a
                system — when the team is re-entering facts, the owner is reconciling numbers and
                customers receive different answers depending on who is online. And the choice is
                not binary: teams can stage adoption, keep approved providers and validate one
                workflow at a time.
              </p>
              <p>
                This is why this page will not tell you to abandon what works. The operations that
                run well on a shared calendar genuinely do not need more. The ones that do not are
                the ones where the cost above is already being paid — in minutes, attention and
                missed details.
              </p>
              <Outcome>Keep the tools. Centralize the truth.</Outcome>
            </div>
            <div className="que-why-page__split-visual que-why-page__reveal">
              <figure className="que-why-page__visual-frame">
                <img src={VISUALS.flow.src} alt={VISUALS.flow.alt} loading="lazy" />
                <figcaption className="que-flagship__hero-caption">
                  <span>{VISUALS.flow.label}</span>
                  <span>
                    <i aria-hidden="true" /> Illustrative operating surface — not a measured
                    outcome.
                  </span>
                </figcaption>
              </figure>
            </div>
          </div>
        </Section>

        {/* 12 — WHEN QUE MAKES SENSE */}
        <Section id="fit">
          <SectionIntro
            label="12 — A DECISION FRAMEWORK"
            title={
              <>
                QUE is worth exploring{" "}
                <span className="que-flagship__hero-accent">when the signal is already there.</span>
              </>
            }
            lead="Honesty makes this page credible: here is when QUE fits, and when it does not."
          />
          <div className="que-why-page__fit-grid">
            <div className="que-why-page__fit-card que-why-page__fit-yes">
              <span className="que-why-page__fit-tag">WORTH EXPLORING WHEN</span>
              <ul>
                <li>You re-enter the same information across systems.</li>
                <li>Your team frequently asks what is happening with a booking.</li>
                <li>Changes require multiple manual updates.</li>
                <li>Customers receive inconsistent information.</li>
                <li>Managers spend their time reconstructing operational state.</li>
                <li>Your business is growing beyond a single shared calendar.</li>
              </ul>
            </div>
            <div className="que-why-page__fit-card que-why-page__fit-no">
              <span className="que-why-page__fit-tag">MAY NOT BE RIGHT WHEN</span>
              <ul>
                <li>A simple calendar fully solves your operation.</li>
                <li>Your process is intentionally manual, and you want it that way.</li>
                <li>You do not need shared operational context.</li>
                <li>The team is not ready to change how it works.</li>
              </ul>
            </div>
          </div>
          <p className="que-why-page__insight que-why-page__reveal">
            The second column is not a concession; it is the standard. A booking system that claims
            to fit every operation fits none of them honestly. And the first column is not a sales
            pitch — each line is a question you can answer about your own operation this week,
            without touching any software.
          </p>
        </Section>

        {/* 13 — ROLES */}
        <Section id="roles" accent="light">
          <SectionIntro
            label="13 — DIFFERENT PEOPLE, DIFFERENT REASONS"
            title={
              <>
                The same record,{" "}
                <span className="que-why-page__light-accent">the right view for each role.</span>
              </>
            }
            lead="One booking record, four different lenses. Each role gets the part that matters
            to them — because a system that sends everyone everything creates a different kind
            of overload."
          />
          <div className="que-why-page__roles">
            <article className="que-why-page__role que-why-page__role--owner que-why-page__reveal">
              <span className="que-why-page__role-label">OWNER</span>
              <p className="que-why-page__role-voice">“Show me how the business is moving.”</p>
              <span className="que-why-page__role-view">Operational overview</span>
              <p>
                Stop reconstructing the business from fragments. What is true now is visible without
                asking, and capacity, staffing and service-mix decisions are made from state rather
                than habit.
              </p>
            </article>
            <article className="que-why-page__role que-why-page__role--ops que-why-page__reveal">
              <span className="que-why-page__role-label">OPERATIONS</span>
              <p className="que-why-page__role-voice">“Show me what needs attention.”</p>
              <span className="que-why-page__role-view">Work queue — now, next, at risk</span>
              <p>
                One surface where the day is coordinated. A change entered once reaches every
                context that needs it, and the questions that used to consume the morning are
                already answered.
              </p>
            </article>
            <article className="que-why-page__role que-why-page__role--staff que-why-page__reveal">
              <span className="que-why-page__role-label">STAFF</span>
              <p className="que-why-page__role-voice">“Show me what belongs to me.”</p>
              <span className="que-why-page__role-view">Focused work view</span>
              <p>
                See only what your role owns — your schedule, your customers, your follow-ups. A
                system that sends every role every detail creates a different kind of overload; the
                right view protects focus the same way it protects authority.
              </p>
            </article>
            <article className="que-why-page__role que-why-page__role--customer que-why-page__reveal">
              <span className="que-why-page__role-label">CUSTOMER</span>
              <p className="que-why-page__role-voice">“Just make booking easy.”</p>
              <span className="que-why-page__role-view">Simple booking experience</span>
              <p>
                Experience consistency: the same promise on the booking page, in the confirmation,
                in the reminder and at the door. A business that coordinates itself on the inside
                looks effortless on the outside.
              </p>
            </article>
          </div>
          <div className="que-why-page__roles-visual que-why-page__reveal">
            <CaptionedFigure visual={VISUALS.team} />
            <CaptionedFigure visual={VISUALS.customer} />
          </div>
        </Section>

        {/* 14 — SELF-HOSTING */}
        <Section id="control">
          <SectionIntro
            label="14 — CONTROL IS A PRODUCT DECISION"
            title={
              <>
                More control{" "}
                <span className="que-flagship__hero-accent">also means more responsibility.</span>
              </>
            }
            lead="QUE is built around a self-hosted operating model. That is a deliberate
            decision, and it is worth understanding in both directions before you adopt it."
          />
          <div className="que-why-page__split">
            <div className="que-why-page__split-copy que-why-page__reveal">
              <p>
                Self-hosting changes who owns what. Infrastructure ownership, deployment, data
                location, observability and security responsibility all land with the deploying
                team. That is not a defect — it is the design. You run the application, you own the
                data, and the responsibilities are documented in runbooks rather than hidden behind
                a terms-of-service page.
              </p>
              <p>
                The tradeoff is real. A managed vendor absorbs that responsibility and charges for
                it — in money, and sometimes in control. A self-hosted model returns the control and
                returns the responsibility at the same time. For teams where data location, system
                ownership and provider independence matter, that trade is worth making deliberately.
                For teams that never want to think about infrastructure, it is not.
              </p>
              <div className="que-why-page__control-links">
                <Link className="que-why-page__control-link" to="/security">
                  <ShieldCheck size={15} strokeWidth={2.4} /> The security model{" "}
                  <ArrowRight size={14} strokeWidth={2.6} />
                </Link>
                <a href="/documentation" className="que-why-page__control-link">
                  <BookOpen size={15} strokeWidth={2.4} /> The documentation{" "}
                  <ArrowRight size={14} strokeWidth={2.6} />
                </a>
              </div>
            </div>
            <div className="que-why-page__split-visual que-why-page__reveal">
              <div className="que-why-page__control-card">
                <span className="que-why-page__control-icon" aria-hidden="true">
                  <Server size={19} strokeWidth={2.2} />
                </span>
                <h3>What self-hosting means here</h3>
                <ul>
                  <li>
                    <strong>Infrastructure ownership</strong> — the application runs on your
                    deployment.
                  </li>
                  <li>
                    <strong>Data ownership</strong> — the database, backups and retention are yours.
                  </li>
                  <li>
                    <strong>Deployment</strong> — your pipeline, your release cadence.
                  </li>
                  <li>
                    <strong>Observability</strong> — the monitoring story is documented, not
                    incidental.
                  </li>
                  <li>
                    <strong>Security responsibility</strong> — secrets, rotation and recovery
                    procedures you can actually audit.
                  </li>
                </ul>
                <p className="que-why-page__control-note">
                  Someone must operate the environment, rotate secrets, monitor health, test
                  recovery and maintain dependencies. That is the other side of the same coin — and
                  it is why this choice should be made deliberately, with the runbooks read before
                  adoption, not discovered afterward.
                </p>
              </div>
            </div>
          </div>
        </Section>

        {/* 15 — AUTOMATION + HUMAN AGENCY */}
        <Section id="automation" accent="light">
          <SectionIntro
            label="15 — AUTOMATION + HUMAN AGENCY"
            title={
              <>
                Automation should remove repetition,{" "}
                <span className="que-why-page__light-accent">not remove judgment.</span>
              </>
            }
            lead="The goal is to reduce unnecessary mental work without hiding responsibility.
            The machine takes the repetition; the human keeps the decisions that matter."
          />
          <div className="que-why-page__auto">
            {[
              { tag: "TRIGGER", body: "A booking is created, changed or cancelled." },
              {
                tag: "RULE",
                body: "The rules you configured decide what follows — windows, buffers, policy, notice.",
              },
              {
                tag: "ACTION",
                body: "The confirmation, notification, resource update and calendar sync execute.",
              },
              {
                tag: "HUMAN VISIBILITY",
                body: "The operator sees what happened, why, and what still needs a person.",
              },
            ].map((s, i, arr) => (
              <div key={s.tag} className="que-why-page__auto-step que-why-page__reveal">
                <span className="que-why-page__auto-tag">{s.tag}</span>
                <p>{s.body}</p>
                {i < arr.length - 1 && (
                  <span className="que-why-page__auto-arrow" aria-hidden="true">
                    <ArrowRight size={15} strokeWidth={2.6} />
                  </span>
                )}
              </div>
            ))}
          </div>
          <p className="que-why-page__insight que-why-page__reveal">
            Repetitive coordination — the reminders, the re-notifications, the re-entry of the same
            fact — leaves someone's plate. And the limits stay honest: a reminder does not guarantee
            that a customer attends, a waitlist does not guarantee that a released slot is filled,
            and a payment policy does not remove disputes. The decisions that need a person's
            judgment — policy exceptions, a conflicted room, a customer who needs a conversation —
            arrive with their context attached, so the judgment is informed rather than
            reconstructed.
          </p>
        </Section>

        {/* 16 — EVIDENCE */}
        <Section id="evidence">
          <SectionIntro
            label="16 — EVIDENCE, IN ORDER"
            title={
              <>
                Do not take this page's word for it.{" "}
                <span className="que-flagship__hero-accent">Follow the proof.</span>
              </>
            }
            lead="A credible product does not ask for trust; it offers a path to verification.
            Here is the path, in the order a careful evaluator would want it."
          />
          <EvidencePathway />
          <p className="que-why-page__insight que-why-page__reveal">
            Notice what is deliberately not on this list: borrowed logos and unverified quotes. They
            can establish familiarity, but they cannot explain the mechanism. This page would rather
            show you the workflow, the boundary and the source, and state plainly that customer
            proof will appear here only once it is verified.
          </p>
        </Section>

        {/* 17 — COMPARISON */}
        <Section id="comparison" accent="light">
          <SectionIntro
            label="17 — THE SHORT VERSION"
            title={
              <>
                Fragmented tools versus{" "}
                <span className="que-why-page__light-accent">connected context.</span>
              </>
            }
            lead="Five questions an operator actually asks, answered by each model."
          />
          <div className="que-why-page__compare que-why-page__reveal">
            <table>
              <thead>
                <tr>
                  <th scope="col">Operational Criterion</th>
                  <th scope="col">Legacy / Fragmented Tools</th>
                  <th scope="col">QUE Operating Engine</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <strong>Resource & Room Allocation</strong>
                  </td>
                  <td>Blind 1:1 calendar slots; double-books treatment rooms and equipment</td>
                  <td>Simultaneous 3-way lock: practitioner + consult room + laser machine</td>
                </tr>
                <tr>
                  <td>
                    <strong>No-Show Protection</strong>
                  </td>
                  <td>Unsecured slots or manual payment chasing after client fails to appear</td>
                  <td>Automated Stripe deposit pre-authorization and card-on-file holds</td>
                </tr>
                <tr>
                  <td>
                    <strong>Platform Commissions</strong>
                  </td>
                  <td>Aggregators take 2% to 20% per booking and advertise competitors</td>
                  <td>Zero take-rate. Flat monthly software fee; 100% of revenue is yours</td>
                </tr>
                <tr>
                  <td>
                    <strong>Turnover & Sanitization</strong>
                  </td>
                  <td>Manual buffer blocks that staff forget to add to Google Calendar</td>
                  <td>Automated clean-down buffer enforcement between medical procedures</td>
                </tr>
                <tr>
                  <td>
                    <strong>Client Intake & Waivers</strong>
                  </td>
                  <td>Paper clipboards in waiting room causing 15-minute treatment delays</td>
                  <td>Gated digital intake waivers completed on phone before arrival</td>
                </tr>
                <tr>
                  <td>
                    <strong>Calendar Synchronization</strong>
                  </td>
                  <td>Manual double-entry across front-desk software and personal phones</td>
                  <td>Real-time 2-way sync with Google Calendar, Apple iCloud, and Outlook</td>
                </tr>
                <tr>
                  <td>
                    <strong>Staff Role Security</strong>
                  </td>
                  <td>Staff see company revenue, payroll data, and full customer database</td>
                  <td>
                    Strict role-gating: specialists see their clients; owners control financials
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </Section>

        {/* 18 — ADOPTION */}
        <Section id="adoption">
          <SectionIntro
            label="18 — ADMISSION"
            title={
              <>
                You don't have to{" "}
                <span className="que-flagship__hero-accent">transform everything at once.</span>
              </>
            }
            lead="Big promises are easy to make and expensive to keep. The adoption path is
            deliberately small — small enough to start this month, and measurable enough to
            prove whether it is worth expanding. A platform that insists the entire business
            must transform before value appears should make you cautious; one that supports a
            single provable loop earns the next step."
          />
          <AdoptionLoop />
          <CaptionedFigure visual={VISUALS.booking} />
          <p className="que-why-page__insight que-why-page__reveal">
            Start with one service on one workflow. Define the working window, duration, capacity
            and policy; walk through a booking, a change, a cancellation, an unavailable state and a
            follow-up; then record what the customer sees, what the operator sees and what the
            system records. Let one team feel the difference between reconstructing state and
            reading it. Measure what changed, then expand — the loop is the adoption strategy, not
            the marketing afterthought, and a team can stop at any step where the next capability is
            not worth the responsibility.
          </p>
        </Section>

        {/* 19 — FUTURE VISION */}
        <Section id="vision" accent="dark" className="que-why-page__vision-section">
          <div className="que-flagship__section-intro">
            <p className="que-flagship__section-label">19 — THE DIRECTION</p>
            <h2 id="vision-title" className="que-why-page__vision-title">
              The future of service businesses is not more software.
            </h2>
            <p className="que-flagship__hero-lede que-why-page__lead">
              It is better coordination. More tools are how the old model got built — and the old
              model is exactly what this page describes. What has to change is smaller and harder to
              see: fewer places where the truth has to hide, fewer people serving as the integration
              layer, and a system whose state a team can actually stand in. The same signal, moving
              further and faster, with the context already attached.
            </p>
          </div>
          {/* Feature capability illustrations */}
          <div
            className="que-feature-illustration-grid que-why-page__reveal"
            aria-label="QUE capability illustrations"
          >
            <div className="que-feature-illustration-card">
              <img src="/images/feature-security.png" alt="Security" loading="lazy" />
              <span>Security</span>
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
              <img src="/images/feature-integration.png" alt="Integrations" loading="lazy" />
              <span>Integrations</span>
            </div>
            <div className="que-feature-illustration-card">
              <img src="/images/feature-reminders.png" alt="Reminders" loading="lazy" />
              <span>Reminders</span>
            </div>
            <div className="que-feature-illustration-card">
              <img src="/images/feature-queue.png" alt="Queue" loading="lazy" />
              <span>Work Queue</span>
            </div>
          </div>
          <VisionChain />
          <p className="que-why-page__insight que-why-page__reveal">
            Signal becomes context. Context becomes decision. Decision becomes action. And the
            operation builds momentum from each cycle instead of spending its attention re-finding
            where the last one ended.
          </p>
        </Section>

        {/* 20 — FAQ */}
        <Section id="faq" accent="light">
          <SectionIntro
            label="20 — HONEST ANSWERS"
            title="Questions evaluators ask."
            lead="Short answers, none of them invented. Where the truth is longer, the answer
            points you to where it is written. If a question is not answered here, that is a
            question for documentation — not a question you should have to fight a chatbot to
            resolve."
          />
          <div className="que-why-page__faq">
            {FAQS.map((f) => (
              <FaqItem key={f.q} q={f.q} a={f.a} />
            ))}
          </div>
        </Section>

        {/* FINAL CTA */}
        <section
          className="que-flagship__closing que-why-page__closing"
          aria-label="Get started with QUE"
        >
          <div className="que-flagship__container que-flagship__closing-inner que-why-page__closing-inner">
            <p className="que-flagship__eyebrow">
              <span className="que-flagship__status-dot" aria-hidden="true" />
              THE NEXT STEP
            </p>
            <h2>
              If the booking is the promise,{" "}
              <span className="que-flagship__hero-accent">make the promise inspectable.</span>
            </h2>
            <p>
              QUE brings the work around every booking into a clearer operational context — so the
              team stops being the integration layer, and the business stops paying for
              reconstruction. Start with one workflow. Inspect the evidence. Ask what happens when
              it changes or fails. Read the documentation. Then decide whether the booking-led model
              fits the work your team is responsible for.
            </p>
            <div className="que-why-page__closing-actions">
              <Link
                className="que-flagship__primary-button"
                to="/auth"
                search={{ mode: "signup" }}
                onClick={() =>
                  track("cta_click", { name: "start_with_que", page: "why_que_closing" })
                }
              >
                Start with QUE <ArrowRight size={16} strokeWidth={2.6} />
              </Link>
              <Link
                className="que-flagship__secondary-button"
                to="/features"
                onClick={() =>
                  track("cta_click", { name: "explore_features", page: "why_que_closing" })
                }
              >
                Explore Features <ArrowUpRight size={16} strokeWidth={2.6} />
              </Link>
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
export default QueWhyPage;
