import * as React from "react";
import { Link } from "@tanstack/react-router";
import { gsap } from "gsap";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  CirclePlay,
  Clock3,
  Command,
  Inbox,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { track } from "@/lib/analytics";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import {
  createRevealTimeline,
  createTransformationWipe,
  readMotionContext,
} from "@/lib/que-motion-choreography";

const EVIDENCE_MAP: Record<string, { src: string; alt: string; label: string }> = {
  capacity: {
    src: "/marketing/que-product-booking.png",
    alt: "QUE booking workspace showing today's schedule and team capacity as one operational surface.",
    label: "CAPACITY",
  },
  followUp: {
    src: "/marketing/que-product-customer.png",
    alt: "Customer-facing booking flow on QUE, showing a clean appointment path.",
    label: "CUSTOMER PATH",
  },
  authority: {
    src: "/marketing/que-product-team.png",
    alt: "Team flow surface on QUE showing role-aware coordination across staff.",
    label: "TEAM FLOW",
  },
  schedule: {
    src: "/marketing/que-product-schedule.png",
    alt: "Schedule view on QUE showing the week ahead in one connected surface.",
    label: "SCHEDULE",
  },
  resources: {
    src: "/marketing/que-product-resources.png",
    alt: "Resource library surface on QUE showing reusable planning material.",
    label: "RESOURCES",
  },
};

const ROLE_IMAGE_MAP: Record<"owner" | "staff" | "customer", { src: string; alt: string }> = {
  owner: {
    src: "/marketing/que-product-booking.png",
    alt: "Owner control view on QUE showing business-wide capacity and bookings.",
  },
  staff: {
    src: "/marketing/que-product-team.png",
    alt: "Staff flow view on QUE showing the shifts and bookings a team member owns.",
  },
  customer: {
    src: "/marketing/que-product-customer.png",
    alt: "Customer space on QUE showing a clean self-service appointment path.",
  },
};

const chapters = [
  {
    id: "capacity",
    index: "01",
    eyebrow: "CAPACITY",
    title: "See the shape of the day before it gets noisy.",
    copy: "Availability, service length, team capacity, and the next booking read as one operational surface—not four tabs competing for attention.",
  },
  {
    id: "follow-up",
    index: "02",
    eyebrow: "FOLLOW-UP",
    title: "Turn loose ends into owned decisions.",
    copy: "The work after the booking stays attached to the customer and the person responsible, so nothing disappears into a generic inbox.",
  },
  {
    id: "authority",
    index: "03",
    eyebrow: "AUTHORITY",
    title: "Give every role the context it can act on.",
    copy: "Owners, staff, and customers move through distinct protected contexts, with the right amount of visibility for the job in front of them.",
  },
] as const;

type ChapterId = (typeof chapters)[number]["id"];

export function QueFlagshipLanding() {
  const pageRef = React.useRef<HTMLDivElement>(null);
  const heroRef = React.useRef<HTMLElement>(null);
  const [activeChapter, setActiveChapter] = React.useState<ChapterId>("capacity");
  const [role, setRole] = React.useState<"owner" | "staff" | "customer">("owner");
  const active = chapters.find((chapter) => chapter.id === activeChapter) ?? chapters[0];

  React.useLayoutEffect(() => {
    const root = pageRef.current;
    if (!root) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ctx = gsap.context(() => {
      if (reduce) {
        gsap.set("[data-que-reveal]", { opacity: 1, y: 0, clipPath: "inset(0 0 0 0)" });
        return;
      }
      gsap.fromTo(
        "[data-que-hero-line]",
        { opacity: 0, y: 28, clipPath: "inset(0 0 100% 0)" },
        {
          opacity: 1,
          y: 0,
          clipPath: "inset(0 0 0% 0)",
          duration: 0.9,
          stagger: 0.11,
          ease: "power3.out",
          delay: 0.12,
        },
      );
      gsap.fromTo(
        "[data-que-reveal]",
        { opacity: 0, y: 22 },
        {
          opacity: 1,
          y: 0,
          duration: 0.75,
          stagger: 0.08,
          ease: "power2.out",
          delay: 0.28,
          clearProps: "transform",
        },
      );
      gsap.to("[data-que-pulse]", {
        x: "+=12",
        duration: 1.8,
        ease: "sine.inOut",
        repeat: -1,
        yoyo: true,
      });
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

  React.useEffect(() => {
    const root = pageRef.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const onPointer = (event: PointerEvent) => {
      const rect = root.getBoundingClientRect();
      root.style.setProperty(
        "--que-pointer-x",
        `${((event.clientX - rect.left) / rect.width) * 100}%`,
      );
      root.style.setProperty(
        "--que-pointer-y",
        `${((event.clientY - rect.top) / rect.height) * 100}%`,
      );
    };
    root.addEventListener("pointermove", onPointer);
    return () => root.removeEventListener("pointermove", onPointer);
  }, []);

  return (
    <div ref={pageRef} className="que-flagship" data-scrolled="false">
      <a className="que-flagship__skip" href="#flagship-main">
        Skip to content
      </a>
      <div className="que-flagship__grain" aria-hidden="true" />
      <PublicSiteNav className="que-flagship__global-nav" />

      <main id="flagship-main" tabIndex={-1}>
        <section ref={heroRef} className="que-flagship__hero">
          <div className="que-flagship__hero-backdrop" aria-hidden="true">
            <img
              className="que-flagship__hero-cinema"
              src="/marketing/que-hero-cinema.png"
              alt=""
              aria-hidden="true"
              loading="eager"
            />
          </div>
          <div className="que-flagship__container que-flagship__hero-grid">
            <div className="que-flagship__hero-copy">
              <div className="que-flagship__eyebrow" data-que-reveal>
                <span className="que-flagship__status-dot" /> OPERATING SYSTEM FOR TIME-BASED TEAMS
              </div>
              <h1>
                <span data-que-hero-line>Make the day</span>
                <span data-que-hero-line className="que-flagship__hero-accent">
                  feel obvious.
                </span>
              </h1>
              <p className="que-flagship__hero-lede" data-que-reveal>
                QUE brings bookings, capacity, people, and follow-up into one calm operating
                rhythm—so teams can spend less time finding the work and more time moving it
                forward.
              </p>
              <div className="que-flagship__hero-actions" data-que-reveal>
                <Link
                  to="/auth"
                  className="que-flagship__primary-button"
                  onClick={() =>
                    track("public_cta_clicked", { location: "flagship_hero", action: "start" })
                  }
                >
                  Start with QUE <ArrowUpRight size={17} />
                </Link>
                <a href="#system" className="que-flagship__secondary-button">
                  <CirclePlay size={16} /> See the operating pattern
                </a>
              </div>
              <div className="que-flagship__hero-meta" data-que-reveal>
                <span>
                  <Check size={14} /> Start from a real workspace
                </span>
                <span>
                  <ShieldCheck size={14} /> Role-aware by design
                </span>
              </div>
            </div>
            <div className="que-flagship__hero-product" data-que-reveal>
              <ProductSurface chapter={activeChapter} role={role} />
              <div className="que-flagship__hero-caption">
                <span>OPERATING SURFACE / ILLUSTRATIVE</span>
                <span>
                  Live orientation <i />
                </span>
              </div>
            </div>
          </div>
          <div className="que-flagship__scroll-cue" aria-hidden="true">
            <span>SCROLL TO EXPLORE</span>
            <ChevronDown size={15} />
          </div>
        </section>

        <section id="proof" className="que-flagship__proof-band">
          <div className="que-flagship__container que-flagship__proof-grid">
            <p className="que-flagship__section-label" data-que-reveal>
              THE SIGNAL UNDER THE WORK
            </p>
            <div className="que-flagship__proof-statement" data-que-reveal>
              <strong>One operating rhythm.</strong>
              <span>Fewer scans. Fewer handoffs. A clearer next move.</span>
            </div>
            <div className="que-flagship__proof-numbers" data-que-reveal>
              <span>
                <b>01</b> Schedule
              </span>
              <span>
                <b>02</b> Capacity
              </span>
              <span>
                <b>03</b> Follow-up
              </span>
            </div>
          </div>
        </section>

        <TransformationScene />

        <section id="system" className="que-flagship__system que-flagship__section">
          <div className="que-flagship__container">
            <div className="que-flagship__section-intro" data-que-reveal>
              <p className="que-flagship__section-label">A SYSTEM, NOT A STACK</p>
              <h2>See the work change state.</h2>
              <p>
                Every booking creates a chain of decisions. QUE keeps the chain visible, owned, and
                ready for the next person to act.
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
                    <span>{chapter.index}</span>
                    <span>{chapter.eyebrow}</span>
                    <ArrowUpRight size={15} />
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

        <WorkflowScene />

        <section id="roles" className="que-flagship__roles que-flagship__section">
          <div className="que-flagship__container que-flagship__roles-grid">
            <div className="que-flagship__section-intro" data-que-reveal>
              <p className="que-flagship__section-label">ONE IDENTITY. CLEAR CONTEXT.</p>
              <h2>Everyone sees the work they can move.</h2>
              <p>
                Owners direct the business. Staff run the day. Customers get a clean appointment
                path. The system stays connected without making every role share one screen.
              </p>
              <div className="que-flagship__role-switcher" role="tablist" aria-label="Role views">
                {(["owner", "staff", "customer"] as const).map((item) => (
                  <button
                    key={item}
                    className={role === item ? "is-active" : ""}
                    type="button"
                    role="tab"
                    aria-selected={role === item}
                    onClick={() => setRole(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
            <div className="que-flagship__role-preview" data-que-reveal>
              <div className="que-flagship__role-preview-head">
                <span>
                  <span className="que-flagship__status-dot" />{" "}
                  {role === "owner"
                    ? "OWNER CONTROL"
                    : role === "staff"
                      ? "STAFF FLOW"
                      : "CUSTOMER SPACE"}
                </span>
                <span>Protected context</span>
              </div>
              <div className="que-evidence-frame">
                <img
                  className="que-evidence-frame__img"
                  src={ROLE_IMAGE_MAP[role].src}
                  alt={ROLE_IMAGE_MAP[role].alt}
                />
              </div>
              <p className="que-flagship__role-evidence-note">Illustrative role surface.</p>
            </div>
          </div>
        </section>

        <SystemsMapScene />

        <SolutionsTeaserScene />

        <PricingTeaserScene />

        <ResourcesTeaserScene />

        <section className="que-flagship__visual-interlude" aria-label="QUE visual statement">
          <div className="que-flagship__visual-image">
            <img
              className="que-flagship__visual-image-img"
              src="/marketing/que-brand-flow.png"
              alt="Abstract QUE brand-flow visualization of time moving through one calm operating surface."
            />
          </div>
          <div className="que-flagship__container que-flagship__visual-copy">
            <p className="que-flagship__section-label">THE POINT OF CONTROL</p>
            <h2>Make the next decision easier to see.</h2>
            <div className="que-flagship__visual-side">
              A good operating surface does not ask for attention. It returns it.
            </div>
          </div>
        </section>

        <ProofScene />

        <section className="que-flagship__closing que-flagship__section">
          <div className="que-flagship__container que-flagship__closing-inner">
            <div>
              <p className="que-flagship__section-label">READY WHEN THE DAY IS</p>
              <h2>Build a clearer way to run time.</h2>
            </div>
            <Link to="/auth" className="que-flagship__primary-button">
              Start with QUE <ArrowUpRight size={17} />
            </Link>
          </div>
        </section>
      </main>
      <footer className="que-flagship__footer que-site-palette">
        <QueSiteFooter />
      </footer>
    </div>
  );
}

function TransformationScene() {
  const fragments = [
    { label: "Calendar", detail: "Availability" },
    { label: "Messages", detail: "Follow-up" },
    { label: "Spreadsheet", detail: "Capacity" },
    { label: "Notes", detail: "Ownership" },
  ];
  return (
    <section
      className="que-flagship__transformation que-flagship__section"
      aria-labelledby="transformation-title"
    >
      <div className="que-flagship__container que-flagship__transformation-grid">
        <div className="que-flagship__section-intro" data-que-reveal>
          <p className="que-flagship__section-label">FROM FRAGMENTED TO OBVIOUS</p>
          <h2 id="transformation-title">The work is already connected. The tools are not.</h2>
          <p>
            Calendar, messages, spreadsheets, and notes each carry part of the day. QUE starts with
            the real shape of the work—bookings, people, capacity, and follow-up—and makes the
            handoff visible.
          </p>
          <div
            className="que-flagship__transformation-fragments"
            aria-label="Fragmented tools being replaced"
          >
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

  React.useLayoutEffect(() => {
    const root = containerRef.current;
    const divider = dividerRef.current;
    if (!root || !divider) return;
    const { reduced } = readMotionContext();
    if (!reduced) {
      const handle = window.setTimeout(() => {
        createTransformationWipe({
          container: root,
          divider,
          revealSide: "after",
          positionRatio: 0.55,
        });
      }, 380);
      return () => window.clearTimeout(handle);
    }
  }, []);

  return (
    <div className="que-flagship__transformation-stage" data-que-reveal>
      <div ref={containerRef} className="que-flagship__transformation-frame" data-que-wipe>
        <img
          className="que-flagship__transformation-after"
          src="/marketing/que-brand-after.png"
          alt="Working state after adopting QUE: one calm operating surface covering bookings, capacity, and follow-up."
        />
        <div className="que-flagship__transformation-before" aria-hidden="true">
          <img
            src="/marketing/que-brand-before.png"
            alt="Fragmented working state before QUE: competing tools scattering the day."
          />
        </div>
        <div ref={dividerRef} className="que-flagship__transformation-divider" aria-hidden="true">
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

function WorkflowScene() {
  const steps = [
    ["01", "Booking created"],
    ["02", "Availability checked"],
    ["03", "Team notified"],
    ["04", "Customer updated"],
    ["05", "Operations synchronized"],
  ];
  return (
    <section
      id="workflow"
      className="que-flagship__workflow que-flagship__section"
      aria-labelledby="workflow-title"
    >
      <div className="que-flagship__container que-flagship__workflow-grid">
        <div className="que-flagship__workflow-copy" data-que-reveal>
          <p className="que-flagship__section-label">HOW IT MOVES</p>
          <h2 id="workflow-title">A booking is not a moment. It is a chain of decisions.</h2>
          <p>
            Keep the chain observable, owned, and ready for the next person to act—without asking
            the team to reconcile five separate systems.
          </p>
          <Link to="/auth" className="que-flagship__text-action">
            See the operating pattern <ArrowUpRight size={15} />
          </Link>
        </div>
        <ol className="que-flagship__workflow-list" aria-label="QUE booking workflow">
          {steps.map(([index, label], stepIndex) => (
            <li key={label} data-que-reveal>
              <span className="que-flagship__workflow-index">{index}</span>
              <span className="que-flagship__workflow-label">{label}</span>
              <span
                className={`que-flagship__workflow-status ${stepIndex === steps.length - 1 ? "is-final" : ""}`}
              >
                {stepIndex === steps.length - 1 ? "Ready" : "Connected"}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function SystemsMapScene() {
  const systems = [
    "Bookings",
    "Scheduling",
    "Communication",
    "Resources",
    "Automation",
    "Visibility",
  ];
  return (
    <section
      className="que-flagship__systems-map que-flagship__section"
      aria-labelledby="systems-map-title"
    >
      <div className="que-flagship__container">
        <div className="que-flagship__systems-head" data-que-reveal>
          <div>
            <p className="que-flagship__section-label">THE SYSTEMS MAP</p>
            <h2 id="systems-map-title">One signal across the work.</h2>
          </div>
          <p>
            Connect the parts that shape the booking experience without turning the team’s day into
            an integration project.
          </p>
        </div>
        <div className="que-flagship__systems-canvas" data-que-reveal>
          <div className="que-flagship__systems-core">
            <span className="que-flagship__status-dot" /> QUE <small>OPERATIONS LAYER</small>
          </div>
          {systems.map((system, index) => (
            <div className={`que-flagship__system-node node-${index + 1}`} key={system}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              {system}
            </div>
          ))}
          <svg className="que-flagship__systems-lines" viewBox="0 0 900 420" aria-hidden="true">
            {systems.map((_, index) => (
              <path
                key={index}
                d={`M450 210 C ${300 + index * 20} ${110 + index * 12}, ${140 + index * 110} ${80 + index * 42}, ${90 + index * 130} ${70 + index * 52}`}
              />
            ))}
          </svg>
        </div>
      </div>
    </section>
  );
}

function SolutionsTeaserScene() {
  const solutions = [
    {
      title: "Clinics & Medspas",
      copy: "Booking flow for practices where the appointment is the beginning of care, not the whole story.",
      path: "/solutions/clinics-medspas",
    },
    {
      title: "Studios & Salons",
      copy: "Scheduling that keeps up with classes, memberships, and the rhythm of a full week.",
      path: "/solutions/studios-salons",
    },
    {
      title: "Multi-location Teams",
      copy: "One operating picture across every location, without forcing every site into the same template.",
      path: "/solutions/multi-location-teams",
    },
  ];
  return (
    <section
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

function PricingTeaserScene() {
  return (
    <section
      className="que-flagship__pricing-teaser que-flagship__section"
      aria-labelledby="pricing-teaser-title"
    >
      <div className="que-flagship__container que-flagship__pricing-teaser-grid">
        <div className="que-flagship__section-intro" data-que-reveal>
          <p className="que-flagship__section-label">PRICING THAT STAYS OUT OF THE WAY</p>
          <h2 id="pricing-teaser-title">Start from a real workspace, not a pricing maze.</h2>
          <p>
            Plans scale with the size of the team and the number of locations, not with feature
            gates that punish growth.
          </p>
          <Link
            to="/pricing"
            className="que-flagship__text-action"
            onClick={() => track("public_cta_clicked", { location: "flagship_pricing" })}
          >
            Compare plans <ArrowUpRight size={15} />
          </Link>
        </div>
        <div className="que-flagship__pricing-teaser-tiers" data-que-reveal>
          {[
            ["Starter", "One team. Full operating surface."],
            ["Team", "Staff, capacity, and follow-up, coordinated."],
            ["Locations", "Every site on the same operating picture."],
          ].map(([tier, copy]) => (
            <div key={tier} className="que-flagship__pricing-teaser-tier">
              <b>{tier}</b>
              <span>{copy}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ResourcesTeaserScene() {
  const resources = [
    {
      title: "Documentation",
      copy: "Bookings, scheduling, customers, embeds, API, webhooks, self-hosting.",
      path: "/documentation",
    },
    {
      title: "From the blog",
      copy: "How operators run scheduling without drowning in tools.",
      path: "/blog",
    },
    {
      title: "Guides & resources",
      copy: "Reference material for setting up and growing a time-based business.",
      path: "/resources",
    },
  ];
  return (
    <section
      className="que-flagship__resources-teaser que-flagship__section"
      aria-labelledby="resources-teaser-title"
    >
      <div className="que-flagship__container">
        <div className="que-flagship__section-intro" data-que-reveal>
          <p className="que-flagship__section-label">LEARN BEFORE YOU COMMIT</p>
          <h2 id="resources-teaser-title">Read the way the system thinks.</h2>
          <p>
            Documentation, editorial, and guides — everything here is written for operators, not for
            search engines.
          </p>
        </div>
        <div className="que-flagship__resources-teaser-grid">
          {resources.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className="que-flagship__resources-teaser-card"
              data-que-reveal
              onClick={() =>
                track("public_cta_clicked", { location: "flagship_resources", path: item.path })
              }
            >
              <span className="que-flagship__resources-teaser-title">{item.title}</span>
              <span className="que-flagship__resources-teaser-copy">{item.copy}</span>
              <span className="que-flagship__resources-teaser-action">
                Read <ArrowUpRight size={15} />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function EvidencePanel({ chapter }: { chapter: string }) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const imageRef = React.useRef<HTMLImageElement>(null);
  const evidence = EVIDENCE_MAP[chapter] ?? EVIDENCE_MAP.capacity;

  React.useLayoutEffect(() => {
    const root = panelRef.current;
    if (!root) return;
    const timeline = createRevealTimeline(root, {
      delayMs: 0,
      distancePx: 18,
      opacity: [0, 1],
    });
    return () => {
      timeline.kill();
    };
  }, [evidence.src]);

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
      <span className="que-evidence-frame__note">Illustrative operational surface.</span>
    </div>
  );
}

function ProofScene() {
  const slots = [
    [
      "WHAT VISITORS LOOK FOR FIRST",
      "Real numbers arrive here when customers approve them. Until then, the interface itself is the evidence.",
    ],
    [
      "WHAT OPERATORS REPORT",
      "Coordinating a day no longer means asking three people and checking two calendars. That is the first thing that changes.",
    ],
    [
      "WHAT THE PRODUCT SHOWS",
      "Live availability, owned commitments, and follow-up in one surface. Nothing on this page is a stock photo.",
    ],
  ];
  return (
    <section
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
          {slots.map(([label, copy]) => (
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

function ProductSurface({
  chapter,
  role,
  compact = false,
}: {
  chapter: string;
  role: string;
  compact?: boolean;
}) {
  const title =
    role === "customer"
      ? "Appointment space"
      : chapter === "follow-up"
        ? "Follow-up queue"
        : chapter === "authority"
          ? "Team flow"
          : "Today’s workline";
  return (
    <div className={`que-product-surface ${compact ? "is-compact" : ""}`}>
      <div className="que-product-surface__top">
        <span className="que-product-surface__brand">
          <span className="que-product-surface__mark" /> QUE
        </span>
        <span className="que-product-surface__top-tools">
          <span />
          <span />
          <span />
        </span>
      </div>
      <div className="que-product-surface__body">
        <aside>
          <span className="is-current">
            <CalendarDays size={14} /> Workline
          </span>
          <span>
            <Inbox size={14} /> Inbox
          </span>
          <span>
            <Users size={14} /> Team
          </span>
        </aside>
        <div className="que-product-surface__main">
          <div className="que-product-surface__heading">
            <div>
              <small>{role === "customer" ? "YOUR BOOKING" : "MONDAY / 09:42"}</small>
              <strong>{title}</strong>
            </div>
            <span className="que-product-surface__live">
              <i /> LIVE
            </span>
          </div>
          <div className="que-product-surface__timeline">
            <span className="que-product-surface__line" />
            <span className="que-product-surface__block is-done">
              09:00 <b>Morning intake</b>
              <em>Complete</em>
            </span>
            <span className="que-product-surface__block is-active" data-que-pulse>
              10:30 <b>{role === "customer" ? "Choose a time" : "Team capacity review"}</b>
              <em>{role === "customer" ? "Available" : "Needs attention"}</em>
            </span>
            <span className="que-product-surface__block">
              13:00 <b>{chapter === "follow-up" ? "Follow-up window" : "Client session"}</b>
              <em>Next</em>
            </span>
          </div>
        </div>
      </div>
      <div className="que-product-surface__footer">
        <span>
          <Clock3 size={13} /> Updated just now
        </span>
        <span>
          <Sparkles size={13} /> Deliberate by design
        </span>
      </div>
    </div>
  );
}
