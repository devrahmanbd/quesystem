/**
 * QUE Features page (/features) — product experience, per pasted_content_9.txt.
 *
 * Same global shell as the homepage: PublicSiteNav + QueSiteFooter, flagship
 * design tokens (--qf-ink/--qf-acid/...), flagship typography and button
 * classes, and que-motion-choreography for motion that explains product
 * behavior only. 18 sections: hero → human problem chain → 12 feature
 * stories → daily-life transformation → feature map → business outcomes →
 * final CTA.
 */
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  CalendarCheck,
  CalendarDays,
  Check,
  Clock3,
  Command,
  Inbox,
  ListChecks,
  MapPin,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Users,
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

const FEATURE_VISUALS = {
  schedule: {
    src: "/marketing/que-product-schedule.png",
    alt: "Placeholder: Floor schedule interface in QUE. Shows practitioner calendar columns, buffer intervals, working windows, and room capacity allocations for clinic and studio operations. Mineral night theme (#07111f) with electric signal lime (#d2ff3f) accents, 16:9 aspect ratio.",
    label: "QUE — SCHEDULE SURFACE",
  },
  booking: {
    src: "/marketing/que-product-booking.png",
    alt: "Placeholder: Unified booking detail view in QUE. Displays client medical intake history, assigned specialist (Dr. Reyes), Room 2 reservation, Stripe deposit hold status, and two-way calendar sync log. Clean high-contrast card UI, 16:9 aspect ratio.",
    label: "QUE — BOOKING RECORD",
  },
  team: {
    src: "/marketing/que-product-team.png",
    alt: "Placeholder: Team management and staff roster view in QUE. Displays practitioner shifts, role-based permissions, automated turnover break windows, and real-time appointment assignments. Clean tabular grid, 16:9 aspect ratio.",
    label: "QUE — TEAM SURFACE",
  },
  resources: {
    src: "/marketing/que-product-resources.png",
    alt: "Placeholder: Physical resource and equipment dashboard in QUE. Tracks medical devices, private treatment rooms, and sanitation turnover windows across multiple locations. Modern dark-mode interface, cyan and lime indicators, 16:9 aspect ratio.",
    label: "QUE — RESOURCE SURFACE",
  },
  customer: {
    src: "/marketing/que-product-customer.png",
    alt: "Placeholder: Client customer journey profile in QUE. Shows lifetime appointment history, card hold on file, past treatment clinical notes, intake consent forms, and upcoming sessions. White paper card (#edf2f0) over deep navy, 4:3 aspect ratio.",
    label: "QUE — CUSTOMER SURFACE",
  },
  flow: {
    src: "/marketing/que-brand-flow.png",
    alt: "Placeholder: Operational signal flow diagram in QUE. Maps client self-booking through upfront deposit hold, automated SMS reminders, room allocation, and post-session follow-up review. Minimal sequence graph with glowing lime nodes, 16:9 aspect ratio.",
    label: "QUE — SIGNAL FLOW",
  },
  grid: {
    src: "/marketing/que-features-grid.png",
    alt: "Placeholder: Multi-panel operating dashboard in QUE. Combines day-at-a-glance workline, live room status, upcoming client arrivals, and revenue analytics. Isometric perspective, atmospheric soft glow, 16:9 aspect ratio.",
    label: "QUE — OPERATING SURFACE",
  },
} as const;

const problemChain = [
  { step: "1", label: "Customer asks for a time", detail: "“Can I do Tuesday at 3?”" },
  { step: "2", label: "Someone checks a calendar", detail: "Which calendar, exactly?" },
  { step: "3", label: "Someone checks staff", detail: "Is the right person in?" },
  { step: "4", label: "Someone checks the room", detail: "Is anything booked there?" },
  { step: "5", label: "Someone sends a message", detail: "Three attempts later, maybe." },
  { step: "6", label: "Someone updates a system", detail: "The other one. Not this one." },
  { step: "7", label: "Someone remembers follow-up", detail: "The skill that burns out teams." },
];

type FeatureStory = {
  id: string;
  index: string;
  eyebrow: string;
  headline: string;
  lead: string;
  body: string[];
  outcome: string;
  image: { src: string; alt: string; label: string };
  accent: "light" | "dark";
  visualKind: "image" | "timeline" | "automation" | "workline";
  note?: string;
};

const features: FeatureStory[] = [
  {
    id: "availability",
    index: "01",
    eyebrow: "AVAILABILITY",
    headline: "Stop asking who is free.",
    lead:
      "The customer's question is simple: “Can I book Tuesday at 3?” Your team shouldn't need three calendars, two messages and a memory test to answer it.",
    body: [
      "Availability on QUE is computed from the rules your team has already set — service length, working windows, buffers, capacity, blackouts. The answer exists before anyone has to ask for it.",
      "When a rule changes, the calendar changes with it, and the reason is readable: working window, blackout, capacity, buffer. No more arguing about whose calendar was right.",
    ],
    outcome: "Less coordination before the calendar even fills up.",
    image: FEATURE_VISUALS.schedule,
    accent: "light",
    visualKind: "image",
  },
  {
    id: "bookings",
    index: "02",
    eyebrow: "BOOKINGS",
    headline: "Every booking carries the context your team needs.",
    lead:
      "For a customer, a booking is a promise: “Tuesday, 3 o'clock, this service.” For your operation, it is the starting point of a chain of work — and most of that work usually lives in people's heads.",
    body: [
      "A QUE booking holds the customer, the service, the time, the staff, the resource, notes, status, payment context and activity in one record. Nobody has to reconstruct the story from four different places.",
      "A team member shouldn't have to ask “what's happening with this booking?” The booking should already tell the story.",
    ],
    outcome: "The booking already tells the story.",
    image: FEATURE_VISUALS.booking,
    accent: "dark",
    visualKind: "image",
  },
  {
    id: "team",
    index: "03",
    eyebrow: "TEAM",
    headline: "Everyone knows what happens next.",
    lead:
      "For the operator it means less coordination. For the staff member it means less uncertainty. For the customer it means fewer handoff problems.",
    body: [
      "Assignments, availability and upcoming work live in one role-aware view. When something changes — a reschedule, a coverage swap, a late arrival — the people who need to know can see it.",
      "The daily question stops being “who's handling this?” and starts being “I've got it.”",
    ],
    outcome: "Less “who's handling this?” More “I've got it.”",
    image: FEATURE_VISUALS.team,
    accent: "light",
    visualKind: "image",
  },
  {
    id: "resources",
    index: "04",
    eyebrow: "RESOURCES",
    headline: "Know what's actually available before you promise it.",
    lead:
      "A booking is only real when the service, the person and the resource all agree. Rooms, machines and equipment stop being the thing the calendar forgets.",
    body: [
      "QUE considers resource constraints alongside people and time. Competing bookings and remaining capacity are visible before the commitment is made — not discovered on the morning of the appointment.",
      "Fewer awkward surprises. Fewer manual checks. More confident scheduling.",
    ],
    outcome: "Fewer surprises, more confident scheduling.",
    image: FEATURE_VISUALS.resources,
    accent: "dark",
    visualKind: "image",
  },
  {
    id: "customers",
    index: "05",
    eyebrow: "CUSTOMERS",
    headline: "Give the team context without making them go looking for it.",
    lead:
      "The customer shouldn't have to repeat their story just because the screen changed. Their history, their preferences and their next step should travel with them.",
    body: [
      "Every customer record connects the person, their bookings, their history and the communication that has happened — so the next person who opens the record starts from context, not a blank page.",
      "Context moves with the customer through every state change: booking, reminder, appointment, follow-up.",
    ],
    outcome: "Customers never have to repeat their story.",
    image: FEATURE_VISUALS.customer,
    accent: "light",
    visualKind: "image",
  },
  {
    id: "forms",
    index: "06",
    eyebrow: "FORMS & INTAKE",
    headline: "Collect the right information before the work begins.",
    lead:
      "This is not about forms. It is about the chain they create: the customer provides information, QUE attaches it to the right operational context, and the team starts the appointment with better information.",
    body: [
      "Intake questions are attached to the booking path where the answers actually matter — health notes, preferences, service details. The information arrives with the booking, not as a phone call fifteen minutes in.",
      "Less back-and-forth before the appointment even starts.",
    ],
    outcome: "Less back-and-forth before the appointment.",
    image: FEATURE_VISUALS.flow,
    accent: "dark",
    visualKind: "image",
  },
  {
    id: "payments",
    index: "07",
    eyebrow: "PAYMENTS & DEPOSITS",
    headline: "Keep the commercial side connected to the booking.",
    lead:
      "Money conversations stop being detective work. A deposit, a full payment or a package attaches to the booking it governs, and the team can see the commercial state without reconstructing it from another system.",
    body: [
      "QUE keeps payment context alongside the booking it belongs to, so “is this paid?” has one answer in one place. Commercial rules stay honest about their boundaries — provider configuration, credentials and settlement behavior remain explicit.",
      "What matters operationally is the relationship: which commercial state belongs to which booking, and what happens when the booking changes.",
    ],
    outcome: "“Is this paid?” gets one answer, in one place.",
    image: FEATURE_VISUALS.booking,
    accent: "light",
    visualKind: "image",
    note: "Payment capability works through provider configuration; QUE keeps the commercial state connected to the booking record rather than inventing payment processing claims.",
  },
  {
    id: "reminders",
    index: "08",
    eyebrow: "REMINDERS & FOLLOW-UP",
    headline: "Some follow-up should happen without someone remembering to do it.",
    lead:
      "Important work should not depend on remembering every small thing at the right moment. QUE's reminder and follow-up flow is a visible timeline, not a hope.",
    body: [
      "Booking → reminder → appointment → follow-up. Each step has a state, so the team can see what was attempted, what is pending and what still needs attention.",
      "The brain shouldn't be the workflow engine. Follow-up should be a configured path the system walks, with the team watching rather than chasing.",
    ],
    outcome: "Important work stops depending on memory.",
    image: FEATURE_VISUALS.flow,
    accent: "dark",
    visualKind: "timeline",
  },
  {
    id: "automation",
    index: "09",
    eyebrow: "AUTOMATION",
    headline: "Let the repetitive work disappear into the system.",
    lead:
      "Automation, done honestly, is the reduction of repetitive cognitive effort. A trigger fires, a condition is checked, a supported action runs — and the team never had to remember to do it.",
    body: [
      "Booking created → condition checked → notify, update or trigger the supported action. The automation only does what the product genuinely supports, and its path is visible rather than hidden behind a black box.",
      "Less remembering. Less checking. More doing.",
    ],
    outcome: "Less remembering. Less checking. More doing.",
    image: FEATURE_VISUALS.flow,
    accent: "light",
    visualKind: "automation",
  },
  {
    id: "schedule",
    index: "10",
    eyebrow: "CALENDAR & SCHEDULE",
    headline: "See the day as it actually exists.",
    lead:
      "This is not just another calendar. Most calendars show time. QUE's schedule shows time with its context attached — people, bookings, resources and status in the same view.",
    body: [
      "The relationships between people, time, bookings and resources are visible at once. When the day changes, the schedule explains the change instead of silently disagreeing with reality.",
      "Context is the difference between a calendar that records the day and a schedule that runs it.",
    ],
    outcome: "A schedule that explains the day, not just records it.",
    image: FEATURE_VISUALS.schedule,
    accent: "dark",
    visualKind: "image",
  },
  {
    id: "workline",
    index: "11",
    eyebrow: "OPERATIONS — THE WORKLINE",
    headline: "Know what needs attention.",
    lead:
      "The signature QUE concept. The whole operation sorted into four states the team can read at a glance: what is happening now, what is next, what is at risk, and what is done.",
    body: [
      "The emotional objective is simple: you should not have to hold the whole operation in your head anymore. The workline is the single place where the day's attention is sorted for you.",
      "NOW holds today's work as it is happening. NEXT holds what is coming and prepared. AT RISK holds the things quietly slipping — the no-show risk, the unconfirmed booking, the missed follow-up. DONE holds what is closed and recorded.",
    ],
    outcome: "I don't have to hold the whole operation in my head anymore.",
    image: FEATURE_VISUALS.booking,
    accent: "light",
    visualKind: "workline",
    note: "Workline semantics use the product's own booking states; labels are illustrative of the operational concept.",
  },
  {
    id: "analytics",
    index: "12",
    eyebrow: "ANALYTICS & VISIBILITY",
    headline: "When the work becomes visible, better decisions become possible.",
    lead:
      "The right dashboard is not the one with the most charts. It is the one that shortens the distance between a signal and a decision.",
    body: [
      "QUE's visibility is about decisions, not vanity metrics: where demand is building, how capacity is being used, which booking patterns repeat, where bottlenecks appear, and whose workload is heaviest.",
      "See the pattern before it becomes a problem.",
    ],
    outcome: "See the pattern before it becomes a problem.",
    image: FEATURE_VISUALS.grid,
    accent: "dark",
    visualKind: "image",
  },
];

const featureMap = [
  {
    system: "Book",
    tagline: "Commitments that start clean.",
    items: ["Bookings", "Availability", "Scheduling"],
    target: "#bookings",
  },
  {
    system: "Coordinate",
    tagline: "People and resources that agree.",
    items: ["Teams", "Resources", "Workflows"],
    target: "#team",
  },
  {
    system: "Communicate",
    tagline: "Information that arrives early.",
    items: ["Forms", "Reminders", "Customer communication"],
    target: "#customers",
  },
  {
    system: "Operate",
    tagline: "The day that runs itself.",
    items: ["Payments", "Automation", "Analytics"],
    target: "#workline",
  },
  {
    system: "Understand",
    tagline: "Patterns before problems.",
    items: ["History", "Visibility", "Reporting"],
    target: "#analytics",
  },
] as const;

const outcomes = [
  {
    title: "Fewer handoffs.",
    body: "When a booking carries its own context, work stops being passed between tools and people in fragments. The next person in the chain starts from a complete record instead of a question.",
  },
  {
    title: "Less context switching.",
    body: "The team lives in one operational context rather than five tabs. Every answer — who, where, paid, followed up — already exists where the work happens.",
  },
  {
    title: "Faster decisions.",
    body: "Signals trace back to operating records instead of opinions. Demand, utilization and workload become visible before they become meetings.",
  },
  {
    title: "More operational visibility.",
    body: "The workline sorts the whole day into what needs attention and what does not. The operator stops being the system of record in their own head.",
  },
  {
    title: "A better customer experience.",
    body: "Customers get one clear answer, one clear next step, and never have to repeat their story. Trust is built the boring way: by being consistent.",
  },
];

const faq = [
  {
    q: "Is this another booking calendar?",
    a: "No — and that difference is the whole point of this page. A calendar records a time. QUE coordinates the people, resources, payments and communication that surround every booking, so the calendar stops being the only thing the business runs on.",
  },
  {
    q: "What actually changes on a normal working day?",
    a: "The morning starts with an operational view instead of a reconstruction. Changes appear in the right place instead of in chat threads. Follow-up happens because it is configured, not because someone remembered at 6 p.m. The day gets lighter, not louder.",
  },
  {
    q: "Do we have to adopt everything at once?",
    a: "No. The capability map on this page is one operating story, but teams typically start with the part of the day that hurts most — availability, booking context, or follow-up — and adopt the rest as the lighter day proves itself.",
  },
  {
    q: "How does QUE handle evidence and claims?",
    a: "Deliberately. Every visual on this page is labeled as illustrative of the QUE operating surface, and capability boundaries (payment providers, communication channels, automation actions) are stated honestly. What the product genuinely supports is documented in QUE's documentation, not implied by marketing art.",
  },
  {
    q: "Can we run QUE ourselves?",
    a: "Yes — QUE is designed to be self-hosted, so your data, rules and operational records stay under your control. The security page explains the model in full.",
  },
];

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
      className={`que-flagship__section que-features-page__section que-features-page__section--${accent} ${className ?? ""}`}
      aria-labelledby={id ? `${id}-title` : undefined}
    >
      <div className="que-flagship__container que-features-page__container">
        {children}
      </div>
    </section>
  );
}

function FeatureVisual({ story }: { story: FeatureStory }) {
  if (story.visualKind === "timeline") {
    return <ReminderTimeline />;
  }
  if (story.visualKind === "automation") {
    return <AutomationFlow />;
  }
  if (story.visualKind === "workline") {
    return <Workline />;
  }
  return (
    <figure className="que-features-page__visual-frame">
      <img src={story.image.src} alt={story.image.alt} loading="lazy" />
      <figcaption className="que-flagship__hero-caption">
        <span>{story.image.label}</span>
        <span>
          <i aria-hidden="true" /> Illustrative operating surface — not a measured customer
          outcome.
        </span>
      </figcaption>
    </figure>
  );
}

/** Timeline micro-UI: booking → reminder → appointment → follow-up. */
function ReminderTimeline() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const steps = ref.current.querySelectorAll<HTMLElement>(".que-features-page__tl-step");
    const lines = ref.current.querySelectorAll<HTMLElement>(".que-features-page__tl-line");
    if (reduced) return;
    createOperationalFlow({
      steps: Array.from(steps),
      stepDurationMs: 480,
    });
    lines.forEach((line, i) => {
      gsap.fromTo(
        line,
        { scaleX: 0, transformOrigin: "left center" },
        {
          scaleX: 1,
          duration: 0.6,
          ease: "power2.inOut",
          delay: (i + 1) * 0.35,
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
    { icon: CalendarCheck, label: "Booking", detail: "Commitment created" },
    { icon: BellRing, label: "Reminder", detail: "Sent, queued, or scheduled" },
    { icon: CalendarDays, label: "Appointment", detail: "The day it happens" },
    { icon: Inbox, label: "Follow-up", detail: "Prepared, not remembered" },
  ];
  return (
    <div ref={ref} className="que-features-page__timeline" aria-label="Follow-up timeline">
      {stages.map((s, i) => (
        <div key={s.label} className="que-features-page__tl-track">
          <div className="que-features-page__tl-step">
            <span className="que-features-page__tl-icon" aria-hidden="true">
              <s.icon size={18} strokeWidth={2.2} />
            </span>
            <strong>{s.label}</strong>
            <span className="que-features-page__tl-detail">{s.detail}</span>
          </div>
          {i < stages.length - 1 && <span className="que-features-page__tl-line" aria-hidden="true" />}
        </div>
      ))}
    </div>
  );
}

/** Automation micro-UI: trigger → condition → action. */
function AutomationFlow() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const cards = ref.current.querySelectorAll<HTMLElement>(".que-features-page__auto-card");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(cards), stepDurationMs: 520 });
  }, []);
  return (
    <div ref={ref} className="que-features-page__automation" aria-label="Automation flow">
      <div className="que-features-page__auto-card">
        <span className="que-features-page__auto-tag">TRIGGER</span>
        <strong>Booking created</strong>
        <span className="que-features-page__auto-detail">A real commitment enters the system</span>
      </div>
      <span className="que-features-page__auto-arrow" aria-hidden="true">
        <ArrowRight size={20} strokeWidth={2.4} />
      </span>
      <div className="que-features-page__auto-card">
        <span className="que-features-page__auto-tag">CONDITION</span>
        <strong>Rule checked</strong>
        <span className="que-features-page__auto-detail">Service, resource or customer rule applies</span>
      </div>
      <span className="que-features-page__auto-arrow" aria-hidden="true">
        <ArrowRight size={20} strokeWidth={2.4} />
      </span>
      <div className="que-features-page__auto-card que-features-page__auto-card--action">
        <span className="que-features-page__auto-tag">ACTION</span>
        <strong>Supported action runs</strong>
        <span className="que-features-page__auto-detail">Notify · update · prepare the next step</span>
      </div>
    </div>
  );
}

/** Workline micro-UI: NOW / NEXT / AT RISK / DONE. */
function Workline() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const cards = ref.current.querySelectorAll<HTMLElement>(".que-features-page__wl-card");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(cards), stepDurationMs: 420 });
  }, []);
  const lanes = [
    {
      state: "NOW",
      color: "var(--qf-acid)",
      items: ["10:30 — Facial · Room 2 · Confirmed"],
    },
    {
      state: "NEXT",
      color: "var(--qf-blue)",
      items: ["11:45 — Massage · Staff: Dana · Prepared"],
    },
    {
      state: "AT RISK",
      color: "var(--qf-coral)",
      items: ["13:00 — Consult · Reminder unconfirmed"],
    },
    {
      state: "DONE",
      color: "var(--qf-muted)",
      items: ["09:15 — Check-in · Closed & recorded"],
    },
  ];
  return (
    <div ref={ref} className="que-features-page__workline" aria-label="The QUE workline">
      {lanes.map((lane) => (
        <div key={lane.state} className="que-features-page__wl-card">
          <div className="que-features-page__wl-head">
            <span className="que-features-page__wl-dot" style={{ background: lane.color }} aria-hidden="true" />
            <strong>{lane.state}</strong>
          </div>
          <ul>
            {lane.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ page */

export function QueFeaturesPage() {
  const rootRef = useRef<HTMLElement>(null);
  const [mapHover, setMapHover] = useState<string | null>(null);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = rootRef.current;
    if (!root) return;
    const { reduced } = readMotionContext();

    // Hero reveal
    const heroHeadline = root.querySelector<HTMLElement>(".que-features-page__hero-headline");
    const heroEls = root.querySelectorAll<HTMLElement>(
      ".que-features-page__hero-headline, .que-features-page__hero-lede, .que-features-page__hero-actions, .que-features-page__hero-meta",
    );
    if (heroHeadline) {
      createRevealTimeline(heroEls, { delayMs: 120, staggerMs: 110, distancePx: 26, durationMs: 800 });
    }

    // Section intros reveal on scroll
    const intros = root.querySelectorAll<HTMLElement>(".que-features-page__reveal");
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
      className="que-flagship que-features-page"
      data-que-page="features"
      aria-label="QUE features"
    >
      <PublicSiteNav />
      <main id="que-main-content" tabIndex={-1}>

      {/* 1 — HERO */}
      <header className="que-flagship__hero que-features-page__hero que-mesh-backdrop">
        <div className="que-flagship__container que-flagship__hero-grid que-features-page__hero-grid">
          <div>
            <p className="que-flagship__eyebrow que-pill-shimmer">
              <span className="que-flagship__status-dot que-icon-pulse" aria-hidden="true" />
              FEATURES — THE OPERATING SURFACE
            </p>
            <h1 className="que-features-page__hero-headline">
              Everything that keeps a booking <span className="que-flagship__hero-accent">moving.</span>
            </h1>
            <p className="que-flagship__hero-lede que-features-page__hero-lede">
              Around every booking, a team coordinates people, schedules, customers, resources,
              payments and communication. QUE connects all of it — so the day runs on one
              operational context instead of memory.
            </p>
            <div className="que-features-page__hero-actions">
              <Link
                className="que-flagship__primary-button"
                to="/auth" search={{ mode: "signup" }}
                onClick={() => track("cta_click", { name: "get_started", page: "features" })}
              >
                Start with QUE <ArrowRight className="que-icon-hover-slide" size={16} strokeWidth={2.6} />
              </Link>
              <a className="que-flagship__secondary-button" href="/#system">
                See QUE in action
              </a>
            </div>
            <div className="que-features-page__hero-meta">
              <span>
                <CalendarCheck className="que-icon-hover-bounce" size={14} strokeWidth={2.4} /> Rules-based availability
              </span>
              <span>
                <Users className="que-icon-hover-wiggle" size={14} strokeWidth={2.4} /> Role-aware coordination
              </span>
              <span>
                <ShieldCheck className="que-icon-hover-bounce" size={14} strokeWidth={2.4} /> Self-hostable
              </span>
            </div>
          </div>
          <figure className="que-flagship__hero-product que-features-page__hero-visual">
            <img
              src={FEATURE_VISUALS.grid.src}
              alt={FEATURE_VISUALS.grid.alt}
              loading="eager"
            />
            <figcaption className="que-flagship__hero-caption">
              <span>{FEATURE_VISUALS.grid.label}</span>
              <span>
                <i aria-hidden="true" /> Illustrative operating surface — not a measured outcome.
              </span>
            </figcaption>
          </figure>
        </div>
      </header>

      {/* 2 — HUMAN PROBLEM */}
      <Section id="human-problem">
        <div className="que-flagship__chain-section que-features-page__problem">
          <div className="que-flagship__section-intro que-features-page__reveal">
            <p className="que-flagship__section-label">01 — THE REAL PROBLEM</p>
            <h2 id="human-problem-title">
              The booking isn't the hard part. <span className="que-flagship__hero-accent">Everything around it is.</span>
            </h2>
            <p>
              A customer requests a time. Then the work begins — and it happens across three
              calendars, a chat thread, a spreadsheet and someone's memory. This is the sequence
              most teams run every single day.
            </p>
          </div>
          <ol className="que-features-page__problem-chain" aria-label="The daily coordination sequence">
            {problemChain.map((step, i) => (
              <li key={step.label} className="que-features-page__problem-step">
                <span className="que-features-page__problem-index" aria-hidden="true">
                  {step.step}
                </span>
                <strong>{step.label}</strong>
                <span className="que-features-page__problem-detail">{step.detail}</span>
                {i < problemChain.length - 1 && (
                  <span className="que-features-page__problem-arrow" aria-hidden="true">
                    <ArrowRight size={15} strokeWidth={2.6} />
                  </span>
                )}
              </li>
            ))}
          </ol>
          <p className="que-features-page__problem-coda que-features-page__reveal">
            Seven steps. Three tools. One tired person holding it all together. The booking itself
            took ten seconds — the rest of the day is spent chasing its context.
          </p>
        </div>
      </Section>

      {/* 3–14 — FEATURE STORIES */}
      {features.map((story, i) => (
        <Section key={story.id} id={story.id} accent={story.accent}>
          <div className="que-features-page__feature-grid">
            <div className={`que-features-page__feature-copy que-features-page__reveal ${i % 2 === 1 ? "que-features-page__feature-copy--swap" : ""}`}>
              <p className="que-flagship__section-label">
                {story.index} — {story.eyebrow}
              </p>
              <h2 id={`${story.id}-title`}>{story.headline}</h2>
              <p className="que-features-page__lead">{story.lead}</p>
              {story.body.map((para) => (
                <p key={para}>{para}</p>
              ))}
              <p className="que-features-page__outcome">
                <span className="que-features-page__outcome-mark" aria-hidden="true" />
                {story.outcome}
              </p>
              {story.note && <p className="que-features-page__note">{story.note}</p>}
            </div>
            <div className="que-features-page__feature-visual que-features-page__reveal">
              <FeatureVisual story={story} />
            </div>
          </div>
        </Section>
      ))}

      {/* 15 — DAILY-LIFE TRANSFORMATION */}
      <Section id="lighter-day" accent="light">
        <div className="que-features-page__reveal">
          <div className="que-flagship__section-intro">
            <p className="que-flagship__section-label">15 — THE POINT OF ALL OF THIS</p>
            <h2 id="lighter-day-title">
              The point isn't more software. <span className="que-features-page__light-accent">It's a lighter day.</span>
            </h2>
          </div>
          <div className="que-features-page__day-grid">
            <div className="que-features-page__day-card que-features-page__day-card--before">
              <p className="que-features-page__day-stamp">BEFORE QUE — 8:42 AM</p>
              <ul>
                <li>Three messages. Two calendar tabs. One unanswered customer.</li>
                <li>Someone asks: “Is Room 2 free?”</li>
                <li>
                  You don't know yet. <em>And it's not even 9.</em>
                </li>
              </ul>
            </div>
            <div className="que-features-page__day-card que-features-page__day-card--after">
              <p className="que-features-page__day-stamp">WITH QUE — 8:42 AM</p>
              <ul>
                <li>Open the operational view.</li>
                <li>See what is happening. What needs attention. What changed. What happens next.</li>
                <li>
                  Someone asks: “Is Room 2 free?” <em>The workline already knows.</em>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </Section>

      {/* 16 — FEATURE MAP */}
      <Section id="feature-map">
        <div className="que-features-page__reveal">
          <div className="que-flagship__section-intro">
            <p className="que-flagship__section-label">16 — ONE SYSTEM, FIVE JOBS</p>
            <h2 id="feature-map-title">
              Every capability belongs to <span className="que-flagship__hero-accent">one operating story.</span>
            </h2>
            <p>
              Not a pile of modules. Five systems that share one record of truth — each one linking
              to the section above that explains it.
            </p>
          </div>
          <nav className="que-features-page__map" aria-label="Feature map">
            {featureMap.map((group) => (
              <a
                key={group.system}
                href={group.target}
                className="que-features-page__map-card"
                onMouseEnter={() => setMapHover(group.system)}
                onMouseLeave={() => setMapHover(null)}
                aria-label={`${group.system} — ${group.tagline}. Jump to ${group.system.toLowerCase()} section.`}
              >
                <p className="que-features-page__map-name">{group.system}</p>
                <p className="que-features-page__map-tagline">{group.tagline}</p>
                <ul>
                  {group.items.map((item) => (
                    <li key={item}>
                      <span className="que-features-page__map-bullet" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
                <span className="que-features-page__map-arrow" aria-hidden="true">
                  <ArrowUpRight size={17} strokeWidth={2.4} />
                </span>
              </a>
            ))}
          </nav>
        </div>
      </Section>

      {/* 17 — BUSINESS OUTCOMES */}
      <Section id="outcomes" accent="dark">
        <div className="que-features-page__reveal">
          <div className="que-flagship__section-intro">
            <p className="que-flagship__section-label">17 — WHY IT MATTERS TO THE BUSINESS</p>
            <h2 id="outcomes-title">
              Features are the mechanism. <span className="que-flagship__hero-accent">A better day is the point.</span>
            </h2>
          </div>
          <div className="que-features-page__outcomes">
            {outcomes.map((o, i) => (
              <article key={o.title} className="que-features-page__outcome-card">
                <span className="que-features-page__outcome-index" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3>{o.title}</h3>
                <p>{o.body}</p>
              </article>
            ))}
          </div>
        </div>
      </Section>

      {/* FAQ */}
      <Section id="faq" accent="light">
        <div className="que-features-page__reveal">
          <div className="que-flagship__section-intro">
            <p className="que-flagship__section-label">18 — HONEST ANSWERS</p>
            <h2 id="faq-title">Questions evaluators ask.</h2>
          </div>
          <div className="que-features-page__faq">
            {faq.map((f) => (
              <div key={f.q} className="que-features-page__faq-item">
                <h3>{f.q}</h3>
                <p>{f.a}</p>
              </div>
            ))}
          </div>
        </div>
      </Section>

      {/* FINAL CTA */}
      <section className="que-flagship__closing que-features-page__closing" aria-label="Start with QUE">
        <div className="que-flagship__container que-flagship__closing-inner que-features-page__closing-inner">
          <p className="que-flagship__eyebrow">
            <span className="que-flagship__status-dot" aria-hidden="true" />
            THE NEXT STEP
          </p>
          <h2>
            Your team shouldn't have to remember{" "}
            <span className="que-flagship__hero-accent">how everything fits together.</span>
          </h2>
          <p>
            QUE brings the work around every booking into one operational context — so the day
            runs on records instead of memory.
          </p>
          <div className="que-features-page__closing-actions">
            <Link
              className="que-flagship__primary-button"
              to="/auth" search={{ mode: "signup" }}
              onClick={() => track("cta_click", { name: "get_started", page: "features_closing" })}
            >
              Start with QUE <ArrowRight size={16} strokeWidth={2.6} />
            </Link>
            <Link
              className="que-flagship__secondary-button"
              to="/contact"
              onClick={() => track("cta_click", { name: "talk_to_que", page: "features_closing" })}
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
    </div>
  );
}
