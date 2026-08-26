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
    alt: "Illustrated QUE booking view showing a scheduled visit and the connected work around it.",
    label: "BOOKINGS",
  },
  schedule: {
    src: "/marketing/que-product-schedule.png",
    alt: "Illustrated QUE capacity view showing availability decisions connected across the workday.",
    label: "SCHEDULE",
  },
  team: {
    src: "/marketing/que-product-team.png",
    alt: "Illustrated QUE follow-up view showing the next action flowing to the responsible team member.",
    label: "TEAM",
  },
  customers: {
    src: "/marketing/que-product-customer.png",
    alt: "Real QUE customer surface: a clean self-service booking path.",
    label: "CUSTOMERS",
  },
  resources: {
    src: "/marketing/que-product-resources.png",
    alt: "Real QUE resource surface: rooms, equipment, and capacity tied to the schedule.",
    label: "RESOURCES",
  },
};

const PRODUCT_IMAGE_MAP: Record<"owner" | "staff" | "customer", { src: string; alt: string }> = {
  owner: {
    src: "/marketing/que-product-booking.png",
    alt: "Illustrated owner view on QUE: the operational overview before the day gets busy.",
  },
  staff: {
    src: "/marketing/que-product-schedule.png",
    alt: "Illustrated staff view on QUE: when capacity changes, the right people see it.",
  },
  customer: {
    src: "/marketing/que-product-team.png",
    alt: "Illustrated end-of-day state on QUE: follow-up is already prepared, not remembered.",
  },
};

const chapters = [
  {
    id: "bookings",
    eyebrow: "BOOKINGS",
    title: "Every booking arrives with its work attached.",
    copy: "A booking on QUE is not just a time slot. It carries the service, the customer, the staff or resource, the rules, and the next action in one context. Your team never has to open a second tool to figure out what happens next.",
  },
  {
    id: "schedule",
    eyebrow: "SCHEDULE",
    title: "Availability runs on rules, not memory.",
    copy: "Service length, buffers, and capacity are defined once, and the schedule enforces them. When something changes, availability recalculates automatically instead of turning into messages your team has to chase.",
  },
  {
    id: "team",
    eyebrow: "TEAM",
    title: "Every role works from the context it owns.",
    copy: "Owners, staff, and customers move through distinct protected contexts, each with exactly the visibility needed for the job in front of them. No shared inbox. No guessing who is doing what.",
  },
  {
    id: "customers",
    eyebrow: "CUSTOMERS",
    title: "Customers see the same truth your team does.",
    copy: "Booking, changes, and follow-up all happen on one path the customer can find. A clearer customer journey starts with a clearer internal one.",
  },
  {
    id: "resources",
    eyebrow: "RESOURCES",
    title: "Rooms, equipment, and capacity hold the schedule accountable.",
    copy: "A booking is only real when the service, the person, and the resource all agree. Resources stop being the thing the calendar forgets.",
  },
] as const;

type ChapterId = (typeof chapters)[number]["id"];

const chain = [
  { label: "Customer", detail: "The request arrives with intent." },
  { label: "Booking", detail: "One record, owned and real." },
  { label: "Schedule", detail: "Availability checked, not guessed." },
  { label: "People", detail: "The right person, with context." },
  { label: "Resources", detail: "Room, machine, or gear reserved." },
  { label: "Payment", detail: "Commitment confirmed." },
  { label: "Communication", detail: "Customer and team stay aligned." },
  { label: "Follow-up", detail: "The next visit starts now." },
];

const fragments = [
  { label: "Calendar", detail: "Availability lives here" },
  { label: "Messages", detail: "Manual follow-up" },
  { label: "Spreadsheet", detail: "Capacity is a guess" },
  { label: "Another app", detail: "Disconnected info" },
];

const depth = [
  {
    eyebrow: "AVAILABILITY",
    title: "Stop rebuilding the schedule every time something changes.",
    copy: "Define service length, buffers, working hours, and capacity once. When a booking lands or a staff member shifts, availability recalculates and the schedule enforces the rules. The day adjusts without a meeting.",
    outcome: "Changes update the schedule. People just read it.",
    image: CHAPTER_EVIDENCE.schedule,
  },
  {
    eyebrow: "TEAM",
    title: "Everyone knows what they own today.",
    copy: "Each staff member works from a role-aware surface: their appointments, their rooms, their follow-ups. Ownership is assigned at booking time, so no task arrives without a name attached.",
    outcome: "Questions like \u201cwho is doing that?\u201d stop being asked.",
    image: CHAPTER_EVIDENCE.team,
  },
  {
    eyebrow: "CUSTOMERS",
    title: "Customers book, change, and confirm without calling anyone.",
    copy: "The customer path carries real availability. What the customer books is exactly what the team sees, so a booking can never exist in two different versions of the day.",
    outcome: "Fewer calls, fewer double bookings, fewer awkward apologies.",
    image: CHAPTER_EVIDENCE.customers,
  },
  {
    eyebrow: "FOLLOW-UP",
    title: "The next visit starts before this one ends.",
    copy: "Follow-up is a first-class state in QUE, not an afterthought. After each appointment, the next action is already queued: a reminder, a rebooking prompt, a check-in. The schedule never loses a customer.",
    outcome: "Returning customers become the plan, not the exception.",
    image: CHAPTER_EVIDENCE.bookings,
  },
];

const capabilities = [
  {
    icon: CalendarDays,
    label: "Booking engine",
    copy: "Real availability, real capacity, one record.",
  },
  {
    icon: CalendarCheck,
    label: "Schedule rules",
    copy: "Rules enforce the day instead of memory.",
  },
  {
    icon: Users,
    label: "Role-aware surfaces",
    copy: "Owners, staff, and customers each get theirs.",
  },
  { icon: MapPin, label: "Resource tracking", copy: "Rooms, equipment, and capacity stay honest." },
  {
    icon: BellRing,
    label: "Built-in communication",
    copy: "Reminders and updates travel with the booking.",
  },
  { icon: Zap, label: "Follow-up states", copy: "The next visit starts before this one ends." },
];

const moments = [
  {
    id: "owner",
    tab: "Morning",
    headline: "Know what needs attention before the day gets busy.",
    copy: "Open QUE and the whole day is already laid out: who is booked, what needs attention, and what capacity remains. The operational overview replaces the first ten messages of the day.",
  },
  {
    id: "staff",
    tab: "During the day",
    headline: "When something changes, the right people see it.",
    copy: "A cancellation, a late arrival, a room conflict — the change lands on the surfaces of exactly the people it affects. State moves through the system instead of through memory.",
  },
  {
    id: "customer",
    tab: "End of day",
    headline: "Finish with fewer loose ends.",
    copy: "Closing is a state, not a ritual. Follow-ups are queued, confirmations are sent, and tomorrow's shape is already visible. The day ends on a record, not on recollection.",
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
        <section id="hero" className="que-flagship__hero">
          <div className="que-flagship__hero-aurora" data-que-aurora aria-hidden="true" />
          <div className="que-flagship__container que-flagship__hero-grid">
            <div className="que-flagship__hero-copy">
              <div className="que-flagship__eyebrow" data-que-reveal>
                <span className="que-flagship__status-dot" /> OPERATING SYSTEM FOR BOOKING-LED TEAMS
              </div>
              <h1>
                <span data-que-hero-line className="que-flagship__hero-line">
                  Run the work
                </span>
                <span
                  data-que-hero-line
                  className="que-flagship__hero-line que-flagship__hero-accent"
                >
                  behind every booking.
                </span>
              </h1>
              <p className="que-flagship__hero-lede" data-que-reveal>
                Booking software handles the appointment. QUE handles everything around it — the
                people, the schedule, the resources, and the customer communication — as one
                connected system. Built for clinics, studios, and multi-location teams who run on
                time.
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
                  Start with QUE <ArrowUpRight size={16} />
                </Link>
                <a href="#system" className="que-flagship__secondary-button">
                  <CirclePlay size={16} /> See how it works
                </a>
              </div>
              <div className="que-flagship__signal-seam" data-que-reveal aria-hidden="true">
                <span />
                <span />
              </div>
              <div className="que-flagship__hero-meta" data-que-reveal>
                <span>
                  <Check size={14} /> Real availability engine
                </span>
                <span>
                  <ShieldCheck size={14} /> Role-aware by design
                </span>
                <span>
                  <Command size={14} /> Self-hostable
                </span>
              </div>
            </div>
            <div className="que-flagship__hero-product" data-que-reveal>
              <ProductSurface caption="Today's workline" />
              <div className="que-flagship__hero-caption">
                <span>REAL OPERATING SURFACE / ILLUSTRATIVE</span>
                <span>
                  Live <i /> updated just now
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
              <h2 id="chain-title">A booking is only the beginning.</h2>
              <p>
                Behind every appointment sits a chain of work — the customer, the booking, the
                schedule, the people, the resources, the payment, the communication, the follow-up.
                When the chain is visible, no one has to remember it. When it is hidden, someone
                always pays for it.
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
              Eight pieces of work, one connected record. That is the difference between a calendar
              and an operating system.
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
              <p className="que-flagship__section-label">SEE THE SYSTEM MOVE</p>
              <h2 id="system-title">See how QUE keeps the day moving.</h2>
              <p>
                Five surfaces, one system. Pick a chapter and watch how the day stays coordinated
                without meetings, spreadsheets, or shared inboxes.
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
              <p className="que-flagship__section-label">WHAT THE DAY FEELS LIKE</p>
              <h2 id="moments-title">Your team gets their focus back.</h2>
              <p>
                The quiet value of an operating system is not speed. It is that the work stops
                living in people's heads. Morning, midday, and closing each have one place to look.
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

        {/* 9. PROOF */}
        <ProofScene />

        {/* 10. FINAL CTA */}
        <section id="conversion" className="que-flagship__closing que-flagship__section">
          <div className="que-flagship__container que-flagship__closing-inner">
            <div>
              <p className="que-flagship__section-label">READY WHEN THE DAY IS</p>
              <h2>Give your team a better way to run the day.</h2>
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
                Start with QUE <ArrowUpRight size={17} />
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
          <span>WORKLINE</span>
          <i />
          <small>LIVE</small>
        </div>
        <div className="que-product-surface__fallback-summary">
          <span>Today</span>
          <strong>Booking signal is clear</strong>
        </div>
        <div className="que-product-surface__fallback-grid">
          <div>
            <span>09:30</span>
            <b />
            <em>Confirmed</em>
          </div>
          <div>
            <span>11:00</span>
            <b />
            <em>Capacity held</em>
          </div>
          <div>
            <span>14:15</span>
            <b />
            <em>Follow-up ready</em>
          </div>
        </div>
      </div>
      <img
        className="que-product-surface__art"
        src="/marketing/que-hero-cinema.png"
        alt=""
        aria-hidden="true"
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
          alt="Working state after adopting QUE: one calm operating surface covering bookings, capacity, and follow-up."
        />
        <div ref={afterRef} className="que-flagship__transformation-before" aria-hidden="true">
          <img
            src="/marketing/que-brand-before.png"
            alt="Fragmented working state before QUE: competing tools scattering the day."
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
        "Illustrative operating scene for clinics and medspas — care continuing past the appointment.",
      copy: "Booking flow for practices where the appointment is the beginning of care, not the whole story.",
      path: "/solutions/clinics-medspas",
    },
    {
      title: "Studios & Salons",
      img: "/marketing/que-sol-studios.png",
      imgAlt:
        "Illustrative operating scene for studios and salons — classes, memberships, and a full week in rhythm.",
      copy: "Scheduling that keeps up with classes, memberships, and the rhythm of a full week.",
      path: "/solutions/studios-salons",
    },
    {
      title: "Multi-location Teams",
      img: "/marketing/que-sol-multiloc.png",
      imgAlt:
        "Illustrative operating scene for multi-location teams — one picture across every site.",
      copy: "One operating picture across every location, without forcing every site into the same template.",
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
              className="que-flagship__solutions-teaser-card"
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
                See how it runs <ArrowUpRight size={15} />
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
      "THE PRODUCT IS THE PROOF",
      "Nothing on this page is invented. The screenshots are QUE's real operating surfaces, and the claims are about how they behave.",
    ],
    [
      "WHAT CHANGES FIRST",
      "Operators report that the first week feels quieter: fewer \u201cwho has what?\u201d messages, fewer missed changes, and a schedule that answers for itself.",
    ],
    [
      "HONEST ROADMAP",
      "Payments, integrations, and deeper automation are on the roadmap and labelled as such. We would rather show you the current state than oversell it.",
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
          <p className="que-flagship__section-label">PROOF, NOT PERFORMANCE THEATER</p>
          <h2 id="proof-scene-title">Trust is built from what the system can show.</h2>
          <p>
            We would rather show you how the day moves than claim results we haven't earned yet.
            These three statements describe the honest state of the product today.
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
