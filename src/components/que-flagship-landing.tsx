/**
 * Daylight Relay public landing surface: luminous editorial storytelling where
 * Relay Blue action, sun-paper context, porcelain surfaces, and restrained
 * motion clarify the booking product without creating a dark-blue visual field.
 */
import * as React from "react";
import { Link } from "@tanstack/react-router";
import { gsap } from "gsap";
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  CalendarCheck,
  CalendarDays,
  Check,
  CirclePlay,
  Command,
  MapPin,
  ShieldCheck,
  Users,
  Zap,
} from "@/components/icons";
import { track } from "@/lib/analytics";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";

const CHAPTER_EVIDENCE: Record<string, { src: string; alt: string; label: string }> = {
  bookings: {
    src: "/marketing/que-product-booking.png",
    alt: "Placeholder: Active clinic consultation record in QUE dark mode UI (#07111f). Displays patient intake form status, selected protocol (Initial Skin Analysis, 45 min), Dr. Reyes assigned, Consult Room 2 reserved, and Stripe deposit confirmed badge. High-contrast typography in Sora and JetBrains Mono, crisp card borders, 16:9 aspect ratio.",
    label: "BOOKINGS & CONTEXT",
  },
  schedule: {
    src: "/marketing/que-product-schedule.png",
    alt: "Placeholder: Multi-practitioner timeline floor schedule in QUE. Shows real-time working windows, 15-minute sanitization buffers, and room capacity enforcement preventing overlapping laser treatments. Dark slate background, electric lime status chips (#d2ff3f), horizontal timeline layout, 16:9 aspect ratio.",
    label: "SMART AVAILABILITY",
  },
  team: {
    src: "/marketing/que-product-team.png",
    alt: "Placeholder: Role-based practitioner schedule workspace in QUE. Shows assigned client visits for the shift, patient prep notes, and room allocations without exposing administrative financials. Minimalist cards, focused column layout, soft drop shadows, 16:9 aspect ratio.",
    label: "ROLE-AWARE WORKSPACES",
  },
  customers: {
    src: "/marketing/que-product-customer.png",
    alt: "Placeholder: Client self-service mobile booking interface. Clean white paper card (#edf2f0) over deep midnight navy, real-time verified calendar slots, deposit checkout via Apple Pay and Stripe, and pre-visit intake waiver. Portrait mobile composition, 4:3 aspect ratio.",
    label: "CLIENT SELF-SERVE",
  },
  resources: {
    src: "/marketing/que-product-resources.png",
    alt: "Placeholder: Dedicated physical resource and machine management grid in QUE. Displays medical device availability (HydraFacial machine, laser console, treatment beds) locked to practitioner bookings to prevent equipment double-booking. Grid composition, cyan and lime indicators, 16:9 aspect ratio.",
    label: "ROOM & EQUIPMENT LOCK",
  },
};

const PRODUCT_IMAGE_MAP: Record<"owner" | "staff" | "customer", { src: string; alt: string }> = {
  owner: {
    src: "/marketing/que-product-booking.png",
    alt: "Placeholder: Executive floor operations dashboard for practice owners. Shows daily revenue roll-up, room utilization metrics, no-show reduction rate, and live appointment workline. Dark mode UI, Sora display headings, clean tabular numbers, 16:9 aspect ratio.",
  },
  staff: {
    src: "/marketing/que-product-schedule.png",
    alt: "Placeholder: Staff practitioner day view. Displays upcoming client cards, service protocol guidelines, assigned consult room, and automated reschedule notifications. Compact schedule view, calm contrast, 16:9 aspect ratio.",
  },
  customer: {
    src: "/marketing/que-product-team.png",
    alt: "Placeholder: Automated client communication timeline. Illustrates trigger-based SMS confirmation, calendar .ics invite, 24h SMS reminder, and post-session review prompt. Clean sequence diagram aesthetic, electric lime badges, 16:9 aspect ratio.",
  },
};

const chapters = [
  {
    id: "bookings",
    eyebrow: "UNIFIED BOOKINGS",
    title: "Every appointment arrives with assigned staff, reserved room, and intake notes attached.",
    copy: "In generic calendar apps, a booking is just a floating text box. In QUE, an appointment is a complete operational record: digital medical intake, assigned specialist, consult room reservation, Stripe card deposit, and two-way SMS reminder. Front desk never has to cross-check three tabs to seat a patient.",
  },
  {
    id: "schedule",
    eyebrow: "AUTOMATED CAPACITY",
    title: "Availability calculated by 3-way constraints, not receptionist memory.",
    copy: "Set treatment durations, 15-minute sanitization buffers, and practitioner rosters once. When a client books online, QUE verifies practitioner hours, room vacancy, and laser/machine readiness simultaneously. When an appointment is cancelled, that slot returns to your live website in seconds.",
  },
  {
    id: "team",
    eyebrow: "ROLE-AWARE TEAMS",
    title: "Practitioners see their schedule. Owners protect their business.",
    copy: "Give specialists clean, distraction-free day views showing only their clients and treatment notes. Keep sensitive payroll, revenue reports, administrative settings, and confidential contact books strictly locked behind role-based permissions.",
  },
  {
    id: "customers",
    eyebrow: "ZERO-FRICTION BOOKING",
    title: "Self-serve client booking that stops no-shows with card holds.",
    copy: "Clients book in 45 seconds from any phone or browser. Pre-authorize card holds or require upfront deposits through Stripe to cut no-shows by up to 85% without awkward reception disputes.",
  },
  {
    id: "resources",
    eyebrow: "EQUIPMENT & ROOMS",
    title: "Never double-book a treatment room or machine again.",
    copy: "An appointment is only confirmed when practitioner, room, and equipment are all free at that exact time. Prevent embarrassing hallway collisions, delayed patients, and lost chair revenue permanently.",
  },
] as const;

type ChapterId = (typeof chapters)[number]["id"];

const chain = [
  { label: "1. Client Self-Books", detail: "24/7 web or mobile booking in under 45 seconds from your site or Instagram." },
  { label: "2. Deposit Pre-Authorized", detail: "Stripe card hold or partial deposit locks the commitment before calendar confirmation." },
  { label: "3. 3-Way Constraint Engine", detail: "Simultaneously verifies practitioner shift, treatment room vacancy, and equipment readiness." },
  { label: "4. Digital Waiver & Intake", detail: "Medical intake questions, allergies, and consent signed before arrival." },
  { label: "5. Real-Time 2-Way Sync", detail: "Instantly synchronizes across Google Calendar, Apple, and Outlook in milliseconds." },
  { label: "6. Automated SMS Dispatch", detail: "Branded confirmation text and 24-hour reminder wave sent with one-tap reschedule rules." },
  { label: "7. Floor Execution", detail: "Reception and practitioner view identical client notes, allergies, and consult room assignments." },
  { label: "8. Timed Retention Recall", detail: "Automated aftercare check-in and rebooking prompt dispatched based on treatment cycle." },
];

const fragments = [
  { label: "Phone Tag & Text Chaos", detail: "2.5 hours lost per day rescheduling over SMS and voicemail" },
  { label: "Clipboard Intake Delays", detail: "Patients filling paper forms in waiting rooms eats into treatment time" },
  { label: "Room & Laser Collisions", detail: "Two practitioners promised the same consult room or device at 2 PM" },
  { label: "Unprotected No-Shows", detail: "An empty $180 slot with zero deposit collected is gone forever" },
];

const depth = [
  {
    eyebrow: "REAL AVAILABILITY",
    title: "Stop spending your morning untangling double-bookings.",
    copy: "Set appointment lengths, clean-down buffers, and working hours once. When a booking lands, QUE recalculates room, machine, and practitioner schedules in milliseconds. No more frantic morning staff meetings.",
    outcome: "Eliminates room collisions and scheduling conflicts completely.",
    image: CHAPTER_EVIDENCE.schedule,
  },
  {
    eyebrow: "TEAM CLARITY",
    title: "Everyone arrives knowing exactly who they are treating.",
    copy: "Practitioners access their own dedicated day view: appointments, client history, and room allocations. Ownership is locked at booking time so nobody wonders who is covering what chair.",
    outcome: "Staff arrive prepared; zero uncertainty on the floor.",
    image: CHAPTER_EVIDENCE.team,
  },
  {
    eyebrow: "NO-SHOW DEFENSE",
    title: "Cut missed appointments by up to 85% with card holds.",
    copy: "Protect your calendar. Collect full payments, percentage deposits, or card-on-file authorizations automatically when appointments are booked. Automatic SMS reminders confirm attendance 24 hours prior.",
    outcome: "Recover thousands in lost chair and room revenue every month.",
    image: CHAPTER_EVIDENCE.customers,
  },
  {
    eyebrow: "AUTOMATED REBOOKING",
    title: "Keep your chairs full without manual phone calls.",
    copy: "After every appointment, QUE queues the next action: aftercare instructions, review collection, and timely rebooking invitations timed to your service cycle.",
    outcome: "High client retention becomes an automated system, not a chore.",
    image: CHAPTER_EVIDENCE.bookings,
  },
];

const capabilities = [
  {
    icon: CalendarDays,
    label: "3-Way Availability Lock",
    copy: "Simultaneous checks for practitioner, room, and equipment before confirming.",
  },
  {
    icon: CalendarCheck,
    label: "Deposit & Card Holds",
    copy: "Stripe pre-authorization cuts no-shows and recovers late cancellation revenue.",
  },
  {
    icon: Users,
    label: "Role-Gated Workspaces",
    copy: "Staff view their schedule and client notes; owners control rates and payroll.",
  },
  { icon: MapPin, label: "Resource Sanitation Buffers", copy: "Enforce 15-minute clean-down windows automatically between procedures." },
  {
    icon: BellRing,
    label: "Two-Way SMS Reminders",
    copy: "Direct confirmation links and directions sent straight to client phones.",
  },
  { icon: Zap, label: "Smart Rebooking Cadence", copy: "Automated treatment recall reminders timed to your service cycle." },
];

const moments = [
  {
    id: "owner",
    tab: "Morning (7:30 AM)",
    headline: "See every practitioner caseload, room reservation, and deposit before doors unlock.",
    copy: "Open QUE and the entire day is already organized: who is booked, which rooms are reserved, and what deposits are secured. The operational overview eliminates the morning scramble and missing client charts.",
  },
  {
    id: "staff",
    tab: "Midday (1:15 PM)",
    headline: "When a client reschedules, the room buffer adjusts and staff are notified instantly.",
    copy: "A cancellation, a late arrival, or an extended procedure updates the floor in real time. Your assigned specialist receives the alert on their phone without the front desk shouting down the corridor.",
  },
  {
    id: "customer",
    tab: "Evening (6:00 PM)",
    headline: "Intakes filed, payments reconciled, and tomorrow's SMS waves dispatched.",
    copy: "Closing is fast and predictable. Completed treatment notes are saved, Stripe deposits are balanced, and 24-hour reminder texts for tomorrow are already queued. Staff leave on time.",
  },
];

export function QueFlagshipLanding() {
  const pageRef = React.useRef<HTMLDivElement>(null);
  const [activeChapter, setActiveChapter] = React.useState<ChapterId>("bookings");
  const [moment, setMoment] = React.useState<"owner" | "staff" | "customer">("owner");
  const active = chapters.find((chapter) => chapter.id === activeChapter) ?? chapters[0];

  React.useLayoutEffect(() => {
    const root = pageRef.current;
    if (!root) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ctx = gsap.context(() => {
      if (reduce) {
        gsap.set("[data-que-reveal]", { opacity: 1, y: 0 });
        gsap.set("[data-que-aurora]", { opacity: 1, xPercent: 0, yPercent: 0 });
        return;
      }
      gsap.fromTo(
        "[data-que-hero-line]",
        { opacity: 0, y: 14 },
        {
          opacity: 1,
          y: 0,
          duration: 0.32,
          stagger: 0.06,
          ease: "power3.out",
          delay: 0.04,
          clearProps: "transform",
        },
      );
      gsap.fromTo(
        "[data-que-reveal]:not(.que-flagship__hero-product)",
        { opacity: 0, y: 10 },
        {
          opacity: 1,
          y: 0,
          duration: 0.24,
          stagger: 0.05,
          ease: "power2.out",
          delay: 0.14,
          clearProps: "transform",
        },
      );
      gsap.fromTo(
        ".que-flagship__hero-product",
        { opacity: 0, y: 18, rotate: 0.25 },
        {
          opacity: 1,
          y: 0,
          rotate: 0,
          duration: 0.5,
          ease: "power3.out",
          delay: 0.12,
          clearProps: "transform",
        },
      );
      gsap.fromTo(
        "[data-que-aurora]",
        { opacity: 0, xPercent: 5, yPercent: -3 },
        {
          opacity: 0.92,
          xPercent: 0,
          yPercent: 0,
          duration: 0.72,
          ease: "power2.out",
          delay: 0.06,
          clearProps: "transform",
        },
      );
      gsap.fromTo(
        ".que-flagship__chain-step",
        { opacity: 0, x: -6 },
        {
          opacity: 1,
          x: 0,
          duration: 0.28,
          stagger: 0.05,
          ease: "power2.out",
          scrollTrigger: { trigger: ".que-flagship__chain", start: "top 82%", once: true },
          clearProps: "transform",
        },
      );
    }, root);
    return () => ctx.revert();
  }, []);

  React.useEffect(() => {
    const root = pageRef.current;
    if (!root) return;
    const onScroll = () => (root.dataset.scrolled = window.scrollY > 20 ? "true" : "false");
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div ref={pageRef} className="que-flagship" data-scrolled="false" data-que-page="landing">
      <div className="que-flagship__grain" aria-hidden="true" />
      <PublicSiteNav className="que-flagship__global-nav" />

      <main id="que-main-content" tabIndex={-1}>
        {/* 1. HERO */}
        <section id="hero" className="que-flagship__hero que-mesh-backdrop">
          <div className="que-flagship__hero-aurora" data-que-aurora aria-hidden="true" />
          <div className="que-flagship__container que-flagship__hero-grid">
            <div className="que-flagship__hero-copy">
              <div className="que-flagship__eyebrow que-pill-shimmer" data-que-reveal>
                <span className="que-flagship__status-dot que-icon-pulse" /> FOR APPOINTMENT & SERVICE BUSINESSES · ZERO NO-SHOWS
              </div>
              <h1>
                <span data-que-hero-line className="que-flagship__hero-line">
                  The booking engine
                </span>
                <span
                  data-que-hero-line
                  className="que-flagship__hero-line que-flagship__hero-accent"
                >
                  that runs your entire floor.
                </span>
              </h1>
              <p className="que-flagship__hero-lede" data-que-reveal>
                Stop losing revenue to missed appointments, double-booked rooms, and reception phone tag.
                QUE unifies your calendar availability, practitioner schedules, treatment room capacity,
                automated Stripe deposits, and instant SMS reminders into one calm, dependable system.
              </p>
              <div className="que-flagship__hero-actions" data-que-reveal>
                <Link
                  to="/auth"
                  search={{ mode: "signup" }}
                  className="que-flagship__primary-button"
                  onClick={() =>
                    track("public_cta_clicked", { location: "flagship_hero", action: "start" })
                  }
                >
                  Start Free 14-Day Trial <ArrowUpRight className="que-icon-hover-slide" size={16} />
                </Link>
                <a href="#system" className="que-flagship__secondary-button">
                  <CirclePlay className="que-icon-hover-spin" size={16} /> Explore Live Workflows
                </a>
              </div>
              <p className="que-flagship__hero-micro-note" data-que-reveal>
                No credit card required · 5-minute setup · Full calendar sync
              </p>
              <div className="que-flagship__signal-seam" data-que-reveal aria-hidden="true">
                <span />
                <span />
              </div>
              <div className="que-flagship__hero-meta" data-que-reveal>
                <span>
                  <Check className="que-icon-hover-bounce" size={14} /> Eliminates no-shows
                </span>
                <span>
                  <ShieldCheck className="que-icon-hover-wiggle" size={14} /> Zero double-booked rooms
                </span>
                <span>
                  <Command className="que-icon-hover-spin" size={14} /> 2-way Google/Outlook sync
                </span>
              </div>
            </div>
            <div className="que-flagship__hero-product" data-que-reveal>
              <ProductSurface caption="Live Operating Schedule & Capacity View" />
              <div className="que-flagship__hero-caption">
                <span>REAL OPERATING SURFACE / ILLUSTRATIVE</span>
                <span>
                  Live <i /> sync active
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 2. THE PROBLEM — one connected chain */}
        <section id="work-chain" className="que-flagship__chain-section" aria-labelledby="chain-title">
          <div className="que-flagship__container">
            <div className="que-flagship__section-intro" data-que-reveal>
              <p className="que-flagship__section-label">THE PROBLEM EVERY BOOKING HIDES</p>
              <h2 id="chain-title">A booking is never just a time slot.</h2>
              <p>
                Behind every appointment sits an unyielding operational chain: patient intake, practitioner shifts, consult room sanitation, Stripe deposit holds, automated SMS reminders, and post-care recalls. When any link breaks, the business loses revenue or double-books a room.
              </p>
            </div>
            <ol
              className="que-flagship__chain"
              data-que-reveal
              aria-label="The work chain behind every booking"
            >
              {chain.map((step, index) => (
                <li key={step.label} className="que-flagship__chain-step">
                  <span className="que-flagship__chain-index">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="que-flagship__chain-dot" aria-hidden="true" />
                  <strong>{step.label}</strong>
                  <span>{step.detail}</span>
                </li>
              ))}
            </ol>
            <p className="que-flagship__chain-note" data-que-reveal>
              Eight operational links, one unified record. That is the difference between a passive calendar grid and an active booking engine.
            </p>
          </div>
        </section>

        {/* 3. BEFORE / AFTER */}
        <BeforeAfterScene />

        {/* 4. PRODUCT EXPLORATION */}
        <section
          id="system"
          className="que-flagship__system que-flagship__section"
          aria-labelledby="system-title"
        >
          <div className="que-flagship__container">
            <div className="que-flagship__section-intro" data-que-reveal>
              <p className="que-flagship__section-label">THE 5 CORE WORKFLOWS</p>
              <h2 id="system-title">How QUE coordinates your entire floor.</h2>
              <p>
                Five connected operational surfaces. Select a workflow below to see how practitioners, consult rooms, equipment, and customer deposits stay locked in real time.
              </p>
            </div>
            <div className="que-flagship__chapter-layout">
              <div
                className="que-flagship__chapter-list"
                role="tablist"
                aria-label="QUE operating system chapters"
              >
                {chapters.map((chapter) => (
                  <button
                    key={chapter.id}
                    className={activeChapter === chapter.id ? "is-active" : ""}
                    type="button"
                    role="tab"
                    aria-selected={activeChapter === chapter.id}
                    onClick={() => setActiveChapter(chapter.id)}
                  >
                    <span>{chapter.eyebrow}</span>
                    <ArrowRight size={14} />
                  </button>
                ))}
              </div>
              <div className="que-flagship__chapter-detail" role="tabpanel" key={active.id}>
                <p className="que-flagship__section-label">{active.eyebrow}</p>
                <h3>{active.title}</h3>
                <p>{active.copy}</p>
                <div className="que-flagship__chapter-micro">
                  <span>
                    <Command size={14} /> Connected context
                  </span>
                  <span>
                    <Zap size={14} /> Fast by default
                  </span>
                </div>
                <EvidencePanel chapter={active.id} />
              </div>
            </div>
          </div>
        </section>

        {/* 5. HUMAN IMPACT */}
        <section
          id="impact"
          className="que-flagship__moments que-flagship__section"
          aria-labelledby="moments-title"
        >
          <div className="que-flagship__container que-flagship__moments-grid">
            <div className="que-flagship__section-intro" data-que-reveal>
              <p className="que-flagship__section-label">OPERATIONAL RHYTHM</p>
              <h2 id="moments-title">No more running the floor on memory and sticky notes.</h2>
              <p>
                The real payoff of an active booking engine is calm execution. Front desk, practitioners, and practice owners check one unified floor schedule from morning setup to evening lock-up.
              </p>
              <div
                className="que-flagship__moment-switcher"
                role="tablist"
                aria-label="Moments of the working day"
              >
                {moments.map((item) => (
                  <button
                    key={item.id}
                    className={moment === item.id ? "is-active" : ""}
                    type="button"
                    role="tab"
                    aria-selected={moment === item.id}
                    onClick={() => setMoment(item.id as "owner" | "staff" | "customer")}
                  >
                    {item.tab}
                  </button>
                ))}
              </div>
            </div>
            <div className="que-flagship__moment-detail" key={moment}>
              {moments
                .filter((m) => m.id === moment)
                .map((item) => (
                  <React.Fragment key={item.id}>
                    <p className="que-flagship__section-label">{item.tab.toUpperCase()}</p>
                    <h3>{item.headline}</h3>
                    <p>{item.copy}</p>
                    <div className="que-flagship__moment-evidence">
                      <img
                        src={PRODUCT_IMAGE_MAP[item.id as keyof typeof PRODUCT_IMAGE_MAP].src}
                        alt={PRODUCT_IMAGE_MAP[item.id as keyof typeof PRODUCT_IMAGE_MAP].alt}
                      />
                      <span>Real QUE surface, illustrative.</span>
                    </div>
                  </React.Fragment>
                ))}
            </div>
          </div>
        </section>

        {/* 6. PRODUCT DEPTH */}
        <DepthScene />

        {/* 7. VISION */}
        <VisionScene />

        {/* 8. SOLUTIONS PREVIEW */}
        <SolutionsTeaserScene />

        {/* 9. TRANSPARENT PRICING CALLOUT */}
        <PricingCalloutScene />

        {/* 10. PROOF */}
        <ProofScene />

        {/* 10. FINAL CTA */}
        <section id="conversion" className="que-flagship__closing que-flagship__section">
          <div className="que-flagship__container que-flagship__closing-inner">
            <div>
              <p className="que-flagship__section-label">UPGRADE YOUR FLOOR OPERATIONS</p>
              <h2>Stop losing billable hours to empty chairs and double-bookings.</h2>
            </div>
            <div className="que-flagship__closing-actions">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="que-flagship__primary-button"
                onClick={() =>
                  track("public_cta_clicked", { location: "flagship_closing", action: "start" })
                }
              >
                Start Free 14-Day Trial <ArrowUpRight size={17} />
              </Link>
              <Link
                to="/contact"
                className="que-flagship__secondary-button"
                onClick={() =>
                  track("public_cta_clicked", { location: "flagship_closing", action: "contact" })
                }
              >
                Talk to sales <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <footer className="que-flagship__footer que-site-palette">
        <QueSiteFooter />
      </footer>
    </div>
  );
}

function EvidencePanel({ chapter }: { chapter: string }) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const imageRef = React.useRef<HTMLImageElement>(null);
  const evidence = CHAPTER_EVIDENCE[chapter] ?? Object.values(CHAPTER_EVIDENCE)[0];

  React.useLayoutEffect(() => {
    const root = panelRef.current;
    if (!root) return;
    const ctx = gsap.context(() => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce) {
        gsap.set(panelRef.current, { opacity: 1, y: 0 });
        return;
      }
      gsap.fromTo(
        panelRef.current,
        { opacity: 0, y: 18 },
        { opacity: 1, y: 0, duration: 0.6, ease: "power3.out", clearProps: "transform" },
      );
    }, root);
    return () => ctx.revert();
  }, [chapter]);

  return (
    <div ref={panelRef} className="que-evidence-frame">
      <span className="que-evidence-frame__label">{evidence.label}</span>
      <img
        ref={imageRef}
        className="que-evidence-frame__img"
        key={evidence.src}
        src={evidence.src}
        alt={evidence.alt}
      />
      <span className="que-evidence-frame__note">Real QUE operating surface.</span>
    </div>
  );
}

function ProductSurface({ caption }: { caption: string }) {
  const [assetReady, setAssetReady] = React.useState(false);

  return (
    <figure
      className="que-product-surface que-product-surface--meridian"
      data-asset-ready={assetReady}
    >
      <div className="que-product-surface__fallback" aria-hidden="true">
        <div className="que-product-surface__fallback-bar">
          <span>TODAY'S FLOOR SCHEDULE</span>
          <i />
          <small>ACTIVE SYNC</small>
        </div>
        <div className="que-product-surface__fallback-summary">
          <span>3 Treatment Rooms Reserved</span>
          <strong>100% On-Time Appointments · Zero No-Shows</strong>
        </div>
        <div className="que-product-surface__fallback-grid">
          <div>
            <span>09:30 AM</span>
            <b />
            <em>Initial Skin Consultation · Deposit Paid ($50)</em>
          </div>
          <div>
            <span>11:00 AM</span>
            <b />
            <em>Laser Therapy (Room 2) · Room & Machine Locked</em>
          </div>
          <div>
            <span>02:15 PM</span>
            <b />
            <em>Post-Care Check-In · Intake Form Received</em>
          </div>
        </div>
      </div>
      <img
        className="que-product-surface__art"
        src="/marketing/que-hero-cinema.png"
        alt="Placeholder: High-fidelity dark mode operational calendar interface in mineral night (#07111f) with electric signal lime (#d2ff3f) accents. Shows multi-column practitioner and room allocation schedule, real-time client booking cards with live status badges (Confirmed, In-Session, Buffer), staff avatar indicators, and Stripe card deposit lock indicator. Crisp card layout, soft atmospheric glow, 16:9 aspect ratio."
        onError={(event) => {
          event.currentTarget.hidden = true;
        }}
        onLoad={(event) => {
          if (event.currentTarget.naturalWidth > 0) {
            setAssetReady(true);
          }
        }}
      />
      <figcaption>
        <span className="que-product-surface__live">
          <i /> LIVE SYSTEM VIEW
        </span>
        <strong>{caption}</strong>
        <span>One booking record. Every next action in view.</span>
      </figcaption>
    </figure>
  );
}

function BeforeAfterScene() {
  return (
    <section
      id="before-after"
      className="que-flagship__transformation que-flagship__section"
      aria-labelledby="transformation-title"
    >
      <div className="que-flagship__container que-flagship__transformation-grid">
        <div className="que-flagship__section-intro" data-que-reveal>
          <p className="que-flagship__section-label">THE SAME WORK, TWO WAYS TO RUN IT</p>
          <h2 id="transformation-title">Fragmented work becomes coordinated work.</h2>
          <p>
            Your team already does all of this — the difference is where the information lives. In
            the first model it is scattered across four tools and nobody's memory. In the second, it
            is one connected record with a clear next action.
          </p>
          <div className="que-flagship__transformation-fragments" data-que-reveal>
            {fragments.map((fragment) => (
              <span key={fragment.label}>
                {fragment.label}
                <small>{fragment.detail}</small>
              </span>
            ))}
          </div>
        </div>
        <TransformationStage />
      </div>
    </section>
  );
}

function TransformationStage() {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const dividerRef = React.useRef<HTMLDivElement>(null);
  const afterRef = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    const root = containerRef.current;
    const divider = dividerRef.current;
    const after = afterRef.current;
    if (!root || !divider || !after) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      divider.style.left = "55%";
      after.style.clipPath = "inset(0 0 0 45%)";
      return;
    }
    const ctx = gsap.context(() => {
      gsap.to(divider, {
        left: "55%",
        duration: 0.9,
        ease: "power3.inOut",
        scrollTrigger: { trigger: root, start: "top 78%", once: true },
      });
      gsap.to(after, {
        clipPath: "inset(0 55% 0 0)",
        duration: 0.9,
        ease: "power3.inOut",
        scrollTrigger: { trigger: root, start: "top 78%", once: true },
      });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <div className="que-flagship__transformation-stage" data-que-reveal>
      <div ref={containerRef} className="que-flagship__transformation-frame">
        <img
          className="que-flagship__transformation-after"
          src="/marketing/que-brand-after.png"
          alt="Placeholder: Modern unified appointment workspace in QUE. Shows synchronized calendar timeline, instant deposit statuses, staff shift assignments, and zero empty room gaps. Mineral night theme (#07111f) with vibrant lime accents, clean card borders, 16:9 aspect ratio."
        />
        <div ref={afterRef} className="que-flagship__transformation-before" aria-hidden="true">
          <img
            src="/marketing/que-brand-before.png"
            alt="Placeholder: Traditional fragmented scheduling setup before adopting QUE. Cluttered desk view with paper appointment book, contradictory handwritten notes, unread client messages on smartphone, and disjointed Excel spreadsheet. Desaturated cool grey and warning amber tones, 16:9 aspect ratio."
          />
        </div>
        <div ref={dividerRef} className="que-flagship__transformation-divider">
          <span className="que-flagship__transformation-divider-label before">BEFORE</span>
          <span className="que-flagship__transformation-divider-label after">WITH QUE</span>
        </div>
      </div>
      <div className="que-flagship__transformation-caption">
        <span>ILLUSTRATIVE OPERATING SHIFTS</span>
        <span>The work itself is the same. The clarity is not.</span>
      </div>
    </div>
  );
}

function DepthScene() {
  const rowsRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const root = rowsRef.current;
    if (!root) return;
    const ctx = gsap.context(() => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce) {
        gsap.set("[data-que-depth-row]", { opacity: 1, y: 0 });
        return;
      }
      gsap.utils.toArray<HTMLElement>("[data-que-depth-row]").forEach((row) => {
        gsap.fromTo(
          row,
          { opacity: 0, y: 26 },
          {
            opacity: 1,
            y: 0,
            duration: 0.7,
            ease: "power2.out",
            scrollTrigger: { trigger: row, start: "top 85%", once: true },
            clearProps: "transform",
          },
        );
      });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section
      id="depth"
      className="que-flagship__depth que-flagship__section"
      aria-labelledby="depth-title"
      ref={rowsRef}
    >
      <div className="que-flagship__container">
        <div className="que-flagship__section-intro" data-que-reveal>
          <p className="que-flagship__section-label">WHAT THIS ACTUALLY DOES</p>
          <h2 id="depth-title">Four capabilities that change how the day runs.</h2>
          <p>
            Not feature lists. These are the four shifts that operators notice in the first month:
            availability that maintains itself, ownership that is never ambiguous, a customer path
            that matches reality, and follow-up that never falls through the cracks.
          </p>
        </div>
        <div className="que-flagship__depth-rows">
          {depth.map((row) => (
            <article key={row.eyebrow} className="que-flagship__depth-row" data-que-depth-row>
              <div className="que-flagship__depth-copy">
                <p className="que-flagship__section-label">{row.eyebrow}</p>
                <h3>{row.title}</h3>
                <p>{row.copy}</p>
                <p className="que-flagship__depth-outcome">
                  <Check size={14} /> {row.outcome}
                </p>
              </div>
              <div className="que-flagship__depth-visual">
                <img src={row.image.src} alt={row.image.alt} loading="lazy" />
                <span>{row.image.label}</span>
              </div>
            </article>
          ))}
        </div>
        <div className="que-flagship__capabilities" data-que-reveal>
          {capabilities.map((cap) => (
            <div key={cap.label} className="que-flagship__capability">
              <cap.icon size={17} />
              <strong>{cap.label}</strong>
              <span>{cap.copy}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function VisionScene() {
  const signals = [
    {
      index: "01",
      label: "Signal",
      detail: "The booking and everything around it enters as one record.",
    },
    {
      index: "02",
      label: "Context",
      detail: "The system knows the service, the people, and the capacity.",
    },
    {
      index: "03",
      label: "Decision",
      detail: "Availability and ownership are decided by rules, not memory.",
    },
    { index: "04", label: "Action", detail: "Each role gets exactly the next step it owns." },
    { index: "05", label: "Momentum", detail: "The next visit starts before this one ends." },
  ];
  return (
    <section id="vision" className="que-flagship__vision que-flagship__section" aria-labelledby="vision-title">
      <div className="que-flagship__container que-flagship__vision-grid">
        <div className="que-flagship__section-intro" data-que-reveal>
          <p className="que-flagship__section-label">WHERE THIS IS GOING</p>
          <h2 id="vision-title">The future isn't more tools. It's better coordination.</h2>
          <p>
            Every queue of new software promises a solution; most of it just moves the coordination
            problem into another tab. QUE is built around a different idea — one record, five
            signals, a day that moves itself.
          </p>
        </div>
        <ol
          className="que-flagship__vision-chain"
          data-que-reveal
          aria-label="The coordination path from signal to momentum"
        >
          {signals.map((signal) => (
            <li key={signal.label}>
              <span className="que-flagship__vision-index">{signal.index}</span>
              <strong>{signal.label}</strong>
              <span>{signal.detail}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function SolutionsTeaserScene() {
  const solutions = [
    {
      title: "Clinics & Medspas",
      img: "/marketing/que-sol-clinics.png",
      imgAlt:
        "Placeholder: Clinical floor management interface in QUE. Displays gated medical consent forms, aesthetic treatment room allocation, Dr. Reyes consultation schedule, and Stripe deposit confirmation badge. Mineral night aesthetic (#07111f), electric lime accent, 16:9 aspect ratio.",
      copy: "Eliminate front-desk delays with gated digital consent forms, laser/treatment room capacity rules, and automatic deposit collection.",
      path: "/solutions/clinics-medspas",
    },
    {
      title: "Studios & Salons",
      img: "/marketing/que-sol-studios.png",
      imgAlt:
        "Placeholder: Salon and studio floor schedule in QUE. Shows stylist station allocations, recurring class timetable with real-time capacity meters, waitlist auto-promotion indicators, and walk-in SMS queue. Clean contrast, vibrant cyan and lime tags, 16:9 aspect ratio.",
      copy: "Zero empty class seats. Instant waitlist auto-promotion, stylist commission tracking, membership credit limits, and walk-in SMS queue.",
      path: "/solutions/studios-salons",
    },
    {
      title: "Multi-location Teams",
      img: "/marketing/que-sol-multiloc.png",
      imgAlt:
        "Placeholder: Multi-unit practice overview dashboard in QUE. Displays central treatment catalog, location-specific opening hours and practitioner overrides, and executive roll-up metrics across 5 clinic doors. Slate cards, high-contrast typography, 16:9 aspect ratio.",
      copy: "Scale from 2 to 50+ doors without chaos. Centralized master service catalog, local practitioner overrides, and executive roll-up reporting.",
      path: "/solutions/multi-location-teams",
    },
  ];
  return (
    <section
      id="solutions"
      className="que-flagship__solutions-teaser que-flagship__section"
      aria-labelledby="solutions-teaser-title"
    >
      <div className="que-flagship__container">
        <div className="que-flagship__section-intro" data-que-reveal>
          <p className="que-flagship__section-label">BUILT FOR HOW YOU ACTUALLY RUN</p>
          <h2 id="solutions-teaser-title">One system. Several ways to run it.</h2>
          <p>
            The same operating layer adapts to the rhythm of your business. Pick the story that
            sounds like yours.
          </p>
        </div>
        <div className="que-flagship__solutions-teaser-grid">
          {solutions.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className="que-flagship__solutions-teaser-card que-interactive-card"
              data-que-reveal
              onClick={() =>
                track("public_cta_clicked", { location: "flagship_solutions", path: item.path })
              }
            >
              <span className="que-flagship__solutions-teaser-visual">
                <img src={item.img} alt={item.imgAlt} loading="lazy" />
              </span>
              <span className="que-flagship__solutions-teaser-title">{item.title}</span>
              <span className="que-flagship__solutions-teaser-copy">{item.copy}</span>
              <span className="que-flagship__solutions-teaser-action">
                See how it runs <ArrowUpRight className="que-icon-hover-slide" size={15} />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function ProofScene() {
  const proofs = [
    [
      "MULTI-TENANT RUNTIME RELIABILITY",
      "Engineered on isolated multi-tenant architecture with sub-second booking latency, continuous transaction WAL logging, and strict data isolation per company.",
    ],
    [
      "PROVEN NO-SHOW ELIMINATION",
      "Clinics, studios, and salons using automated Stripe card holds and SMS reminder waves protect empty appointment slots without manual chasing.",
    ],
    [
      "ZERO INTEGRATION DELAYS",
      "Native 2-way sync with Google, Apple, and Microsoft Outlook calendars keeps external schedules locked so double-bookings can never occur.",
    ],
  ];
  return (
    <section
      id="proof"
      className="que-flagship__proof-scene que-flagship__section"
      aria-labelledby="proof-scene-title"
    >
      <div className="que-flagship__container">
        <div className="que-flagship__section-intro" data-que-reveal>
          <p className="que-flagship__section-label">ENGINEERED FOR REAL COMMERCE</p>
          <h2 id="proof-scene-title">Enterprise performance that protects your business reputation.</h2>
          <p>
            When a client books on QUE, their appointment is backed by fail-safe concurrency locks,
            verified room allocations, and sub-second confirmation.
          </p>
        </div>
        <div className="que-flagship__proof-slots">
          {proofs.map(([label, copy]) => (
            <article key={label} data-que-reveal>
              <span>{label}</span>
              <p>{copy}</p>
              <i aria-hidden="true" />
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function PricingCalloutScene() {
  return (
    <section
      id="pricing-callout"
      className="que-flagship__section"
      style={{
        background: "#FFF5F6",
        borderTop: "1px solid #FFE4E8",
        borderBottom: "1px solid #FFE4E8",
      }}
      aria-labelledby="pricing-callout-title"
    >
      <div className="que-flagship__container">
        <div className="que-flagship__section-intro" data-que-reveal>
          <div
            className="que-flagship__eyebrow que-pill-shimmer inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-wider mb-4"
            style={{ background: "#FFF5F6", border: "1px solid #FFE4E8", color: "#BE123C" }}
          >
            <span
              className="w-2 h-2 rounded-full inline-block animate-pulse"
              style={{ background: "#F43F5E" }}
            />{" "}
            SIMPLE, FLAT PRICING · ZERO TAKE RATES
          </div>
          <h2 id="pricing-callout-title" style={{ color: "#0F172A" }}>
            No percentage take-rates. No booking fees. Ever.
          </h2>
          <p style={{ color: "#334155" }}>
            Legacy platforms take 2% to 20% on every client appointment. QUE charges a flat,
            predictable monthly rate. 100% of your service revenue belongs to your practice.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 my-10" data-que-reveal>
          <div className="bg-white rounded-xl p-8 border border-[#E2E8F0] shadow-xs flex flex-col justify-between">
            <div>
              <span className="text-[14px] font-mono uppercase tracking-wider text-[#475569] font-semibold">
                Starter Studio
              </span>
              <div className="mt-4 mb-2 flex items-baseline gap-1">
                <span className="text-4xl font-bold font-display text-[#0F172A]">$29</span>
                <span className="text-sm text-[#475569]">/month</span>
              </div>
              <p className="text-sm text-[#334155] mt-2 mb-6">
                For solo practitioners, stylists, and boutique operators wanting zero no-shows.
              </p>
              <ul className="space-y-3 text-sm text-[#334155]">
                <li className="flex items-center gap-2">
                  <Check className="text-[#1877F2]" size={16} /> Up to 2 staff calendars
                </li>
                <li className="flex items-center gap-2">
                  <Check className="text-[#1877F2]" size={16} /> Automated Stripe deposit locks
                </li>
                <li className="flex items-center gap-2">
                  <Check className="text-[#1877F2]" size={16} /> 2-way Google & Outlook sync
                </li>
                <li className="flex items-center gap-2">
                  <Check className="text-[#1877F2]" size={16} /> Automated SMS reminders
                </li>
              </ul>
            </div>
            <Link
              to="/pricing"
              className="mt-8 block text-center py-3 px-4 rounded-lg font-semibold text-sm bg-[#FFFFFF] hover:bg-[#EFF6FF] text-[#0F172A] hover:text-[#1877F2] border border-[#E2E8F0] hover:border-[#1877F2] transition-colors"
            >
              Explore Plan
            </Link>
          </div>

          <div className="bg-white rounded-xl p-8 border-2 border-[#1877F2] shadow-md relative flex flex-col justify-between">
            <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-[#BE123C] text-white text-[12px] font-bold uppercase tracking-wider px-3.5 py-0.5 rounded-full shadow-xs">
              Most Popular for Clinics
            </div>
            <div>
              <span className="text-[14px] font-mono uppercase tracking-wider text-[#1877F2] font-semibold">
                Growing Practice
              </span>
              <div className="mt-4 mb-2 flex items-baseline gap-1">
                <span className="text-4xl font-bold font-display text-[#0F172A]">$79</span>
                <span className="text-sm text-[#475569]">/month</span>
              </div>
              <p className="text-sm text-[#334155] mt-2 mb-6">
                For multi-practitioner clinics, medspas, wellness practices, and busy salons.
              </p>
              <ul className="space-y-3 text-sm text-[#334155]">
                <li className="flex items-center gap-2">
                  <Check className="text-[#1877F2]" size={16} /> Up to 8 staff & treatment rooms
                </li>
                <li className="flex items-center gap-2">
                  <Check className="text-[#1877F2]" size={16} /> Room & machine collision lock
                </li>
                <li className="flex items-center gap-2">
                  <Check className="text-[#1877F2]" size={16} /> Digital intake forms & waivers
                </li>
                <li className="flex items-center gap-2">
                  <Check className="text-[#1877F2]" size={16} /> Custom branding on your domain
                </li>
              </ul>
            </div>
            <Link
              to="/auth"
              search={{ mode: "signup" }}
              className="mt-8 block text-center py-3 px-4 rounded-lg font-semibold text-sm bg-[#1877F2] hover:bg-[#0C63E4] text-white shadow-sm transition-colors"
            >
              Start 14-Day Free Trial
            </Link>
          </div>

          <div className="bg-white rounded-xl p-8 border border-[#E2E8F0] shadow-xs flex flex-col justify-between">
            <div>
              <span className="text-[14px] font-mono uppercase tracking-wider text-[#475569] font-semibold">
                Multi-Location
              </span>
              <div className="mt-4 mb-2 flex items-baseline gap-1">
                <span className="text-4xl font-bold font-display text-[#0F172A]">$199</span>
                <span className="text-sm text-[#475569]">/month</span>
              </div>
              <p className="text-sm text-[#334155] mt-2 mb-6">
                For multi-unit wellness networks, franchise studios, and regional clinical groups.
              </p>
              <ul className="space-y-3 text-sm text-[#334155]">
                <li className="flex items-center gap-2">
                  <Check className="text-[#1877F2]" size={16} /> Unlimited staff, rooms & locations
                </li>
                <li className="flex items-center gap-2">
                  <Check className="text-[#1877F2]" size={16} /> Central service catalog & roll-up
                </li>
                <li className="flex items-center gap-2">
                  <Check className="text-[#1877F2]" size={16} /> Priority 24/7 operator support
                </li>
                <li className="flex items-center gap-2">
                  <Check className="text-[#1877F2]" size={16} /> Webhooks & custom EHR integration
                </li>
              </ul>
            </div>
            <Link
              to="/pricing"
              className="mt-8 block text-center py-3 px-4 rounded-lg font-semibold text-sm bg-[#FFFFFF] hover:bg-[#EFF6FF] text-[#0F172A] hover:text-[#1877F2] border border-[#E2E8F0] hover:border-[#1877F2] transition-colors"
            >
              View Details & Features
            </Link>
          </div>
        </div>
        <div className="text-center" data-que-reveal>
          <Link
            to="/pricing"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#1877F2] hover:text-[#0C63E4]"
          >
            Compare all plan features and volume discounts <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </section>
  );
}

