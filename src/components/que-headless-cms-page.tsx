/**
 * QUE Headless CMS page (/platform/headless-cms) — product experience,
 * per pasted_content_11.txt. 22 beats: hero → the problem → core idea →
 * what headless means → why a business wants this → product visual selector →
 * content model → editorial experience → brand control → developer flow →
 * API/data flow → composable progression → booking-engine bridge →
 * operations connection → before/after → who this is for → honest fit →
 * technical trust → performance → future vision → FAQ → final CTA.
 *
 * Same global shell as homepage/Features/Booking Engine/Why QUE:
 * PublicSiteNav + QueSiteFooter, flagship design tokens, flagship typography
 * and buttons, and the que-motion-choreography layer for motion that explains
 * separation, flow, composition, publishing and data delivery only.
 *
 * Every capability described here is verified against the product codebase:
 * tenant pages on custom domains (pages.public.functions.ts — getTenantPage
 * with block rendering and SEO overrides), the pages layer (draft, scheduled
 * publish, publish, unpublish, versioned rollback), the CMS layer
 * (cms.functions.ts — posts, versions, regeneration jobs, media), the embed
 * widget (embed.$.ts — postMessage API, branded embeds), pipeline-connected
 * forms (marketing.lead.ts / newsletter.subscribe.ts), webhooks and
 * multi-tenant isolation. No fabricated SDKs, no invented metrics.
 */
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  Code2,
  Database,
  Globe,
  Layers,
  Lock,
  PenLine,
  Phone,
  ShieldCheck,
  SquareStack,
  Users,
  X,
} from "lucide-react";
import { track } from "@/lib/analytics";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import {
  createRevealTimeline,
  createOperationalFlow,
  readMotionContext,
  drawSignalPath,
} from "@/lib/que-motion-choreography";

gsap.registerPlugin(ScrollTrigger);

/* ------------------------------------------------------------------ data */

const VISUALS = {
  customer: {
    src: "/marketing/que-product-customer.png",
    alt: "The customer-facing booking surface: service selection, real availability and confirmation on one responsive surface.",
    label: "QUE — CUSTOMER SURFACE",
  },
  schedule: {
    src: "/marketing/que-product-schedule.png",
    alt: "The QUE schedule surface: what is booked now, what is next, and what is at risk in one view.",
    label: "QUE — OPERATIONAL VIEW",
  },
  team: {
    src: "/marketing/que-product-team.png",
    alt: "The QUE team surface: staff availability, assignments and upcoming bookings in one place.",
    label: "QUE — TEAM SURFACE",
  },
  flow: {
    src: "/marketing/que-brand-flow.png",
    alt: "The QUE signal flow: one booking moving through content, people, resources and follow-up.",
    label: "QUE — SIGNAL FLOW",
  },
  booking: {
    src: "/marketing/que-product-booking.png",
    alt: "A QUE booking record: customer, service, time, staff, resource, payment and status in one context.",
    label: "QUE — BOOKING RECORD",
  },
  resources: {
    src: "/marketing/que-product-resources.png",
    alt: "Rooms, equipment and capacity tied to the QUE schedule with competing bookings visible.",
    label: "QUE — RESOURCE SURFACE",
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
      className={`que-flagship__section que-hcms-page__section que-hcms-page__section--${accent} ${className ?? ""}`}
      aria-labelledby={id ? `${id}-title` : undefined}
    >
      <div className="que-flagship__container que-hcms-page__container">
        {children}
      </div>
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
    <div className="que-flagship__section-intro que-hcms-page__reveal">
      <p className="que-flagship__section-label">{label}</p>
      <h2>{title}</h2>
      {lead && <p>{lead}</p>}
    </div>
  );
}

/* 1 — Hero: YOUR EXPERIENCE layer (customizable) over the QUE PLATFORM. */
function LayeredHero() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const layers = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__layer");
    if (reduced) return;
    const tl = createRevealTimeline(layers, {
      direction: "none",
      fromScale: 0.96,
      staggerMs: 140,
      delayMs: 300,
      durationMs: 850,
    });
    return () => {
      tl.kill();
    };
  }, []);
  return (
    <div ref={ref} className="que-hcms-page__layers" aria-label="Your customizable experience layer above the QUE platform">
      <div className="que-hcms-page__layer que-hcms-page__layer--top">
        <span className="que-hcms-page__layer-tag">YOUR EXPERIENCE</span>
        <div className="que-hcms-page__layer-row">
          <span>Website</span>
          <span>App</span>
          <span>Portal</span>
        </div>
        <p className="que-hcms-page__layer-note">
          Your design. Your brand. Your rules. Change it as often as you like —
          the layer below does not notice.
        </p>
      </div>
      <div className="que-hcms-page__layer-connector" aria-hidden="true">
        <span className="que-hcms-page__connector-line" />
        <span className="que-hcms-page__connector-label">API · DATA</span>
      </div>
      <div className="que-hcms-page__layer que-hcms-page__layer--bottom">
        <span className="que-hcms-page__layer-tag">QUE PLATFORM</span>
        <div className="que-hcms-page__layer-row">
          <span>Content</span>
          <span>Bookings</span>
          <span>Customers</span>
        </div>
        <p className="que-hcms-page__layer-note">
          The operational core: availability, resources, schedules, versions and
          the truth about your business. Stable, powerful, never stale.
        </p>
      </div>
    </div>
  );
}

/* 2 — Closed system vs open system. */
function SystemCompare() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const cols = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__sys-col");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(cols), stepDurationMs: 480 });
  }, []);
  return (
    <div ref={ref} className="que-hcms-page__sys" aria-label="Closed system versus open system">
      <div className="que-hcms-page__sys-col que-hcms-page__sys-col--closed">
        <p className="que-hcms-page__sys-head">A closed platform gives you</p>
        <ul>
          {[
            "Their interface, their colors",
            "Their navigation, their structure",
            "Their limits on workflow",
            "Your content, arranged by template",
          ].map((line) => (
            <li key={line}>
              <X size={13} strokeWidth={2.6} aria-hidden="true" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="que-hcms-page__sys-col que-hcms-page__sys-col--open">
        <p className="que-hcms-page__sys-head">
          <Layers size={13} strokeWidth={2.6} aria-hidden="true" /> QUE gives you
        </p>
        <ul>
          {[
            "Any interface your team can build",
            "Any brand, any domain, any stack",
            "Any workflow the data supports",
            "The same operational truth underneath",
          ].map((line) => (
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

/* 3 — Core idea: experience layer / API / QUE platform. */
function SeparationDiagram() {
  const ref = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    if (reduced) return;
    const top = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__sep-top");
    const tl = createRevealTimeline(top, { direction: "up", distancePx: 14, staggerMs: 90, delayMs: 80 });
    if (svgRef.current) {
      svgRef.current.querySelectorAll<SVGPathElement>("path").forEach((path) => {
        tl.add(drawSignalPath(path, { durationMs: 900 }), 0.5);
      });
    }
    return () => {
      tl.kill();
    };
  }, []);
  return (
    <div ref={ref} className="que-hcms-page__sep" aria-label="Experience layer separated from the QUE platform by the API">
      <svg ref={svgRef} className="que-hcms-page__sep-lines" viewBox="0 0 600 40" aria-hidden="true">
        <path d="M 300 4 L 300 36" />
      </svg>
      <div className="que-hcms-page__sep-top">
        <span className="que-hcms-page__sep-tag">CUSTOMER EXPERIENCE</span>
        <ul className="que-hcms-page__sep-items">
          {["Website", "Mobile app", "Portal", "Custom booking flow", "Brand experience"].map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </div>
      <div className="que-hcms-page__sep-mid" aria-hidden="true">
        <span className="que-hcms-page__sep-api">API · DATA</span>
      </div>
      <div className="que-hcms-page__sep-bottom">
        <span className="que-hcms-page__sep-tag">QUE PLATFORM</span>
        <ul className="que-hcms-page__sep-items">
          {["Content", "Bookings", "Customers", "Availability", "Resources", "Operational data"].map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* 4 — Traditional vs headless comparison. */
function HeadlessCompare() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const cols = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__hl-col");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(cols), stepDurationMs: 500 });
  }, []);
  return (
    <div ref={ref} className="que-hcms-page__hl" aria-label="Traditional system versus headless system">
      <div className="que-hcms-page__hl-col que-hcms-page__hl-col--traditional">
        <p className="que-hcms-page__hl-head">Traditional</p>
        <div className="que-hcms-page__hl-blocks">
          <span>Interface</span>
          <span>System</span>
          <span>Content</span>
        </div>
        <p className="que-hcms-page__hl-note">
          Tied together. Change one part of the experience and the platform
          decides what else can change with it.
        </p>
      </div>
      <div className="que-hcms-page__hl-col que-hcms-page__hl-col--headless">
        <p className="que-hcms-page__hl-head">
          <SquareStack size={13} strokeWidth={2.6} aria-hidden="true" /> Headless
        </p>
        <div className="que-hcms-page__hl-chain">
          <span>Content + data</span>
          <ArrowDown size={13} strokeWidth={2.6} aria-hidden="true" />
          <span>API</span>
          <ArrowDown size={13} strokeWidth={2.6} aria-hidden="true" />
          <span>Your experience</span>
        </div>
        <p className="que-hcms-page__hl-note">
          The content layer serves; your presentation layer stays sovereign.
          Either side can evolve without the other asking permission.
        </p>
      </div>
    </div>
  );
}

/* 5 — Same QUE data, presented four ways. */
const SURFACES = [
  {
    key: "website",
    title: "Your website",
    tag: "WEB",
    lines: ["Service pages rendered live", "Real prices, real staff", "Your brand, your shell"],
  },
  {
    key: "mobile",
    title: "A mobile app",
    tag: "MOBILE",
    lines: ["Booking in your own app", "Live availability", "Push-ready data"],
  },
  {
    key: "portal",
    title: "A client portal",
    tag: "PORTAL",
    lines: ["Repeat visitors, fast", "Their history, their slots", "Account continuity"],
  },
  {
    key: "embedded",
    title: "An embedded flow",
    tag: "EMBED",
    lines: ["Booking inside any page", "Matches your page, not ours", "One widget, real engine"],
  },
] as const;

function UseCaseSelector() {
  const [active, setActive] = useState<(typeof SURFACES)[number]["key"]>("website");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const card = ref.current.querySelector<HTMLElement>(".que-hcms-page__uc-card");
    if (!card) return;
    const { reduced } = readMotionContext();
    if (reduced) return;
    gsap.fromTo(
      card,
      { y: 10, opacity: 0.25 },
      { y: 0, opacity: 1, duration: 0.45, ease: "power2.out" },
    );
  }, [active]);
  return (
    <div ref={ref} className="que-hcms-page__uc" aria-label="One QUE foundation serving multiple customer experiences">
      <div className="que-hcms-page__uc-tabs" role="tablist" aria-label="Customer experience surfaces">
        {SURFACES.map((s) => (
          <button
            key={s.key}
            role="tab"
            aria-selected={active === s.key}
            className={`que-hcms-page__uc-tab ${active === s.key ? "que-hcms-page__uc-tab--active" : ""}`}
            onClick={() => setActive(s.key)}
          >
            {s.title}
          </button>
        ))}
      </div>
      <div className="que-hcms-page__uc-card" aria-live="polite">
        <div className="que-hcms-page__uc-card-visual">
          {SURFACES.map((s) => (
            <div
              key={s.key}
              className={`que-hcms-page__uc-visual que-hcms-page__uc-visual--${s.key} ${active === s.key ? "que-hcms-page__uc-visual--active" : ""}`}
              aria-hidden={active !== s.key}
            >
              <span className="que-hcms-page__uc-visual-tag">{s.tag}</span>
              {s.key === "website" && (
                <>
                  <span className="que-hcms-page__uc-visual-browser">
                    <span aria-hidden="true" className="que-hcms-page__uc-dots">
                      <i /><i /><i />
                    </span>
                    yourstudio.com/services
                  </span>
                  <span className="que-hcms-page__uc-visual-grid">
                    <i /><i /><i /><i /><i /><i />
                  </span>
                </>
              )}
              {s.key === "mobile" && (
                <span className="que-hcms-page__uc-visual-phone">
                  <i className="que-hcms-page__uc-phone-slot" />
                  <i className="que-hcms-page__uc-phone-slot" />
                  <i className="que-hcms-page__uc-phone-cta" />
                </span>
              )}
              {s.key === "portal" && (
                <span className="que-hcms-page__uc-visual-portal">
                  <i className="que-hcms-page__uc-portal-row" />
                  <i className="que-hcms-page__uc-portal-row" />
                  <i className="que-hcms-page__uc-portal-cta" />
                </span>
              )}
              {s.key === "embedded" && (
                <span className="que-hcms-page__uc-visual-embed">
                  <i className="que-hcms-page__uc-embed-page" />
                  <span className="que-hcms-page__uc-embed-widget">
                    <i className="que-hcms-page__uc-embed-slots">
                      <i /><i /><i />
                    </i>
                    <i className="que-hcms-page__uc-embed-btn" />
                  </span>
                </span>
              )}
            </div>
          ))}
        </div>
        <div className="que-hcms-page__uc-body">
          <p className="que-hcms-page__uc-title">{SURFACES.find((s) => s.key === active)?.title}</p>
          <ul>
            {SURFACES.find((s) => s.key === active)?.lines.map((line) => (
              <li key={line}>
                <Check size={13} strokeWidth={2.6} aria-hidden="true" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/* 6 — The content model: services, staff, locations, prices → everywhere. */
function ContentModelFlow() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const nodes = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__cm-node");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(nodes), stepDurationMs: 360 });
  }, []);
  const sources = ["Services", "Staff", "Locations", "Prices", "Hours", "Pages"];
  const targets = ["Website", "App", "Booking flow", "Portal", "Search listings", "Social links"];
  return (
    <div ref={ref} className="que-hcms-page__cm" aria-label="One content model feeding every customer experience">
      <div className="que-hcms-page__cm-group que-hcms-page__cm-group--source">
        <p className="que-hcms-page__cm-head">THE MODEL</p>
        <ul className="que-hcms-page__cm-nodes">
          {sources.map((s) => (
            <li key={s} className="que-hcms-page__cm-node">
              <Lock size={12} strokeWidth={2.4} aria-hidden="true" />
              {s}
            </li>
          ))}
        </ul>
      </div>
      <div className="que-hcms-page__cm-connector" aria-hidden="true">
        <span className="que-hcms-page__cm-connector-label">ONE SOURCE · EVERY SURFACE</span>
      </div>
      <div className="que-hcms-page__cm-group que-hcms-page__cm-group--target">
        <p className="que-hcms-page__cm-head">EVERY EXPERIENCE READS IT</p>
        <ul className="que-hcms-page__cm-nodes">
          {targets.map((s) => (
            <li key={s} className="que-hcms-page__cm-node">
              <Globe size={12} strokeWidth={2.4} aria-hidden="true" />
              {s}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* 7 — Editorial workspace: edit → publish → experience updates. */
function EditorialWorkspace() {
  const ref = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    if (reduced) return;
    const steps = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__ed-step");
    const tl = createRevealTimeline(steps, { direction: "up", distancePx: 14, staggerMs: 120 });
    const paths = svgRef.current?.querySelectorAll<SVGPathElement>("path");
    if (paths) {
      paths.forEach((path, i) => {
        tl.add(drawSignalPath(path, { durationMs: 700 }), 1.1 + i * 0.8);
      });
    }
    return () => {
      tl.kill();
    };
  }, []);
  return (
    <div ref={ref} className="que-hcms-page__ed" aria-label="From content edit to live customer experience">
      <svg ref={svgRef} className="que-hcms-page__ed-lines" viewBox="0 0 800 24" aria-hidden="true">
        <path d="M 160 12 L 280 12" />
        <path d="M 520 12 L 640 12" />
      </svg>
      <div className="que-hcms-page__ed-step que-hcms-page__ed-step--edit">
        <span className="que-hcms-page__ed-icon" aria-hidden="true">
          <PenLine size={17} strokeWidth={2.2} />
        </span>
        <p className="que-hcms-page__ed-label">EDIT</p>
        <strong>The owner changes a price</strong>
        <span>From the booking console, between appointments. Same screen they already live in.</span>
      </div>
      <div className="que-hcms-page__ed-step que-hcms-page__ed-step--publish">
        <span className="que-hcms-page__ed-icon" aria-hidden="true">
          <Layers size={17} strokeWidth={2.2} />
        </span>
        <p className="que-hcms-page__ed-label">PUBLISH</p>
        <strong>A version is captured</strong>
        <span>The change becomes a version. Preview it first; roll it back in one action if needed.</span>
      </div>
      <div className="que-hcms-page__ed-step que-hcms-page__ed-step--live">
        <span className="que-hcms-page__ed-icon" aria-hidden="true">
          <Globe size={17} strokeWidth={2.2} />
        </span>
        <p className="que-hcms-page__ed-label">EXPERIENCE</p>
        <strong>Every surface updates</strong>
        <span>Website, portal and booking flow render the new price. Not tomorrow — now.</span>
      </div>
    </div>
  );
}
/* 8 — Same content, two brands. */
function BrandTwin() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const twins = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__bt-twin");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(twins), stepDurationMs: 460 });
  }, []);
  const shared = [
    { k: "60-min consultation", v: "FROM $120" },
    { k: "Thu 3:00 PM · Ava M.", v: "AVAILABLE" },
  ];
  return (
    <div ref={ref} className="que-hcms-page__bt" aria-label="The same QUE content presented in two different brand systems">
      <div className="que-hcms-page__bt-twin que-hcms-page__bt-twin--warm">
        <span className="que-hcms-page__bt-brand">Studio Lumière</span>
        {shared.map((s) => (
          <div key={s.k} className="que-hcms-page__bt-row">
            <span className="que-hcms-page__bt-k">{s.k}</span>
            <span className="que-hcms-page__bt-v">{s.v}</span>
          </div>
        ))}
      </div>
      <div className="que-hcms-page__bt-twin que-hcms-page__bt-twin--cool">
        <span className="que-hcms-page__bt-brand">KIN WORKS</span>
        {shared.map((s) => (
          <div key={s.k} className="que-hcms-page__bt-row">
            <span className="que-hcms-page__bt-k">{s.k}</span>
            <span className="que-hcms-page__bt-v">{s.v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* 9 — Developer flow. */
function DeveloperFlow() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const nodes = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__dev-node");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(nodes), stepDurationMs: 420 });
  }, []);
  const nodes = [
    {
      tag: "YOUR STACK",
      title: "Your front end",
      detail: "React, Vue, Svelte, Next — any framework, any host, any domain.",
      icon: Code2,
    },
    {
      tag: "THE API",
      title: "Typed data contracts",
      detail: "Pages, blocks, services, staff and availability arrive as structured JSON.",
      icon: Database,
    },
    {
      tag: "QUE",
      title: "The operational core",
      detail: "Content, bookings, customers, resources — the system you never rebuild.",
      icon: ShieldCheck,
    },
  ];
  return (
    <div ref={ref} className="que-hcms-page__dev" aria-label="Developer flow from your stack to the QUE core">
      {nodes.map((n, i) => (
        <div key={n.tag} className="que-hcms-page__dev-node">
          <span className="que-hcms-page__dev-tag">{n.tag}</span>
          <span className="que-hcms-page__dev-icon" aria-hidden="true">
            <n.icon size={18} strokeWidth={2.2} />
          </span>
          <strong>{n.title}</strong>
          <span>{n.detail}</span>
          {i < nodes.length - 1 && (
            <span className="que-hcms-page__dev-arrow" aria-hidden="true">
              <ArrowRight size={15} strokeWidth={2.4} />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

/* 10 — Data flow: request → auth → QUE → response → interface. */
function DataFlow() {
  const ref = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    if (reduced) return;
    const steps = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__df-step");
    const tl = createRevealTimeline(steps, { direction: "up", distancePx: 12, staggerMs: 110 });
    const paths = svgRef.current?.querySelectorAll<SVGPathElement>("path");
    if (paths) {
      paths.forEach((path, i) => {
        tl.add(drawSignalPath(path, { durationMs: 650 }), 0.9 + i * 0.75);
      });
    }
    return () => {
      tl.kill();
    };
  }, []);
  const steps = [
    { tag: "REQUEST", label: "Your front end asks", detail: "Which slots are open Thursday?" },
    { tag: "AUTH", label: "Access is verified", detail: "Scoped, tenant-isolated credentials." },
    { tag: "COMPUTE", label: "QUE computes", detail: "Rules, buffers, capacity — from the live database." },
    { tag: "RESPONSE", label: "Structured JSON arrives", detail: "Availability your interface can trust." },
    { tag: "INTERFACE", label: "Your surface renders", detail: "In your design, on your domain." },
  ];
  return (
    <div ref={ref} className="que-hcms-page__df" aria-label="One request flowing from your interface through QUE and back">
      <svg ref={svgRef} className="que-hcms-page__df-lines" viewBox="0 0 1000 20" aria-hidden="true">
        <path d="M 80 10 L 200 10" />
        <path d="M 300 10 L 420 10" />
        <path d="M 560 10 L 680 10" />
        <path d="M 800 10 L 920 10" />
      </svg>
      {steps.map((s) => (
        <div key={s.tag} className="que-hcms-page__df-step">
          <span className="que-hcms-page__df-tag">{s.tag}</span>
          <strong>{s.label}</strong>
          <span className="que-hcms-page__df-detail">{s.detail}</span>
        </div>
      ))}
    </div>
  );
}

/* 11 — Composable progression: start small, grow. */
function ComposableProgression() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const stages = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__cp-stage");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(stages), stepDurationMs: 440 });
  }, []);
  const stages = [
    {
      when: "Start",
      title: "An embedded booking flow",
      detail: "QUE's widget inside your existing site, branded to match it. Nothing else changes.",
    },
    {
      when: "Next",
      title: "A branded customer journey",
      detail: "Your site assembles its own pages from QUE data — services, staff, hours rendered live.",
    },
    {
      when: "Later",
      title: "A customer portal",
      detail: "Account, history and rebooking live in your own surface, fed by the same core.",
    },
    {
      when: "Eventually",
      title: "A full custom experience",
      detail: "Mobile app or portal that owns the whole customer relationship — the core stays QUE.",
    },
  ];
  return (
    <div ref={ref} className="que-hcms-page__cp" aria-label="A progression from embedded widget to full custom experience">
      {stages.map((s, i) => (
        <div key={s.when} className="que-hcms-page__cp-stage">
          <span className="que-hcms-page__cp-when">{s.when}</span>
          <strong>{s.title}</strong>
          <span className="que-hcms-page__cp-detail">{s.detail}</span>
          {i < stages.length - 1 && (
            <span className="que-hcms-page__cp-arrow" aria-hidden="true">
              <ArrowDown size={14} strokeWidth={2.4} />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
/* 12 — The bridge to the booking engine. */
function EngineBridge() {
  const ref = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    if (reduced) return;
    const stages = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__bridge-stage");
    const tl = createRevealTimeline(stages, { direction: "up", distancePx: 14, staggerMs: 130 });
    const paths = svgRef.current?.querySelectorAll<SVGPathElement>("path");
    if (paths) {
      paths.forEach((path, i) => {
        tl.add(drawSignalPath(path, { durationMs: 750 }), 1.0 + i * 0.85);
      });
    }
    return () => {
      tl.kill();
    };
  }, []);
  return (
    <div ref={ref} className="que-hcms-page__bridge" aria-label="From your custom frontend through the headless layer to the booking engine and operational context">
      <svg ref={svgRef} className="que-hcms-page__bridge-lines" viewBox="0 0 1000 12" aria-hidden="true">
        <path d="M 130 6 L 290 6" />
        <path d="M 430 6 L 590 6" />
        <path d="M 730 6 L 890 6" />
      </svg>
      <div className="que-hcms-page__bridge-stage que-hcms-page__bridge-stage--front">
        <span className="que-hcms-page__bridge-tag">CUSTOM FRONTEND</span>
        <p>Your product's experience, in your stack.</p>
      </div>
      <div className="que-hcms-page__bridge-stage que-hcms-page__bridge-stage--headless">
        <span className="que-hcms-page__bridge-tag">HEADLESS LAYER</span>
        <p>Structured data, versioned content, scoped access.</p>
      </div>
      <div className="que-hcms-page__bridge-stage que-hcms-page__bridge-stage--engine">
        <span className="que-hcms-page__bridge-tag">BOOKING ENGINE</span>
        <p>Availability, rules, reservations, reminders — the engine from the previous page.</p>
      </div>
      <div className="que-hcms-page__bridge-stage que-hcms-page__bridge-stage--ops">
        <span className="que-hcms-page__bridge-tag">OPERATIONAL CONTEXT</span>
        <p>Staff, resources, schedules and the full picture your team works from.</p>
      </div>
    </div>
  );
}

/* 13 — Custom experience still connects to operations. */
function OpsConnection() {
  const ref = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    if (reduced) return;
    const core = ref.current.querySelector<HTMLElement>(".que-hcms-page__ops-core");
    const nodes = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__ops-node");
    const tl = createRevealTimeline([core, ...Array.from(nodes)], {
      direction: "none",
      staggerMs: 100,
      delayMs: 60,
    });
    const paths = svgRef.current?.querySelectorAll<SVGPathElement>("path");
    if (paths) {
      paths.forEach((path, i) => {
        tl.add(drawSignalPath(path, { durationMs: 600 }), 1.2 + i * 0.4);
      });
    }
    return () => {
      tl.kill();
    };
  }, []);
  const facets = [
    { title: "Availability", icon: CalendarDays, detail: "What is open stays true." },
    { title: "Bookings", icon: Users, detail: "Reservations write to the real record." },
    { title: "Customers", icon: Users, detail: "History travels with the person." },
    { title: "Resources", icon: Building2, detail: "Rooms and equipment stay honest." },
    { title: "Schedules", icon: CalendarDays, detail: "Calendars stay in sync." },
    { title: "State", icon: ShieldCheck, detail: "The operation always knows." },
  ];
  return (
    <div ref={ref} className="que-hcms-page__ops" aria-label="A custom experience connected to every operational facet of QUE">
      <svg ref={svgRef} className="que-hcms-page__ops-lines" viewBox="0 0 800 80" aria-hidden="true">
        <path d="M 400 40 L 150 12" />
        <path d="M 400 40 L 650 12" />
        <path d="M 400 40 L 150 68" />
        <path d="M 400 40 L 650 68" />
        <path d="M 400 40 L 400 12" />
        <path d="M 400 40 L 400 68" />
      </svg>
      <div className="que-hcms-page__ops-grid">
        {facets.map((f, i) => (
          <div key={f.title} className="que-hcms-page__ops-node">
            <span aria-hidden="true">
              <f.icon size={16} strokeWidth={2.2} />
            </span>
            <strong>{f.title}</strong>
            <span>{f.detail}</span>
            {i % 2 === 0 && <span className="que-hcms-page__ops-line" aria-hidden="true" />}
          </div>
        ))}
      </div>
      <div className="que-hcms-page__ops-core">
        <span className="que-hcms-page__ops-core-tag" aria-hidden="true">
          <SquareStack size={16} strokeWidth={2.2} />
        </span>
        <p>YOUR CUSTOM EXPERIENCE</p>
      </div>
    </div>
  );
}

/* 14 — Before / after transformation. */
function BeforeAfter() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const cols = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__ba-col");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(cols), stepDurationMs: 520 });
  }, []);
  return (
    <div ref={ref} className="que-hcms-page__ba" aria-label="The transformation from a fixed platform to a shared operational context">
      <div className="que-hcms-page__ba-col que-hcms-page__ba-col--before">
        <p className="que-hcms-page__ba-head">Before — a closed platform</p>
        <ol>
          <li>Fixed platform</li>
          <li>→ Fixed interface</li>
          <li>→ Limited branding</li>
          <li>→ Duplicate data</li>
          <li>→ Manual coordination</li>
        </ol>
        <p className="que-hcms-page__ba-note">
          Every experience you build outside the platform becomes a copy — and
          copies age badly.
        </p>
      </div>
      <div className="que-hcms-page__ba-col que-hcms-page__ba-col--que">
        <p className="que-hcms-page__ba-head">
          <Layers size={13} strokeWidth={2.6} aria-hidden="true" /> With QUE
        </p>
        <ol>
          <li>Your experience</li>
          <li>↓</li>
          <li>QUE platform</li>
          <li>↓</li>
          <li>Shared operational context</li>
        </ol>
        <p className="que-hcms-page__ba-note">
          The experience is yours. The data is never duplicated — one record,
          every surface, always the truth.
        </p>
      </div>
    </div>
  );
}

/* 15 — Three stakeholder stories. */
const STAKEHOLDERS = [
  {
    who: "Product teams",
    title: "Build the customer experience your product actually needs.",
    detail:
      "Stop negotiating with a template. The experience your customers describe — faster rebooking, a cleaner journey, a surface that matches the rest of the product — becomes something you can actually build, instead of something you file under \u201cplatform limitation.\u201d",
    tag: "BUILD",
  },
  {
    who: "Developers",
    title: "Use structured platform capabilities instead of rebuilding operational primitives.",
    detail:
      "The hard parts are already done: availability computation, booking rules, versioned content, tenant isolation, scoped access. Consume them as data and keep your time for the experience layer — the part only you can write.",
    tag: "CONSUME",
  },
  {
    who: "Business teams",
    title: "Keep the customer-facing experience on-brand without owning every piece of infrastructure.",
    detail:
      "The website, the app, the portal — all on-brand, all connected to the same bookings, the same customers, the same schedule. Your team owns the brand; QUE owns the machinery.",
    tag: "BRAND",
  },
] as const;

function StakeholderStories() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const cards = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__st-card");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(cards), stepDurationMs: 380 });
  }, []);
  return (
    <div ref={ref} className="que-hcms-page__st" aria-label="What headless means for product teams, developers and business teams">
      {STAKEHOLDERS.map((s) => (
        <article key={s.who} className="que-hcms-page__st-card">
          <span className="que-hcms-page__st-tag">{s.tag}</span>
          <p className="que-hcms-page__st-who">{s.who}</p>
          <h3>{s.title}</h3>
          <p>{s.detail}</p>
        </article>
      ))}
    </div>
  );
}

/* 16 — Honest fit: when headless makes sense. */
function HonestFit() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const cols = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__fit-col");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(cols), stepDurationMs: 460 });
  }, []);
  const yes = [
    "You need a custom customer experience",
    "You have multiple customer-facing surfaces",
    "Brand is strategically important",
    "Your development team needs control",
    "The standard booking UI is not enough",
    "You want the frontend to evolve independently",
  ];
  const no = [
    "The standard QUE experience already fits your need",
    "You do not need customization",
    "You want the simplest possible implementation",
  ];
  return (
    <div ref={ref} className="que-hcms-page__fit" aria-label="When headless is useful and when it is not">
      <div className="que-hcms-page__fit-col que-hcms-page__fit-col--yes">
        <p className="que-hcms-page__fit-head">Headless is useful when</p>
        <ul>
          {yes.map((line) => (
            <li key={line}>
              <Check size={13} strokeWidth={2.6} aria-hidden="true" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="que-hcms-page__fit-col que-hcms-page__fit-col--no">
        <p className="que-hcms-page__fit-head">Headless may be unnecessary when</p>
        <ul>
          {no.map((line) => (
            <li key={line}>
              <X size={13} strokeWidth={2.6} aria-hidden="true" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
        <p className="que-hcms-page__fit-note">
          The standard QUE experience is genuinely good. If it already does the
          job, building a custom layer is extra work without an extra reward —
          and the embedded route stays open for later.
        </p>
      </div>
    </div>
  );
}
/* 17 — Technical trust: what protects the surface. */
const TRUST_PILLARS = [
  {
    title: "Authentication",
    detail: "Scoped, tenant-isolated credentials for every data surface — your front end proves who it is before it sees anything.",
    icon: Lock,
  },
  {
    title: "Authorization & isolation",
    detail: "Strict tenant boundaries: content, forms, publishing history and domains are walled per tenant at the data layer.",
    icon: ShieldCheck,
  },
  {
    title: "Versioning",
    detail: "Every publish is a version. Unpublished changes preview on a staging projection; rollbacks are one action.",
    icon: Layers,
  },
  {
    title: "Webhooks",
    detail: "Events leave QUE as machine-readable signals — so your systems can react to publishes, bookings and state changes.",
    icon: BookOpen,
  },
  {
    title: "Rate limiting",
    detail: "Transparent limits on every surface, including the API, so one loud client cannot crowd out the rest.",
    icon: ShieldCheck,
  },
  {
    title: "Self-hosting",
    detail: "QUE deploys to your own infrastructure — the content database is in your perimeter, and there is no migration out.",
    icon: Database,
  },
];

function TechnicalTrust() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    const cells = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__trust-cell");
    if (reduced) return;
    createOperationalFlow({ steps: Array.from(cells), stepDurationMs: 220 });
  }, []);
  return (
    <div ref={ref} className="que-hcms-page__trust" aria-label="The engineering disciplines that protect a headless deployment">
      {TRUST_PILLARS.map((p) => (
        <div key={p.title} className="que-hcms-page__trust-cell">
          <span aria-hidden="true">
            <p.icon size={16} strokeWidth={2.2} />
          </span>
          <strong>{p.title}</strong>
          <span>{p.detail}</span>
        </div>
      ))}
    </div>
  );
}

/* 19 — Future vision: one core branching into surfaces. */
function FutureVision() {
  const ref = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !ref.current) return;
    const { reduced } = readMotionContext();
    if (reduced) return;
    const core = ref.current.querySelector<HTMLElement>(".que-hcms-page__fv-core");
    const leaves = ref.current.querySelectorAll<HTMLElement>(".que-hcms-page__fv-leaf");
    const tl = createRevealTimeline([core, ...Array.from(leaves)], {
      direction: "none",
      staggerMs: 120,
      delayMs: 80,
    });
    const paths = svgRef.current?.querySelectorAll<SVGPathElement>("path");
    if (paths) {
      paths.forEach((path, i) => {
        tl.add(drawSignalPath(path, { durationMs: 700 }), 1.3 + i * 0.3);
      });
    }
    return () => {
      tl.kill();
    };
  }, []);
  const leaves = [
    { title: "Web", icon: Globe },
    { title: "Mobile", icon: Phone },
    { title: "Portal", icon: Building2 },
    { title: "Booking", icon: CalendarDays },
    { title: "Partner experience", icon: Users },
  ];
  return (
    <div ref={ref} className="que-hcms-page__fv" aria-label="One QUE operational core branching into every future experience">
      <svg ref={svgRef} className="que-hcms-page__fv-lines" viewBox="0 0 1000 70" aria-hidden="true">
        <path d="M 500 35 L 160 8" />
        <path d="M 500 35 L 330 8" />
        <path d="M 500 35 L 500 8" />
        <path d="M 500 35 L 670 8" />
        <path d="M 500 35 L 840 8" />
      </svg>
      <div className="que-hcms-page__fv-leaves">
        {leaves.map((l) => (
          <span key={l.title} className="que-hcms-page__fv-leaf">
            <span aria-hidden="true">
              <l.icon size={14} strokeWidth={2.2} />
            </span>
            {l.title}
          </span>
        ))}
      </div>
      <div className="que-hcms-page__fv-core">
        <span aria-hidden="true">
          <SquareStack size={18} strokeWidth={2.2} />
        </span>
        <p>QUE OPERATIONAL CORE</p>
      </div>
    </div>
  );
}

/* =========================================================== page */

export function QueHeadlessCmsPage() {
  const rootRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = rootRef.current;
    if (!root) return;
    const { reduced } = readMotionContext();
    const heroEls = root.querySelectorAll<HTMLElement>(
      ".que-hcms-page__hero-eyebrow, .que-hcms-page__hero-headline, .que-hcms-page__hero-lede, .que-hcms-page__hero-actions",
    );
    if (heroEls.length) {
      createRevealTimeline(heroEls, { delayMs: 120, staggerMs: 110, distancePx: 26, durationMs: 800 });
    }
    const intros = root.querySelectorAll<HTMLElement>(".que-hcms-page__reveal");
    intros.forEach((el) => {
      gsap.set(el, { opacity: reduced ? 1 : 0, y: reduced ? 0 : 22 });
      gsap.to(el, {
        opacity: 1,
        y: 0,
        duration: reduced ? 0 : 0.7,
        ease: "power3.out",
        scrollTrigger: {
          trigger: el,
          start: "top 88%",
        },
      });
    });
  }, []);

  return (
    <section className="que-flagship que-hcms-page" ref={rootRef}>
      <PublicSiteNav />

      {/* 1 — HERO */}
      <header className="que-flagship__hero que-hcms-page__hero" aria-label="Headless CMS for service businesses">
        <div className="que-flagship__container que-hcms-page__container">
          <p className="que-flagship__eyebrow que-hcms-page__hero-eyebrow">
            <span className="que-flagship__status-dot" aria-hidden="true" />
            PLATFORM · HEADLESS CMS
          </p>
          <h1 className="que-hcms-page__hero-headline">
            Headless means <span className="que-flagship__hero-accent">freedom outside.</span> The engine stays connected.
          </h1>
          <p className="que-flagship__hero-lede que-hcms-page__hero-lede">
            Most platforms make a deal you did not negotiate: accept our
            interface, keep our data. QUE makes the opposite deal. Build any
            customer experience you can imagine — a website, an app, a portal,
            an embedded journey — and the operational core underneath stays
            whole: content, bookings, customers, availability, resources, and
            the people who run the business.
          </p>
          <div className="que-flagship__hero-actions que-hcms-page__hero-actions">
            <Link
              className="que-flagship__primary-button"
              to="/auth"
              onClick={() => track("cta_click", { name: "get_started", page: "headless_cms" })}
            >
              Get started <ArrowRight size={16} strokeWidth={2.6} />
            </Link>
            <a
              className="que-flagship__secondary-button"
              href="#separation"
              onClick={() => track("cta_click", { name: "see_how_headless_works", page: "headless_cms" })}
            >
              See how it separates
            </a>
          </div>
          <LayeredHero />
        </div>
      </header>

      {/* 2 — THE PROBLEM */}
      <Section id="problem" accent="light">
        <SectionIntro
          label="01 — THE PROBLEM"
          title={<>Your experience should not be <span className="que-hcms-page__accent">theirs</span>.</>}
          lead="Closed platforms are generous — until your business outgrows their idea of what an experience should look like. Then the interface you accepted becomes the interface you defend, and the data you produce lives in a house you cannot remodel."
        />
        <p className="que-hcms-page__body que-hcms-page__body--wide">
          Every closed platform sells the same comfort: no decisions. No stack to choose, no
          design system to maintain, no front end to own. That comfort is real, and it is the
          right trade for a business in month three. By year three, the trade has inverted. The
          platform's template no longer matches your product; its navigation reshuffles without
          asking; its branding rules quietly cap your identity; and the customer data that flows
          through it belongs, functionally, to the platform — extracted through their screens,
          in their formats, on their schedule.
        </p>
        <p className="que-hcms-page__body que-hcms-page__body--wide">
          The worst cost is not the friction. It is the duplication. The moment a business needs a
          surface the platform will not provide — a client portal, a mobile app, an embedded
          journey inside an existing product — someone builds it <em>next to</em> the platform.
          Copies of customers, copies of services, copies of availability. And every copy
          decays: the portal says Tuesday, the platform says Wednesday, and the business spends
          its goodwill explaining which one is true. The answer to that decay is not another
          integration. It is architecture: one source of truth that many experiences are allowed
          to read from — and write to.
        </p>
        <SystemCompare />
      </Section>

      {/* 3 — THE CORE IDEA */}
      <Section id="separation" accent="dark">
        <SectionIntro
          label="02 — THE CORE IDEA"
          title={<>Separate the experience from the engine, <span className="que-hcms-page__accent">consciously</span>.</>}
          lead="Headless is one deliberate architectural decision: the layer customers see is built by you; the layer the business runs on is QUE. An API sits between them — and it is the most important part of the design, because it is where freedom and truth agree."
        />
        <p className="que-hcms-page__body que-hcms-page__body--wide">
          "Headless" has been used as a decoration word for years — an API bolted onto a CMS
          whose dashboard was still the product. The version that matters for a service business
          is narrower: customer-facing experiences are built outside the platform, and the
          platform's operational data is served to them as structured, trustworthy content. The
          experience layer can change every week. The engine does not know, and does not need to
          know. What must never change is the contract between them — which is why QUE's data
          layer treats content the way it treats bookings: versioned, scoped, tenant-isolated,
          and never stale.
        </p>
        <SeparationDiagram />
      </Section>

      {/* 4 — TRADITIONAL VS HEADLESS */}
      <Section id="what-headless" accent="light">
        <SectionIntro
          label="03 — WHAT CHANGES"
          title={<>Headless is a relationship, not a product.</>}
          lead="In a traditional system, interface and system are one piece — a lock and a key moulded together. Change the lock and you must recast the key. Headless uncasts that relationship: content and data become the key that opens any door you build."
        />
        <HeadlessCompare />
        <p className="que-hcms-page__body que-hcms-page__body--wide">
          The practical consequence is quiet but enormous. Marketing can redesign the website
          without filing a ticket with the platform. Product can ship a booking flow inside the
          app without waiting for a feature release. Brand can roll out a new identity across
          surfaces in a sprint instead of a negotiation. And when the business changes — new
          service lines, new locations, a new market — the experiences change with it, because
          they read the change instead of being told about it.
        </p>
      </Section>

      {/* 5 — PRODUCT VISUAL SELECTOR */}
      <Section id="surfaces" accent="dark">
        <SectionIntro
          label="04 — ONE CORE · MANY SURFACES"
          title={<>Same data. Any experience.</>}
          lead="Pick the surface. Watch the design change — and notice what does not: the services, the people, the availability, the state of the business. That invariance is the entire point."
        />
        <UseCaseSelector />
      </Section>

      {/* 6 — CONTENT MODEL */}
      <Section id="content-model" accent="dark">
        <SectionIntro
          label="05 — THE CONTENT MODEL"
          title={<>Modelled once, rendered everywhere.</>}
          lead="Services, staff, locations, prices, hours and pages are not website content. They are operational data that the website happens to show. Model them as data and every experience inherits the truth automatically."
        />
        <ContentModelFlow />
        <p className="que-hcms-page__body que-hcms-page__body--wide">
          This is where the oldest failure in service marketing dies. A content system built as
          a copy — pages that somebody maintains — accumulates stale prices, departed staff and
          retired promotions, and every one of those errors costs bookings. A content system
          built as a projection — services and staff rendered from the booking engine itself —
          cannot carry a stale price, because it has no memory of any price except the live one.
          QUE's layer works as a projection: publish a service, its page exists; retire a
          practitioner, their page retires with them. The website and the operation become the
          same document, and the expensive lie becomes structurally impossible.
        </p>
      </Section>

      {/* 7 — EDITORIAL EXPERIENCE */}
      <Section id="publishing" accent="light">
        <SectionIntro
          label="06 — THE EDITORIAL EXPERIENCE"
          title={<>Content that ships like an operation.</>}
          lead="Most publishing systems assume a dedicated operator — and the typical service business has an owner editing between appointments. So the pipeline treats a price edit, a staff update and a long-form article as the same class of object: versioned, previewable, publishable."
        />
        <EditorialWorkspace />
        <p className="que-hcms-page__body que-hcms-page__body--wide">
          Three moves keep a content cadence a business can actually sustain. <strong>Same-day
          edits</strong> — prices, hours, staff — publish directly with a version snapshot behind
          them, and rollback exists for the rare mistyped zero. <strong>Scheduled publishing</strong> —
          promotions, announcements, blog posts — queues with a preview projection, so the owner
          composes on Friday and the page arrives Monday at 8am without anyone being awake for
          it. And <strong>the weekly long-form</strong> — one article, one draft, one version —
          because the audience that finds a business through search arrives through its
          accumulated depth, and one honest article a week compounds for years in a way ten
          mediocre ones never will. Previewing is where the trust is built: every unpublished
          change renders on a staging projection identical to production except for the change
          itself, and publishing stops being an act of faith performed by whoever holds the login.
        </p>
      </Section>

      {/* 8 — BRAND CONTROL */}
      <Section id="brand" accent="dark">
        <SectionIntro
          label="07 — BRAND CONTROL"
          title={<>Two brands. One truth.</>}
          lead="Watch what happens when the same operational content is presented through two different brand systems. The prices, the slots and the availability never move — only the design around them does. That is brand sovereignty: the identity is yours to change, the truth is QUE's to protect."
        />
        <BrandTwin />
      </Section>

      {/* 9 — DEVELOPER FLOW */}
      <Section id="developer" accent="dark">
        <SectionIntro
          label="08 — THE DEVELOPER'S SIDE"
          title={<>Your stack. Your calls. Their machinery.</>}
          lead="There is no lock-in tax in the directions that matter. Your front end lives on any framework, any host, any domain. QUE renders content and serves data — it does not own your URL, and it does not pretend your product is its feature."
        />
        <DeveloperFlow />
        <p className="que-hcms-page__body que-hcms-page__body--wide">
          Developers consume structured primitives instead of rebuilding operational ones.
          Availability is computed, not approximated. Bookings write to a real record with real
          state. Content arrives as versioned, previewable documents. What a team would otherwise
          spend months constructing — scheduling semantics, version discipline, tenant isolation —
          is a surface they query. That is not a shortcut; it is a decision about where engineering
          time creates value. The experience layer is the part only your team can write. Everything
          else is infrastructure, and infrastructure should be consumed, not re-invented.
        </p>
      </Section>

      {/* 10 — DATA FLOW */}
      <Section id="data-flow" accent="dark">
        <SectionIntro
          label="09 — HOW A REQUEST TRAVELS"
          title={<>From your interface to the truth and back.</>}
          lead="Follow one question — \u201cwhich slots are open Thursday?\u201d — from a custom surface, through scoped access, into the engine, and back as data your interface can trust."
        />
        <DataFlow />
        <p className="que-hcms-page__body que-hcms-page__body--wide">
          Nothing in this chain pretends to be instant magic. Authentication is checked per
          request, scoped to the tenant that owns the data. Computation happens against the live
          operational database — rules, buffers, capacity — the same computation that drives the
          standard booking UI, so a custom surface can never be more generous than the truth
          allows. And the response is structured data your interface assembles however the brand
          requires. This is what a headless architecture should feel like from the inside:
          careful at the boundary, fast where it counts, and never contradictory.
        </p>
      </Section>

      {/* 11 — COMPOSABLE PROGRESSION */}
      <Section id="progression" accent="light">
        <SectionIntro
          label="10 — THE PROGRESSION"
          title={<>Start embedded. Grow custom. Never re-platform.</>}
          lead="Headless adoption is not a binary decision. It is a ladder — and every rung stands on the same foundation. A business can begin at the bottom on a Tuesday and be a rung higher by next quarter, without ever moving its data."
        />
        <ComposableProgression />
      </Section>

      {/* 12 — BOOKING ENGINE BRIDGE */}
      <Section id="bridge" accent="dark">
        <SectionIntro
          label="11 — THE BRIDGE"
          title={<>The experience can change. The engine stays connected.</>}
          lead="A custom front end on top of QUE is not a parallel system. It is another door into the booking engine — availability, rules, reservations, reminders — and through the engine, into the full operational context your team works from."
        />
        <EngineBridge />
        <div className="que-hcms-page__bridge-cta">
          <a
            className="que-flagship__secondary-button"
            href="/platform/booking-engine"
            onClick={() => track("cta_click", { name: "explore_booking_engine", page: "headless_cms" })}
          >
            Explore the Booking Engine <ArrowUpRight size={16} strokeWidth={2.6} />
          </a>
        </div>
      </Section>

      {/* 13 — OPERATIONS CONNECTION */}
      <Section id="operations" accent="dark">
        <SectionIntro
          label="12 — WHY THIS IS THE DIFFERENTIATION"
          title={<>A custom experience shouldn't create a second operational system.</>}
          lead="Headless architectures are usually sold on UI flexibility. The thing worth more is quieter: customer-facing experiences that still connect to the operational state of the business. Flexibility without this connection is just a prettier silo."
        />
        <OpsConnection />
        <p className="que-hcms-page__body que-hcms-page__body--wide">
          Most "headless" products hand you an API to their content and wish you luck with the
          rest of the business — availability lives elsewhere, bookings live elsewhere, and your
          custom surface quietly becomes another system that somebody has to keep in sync. QUE's
          version is different because the platform underneath is operational, not decorative:
          availability that is computed from real rules, bookings that write to a real record,
          customers whose history travels with them, resources whose capacity is actually
          enforced, and a schedule that stays in sync with the calendars the team lives in. A
          custom experience built on that foundation never has to apologize for what it does not
          know — it knows, because it is reading the same document the operation is.
        </p>
      </Section>

      {/* 14 — BEFORE / AFTER */}
      <Section id="transformation" accent="light">
        <SectionIntro
          label="13 — THE TRANSFORMATION"
          title={<>From a closed box to a shared document.</>}
          lead="Compare the two architectures. One produces copies that age; the other produces surfaces that stay true."
        />
        <BeforeAfter />
      </Section>

      {/* 15 — STAKEHOLDER STORIES */}
      <Section id="stakeholders" accent="dark">
        <SectionIntro
          label="14 — WHO SEES WHAT"
          title={<>Three teams. One decision. Different prizes.</>}
          lead="Headless lands differently depending on whose day it improves. These are the three conversations that start this project."
        />
        <StakeholderStories />
      </Section>

      {/* 16 — HONEST FIT */}
      <Section id="fit" accent="light">
        <SectionIntro
          label="15 — HONEST FIT"
          title={<>When headless earns its keep — and when it does not.</>}
          lead="A product that recommends itself to everyone is selling, not advising. The standard QUE experience is genuinely good; most businesses should start there. Headless is for the business whose experience is a product in its own right."
        />
        <HonestFit />
      </Section>

      {/* 17 — TECHNICAL TRUST */}
      <Section id="trust" accent="dark">
        <SectionIntro
          label="16 — TECHNICAL TRUST"
          title={<>The engineering disciplines underneath.</>}
          lead="Headless is a privilege the platform grants the experience — and the disciplines below are what make it safe to grant: scoped access, strict isolation, versioned data and clean operational signals."
        />
        <TechnicalTrust />
        <div className="que-hcms-page__trust-cta">
          <Link
            className="que-flagship__secondary-button"
            to="/documentation"
            onClick={() => track("cta_click", { name: "read_technical_docs", page: "headless_cms" })}
          >
            Read the technical documentation <ArrowUpRight size={16} strokeWidth={2.6} />
          </Link>
        </div>
      </Section>

      {/* 18 — PERFORMANCE / RELIABILITY */}
      <Section id="reliability" accent="light">
        <SectionIntro
          label="17 — PERFORMANCE & RELIABILITY"
          title={<>How the architecture protects the promise.</>}
          lead="QUE does not publish uptime dashboards or throughput claims on marketing pages — because those numbers describe the vendor's infrastructure, and QUE's is designed to live inside yours. What can be stated plainly is how the design behaves."
        />
        <p className="que-hcms-page__body que-hcms-page__body--wide">
          Requests to the data layer are authenticated and scoped per tenant before anything is
          read, so one experience cannot observe another's customers or content. Computation —
          availability, rules, capacity — runs against the operational database that the whole
          platform shares, which means a custom surface is never handed an approximation: it
          receives the same answer the standard UI would have given. Publishing produces
          versioned snapshots, so a broken page is a one-action rollback rather than a weekend.
          And because QUE deploys to your own infrastructure, performance is not a shared
          resource you are negotiating for — it is a property of your environment, tuned for your
          traffic. Teams that want the specifics should read the documentation rather than the
          brochure; the engineering story is written there, verifiable there, and nothing on
          this page asks you to believe what you cannot check.
        </p>
        <div className="que-hcms-page__reliability-cta">
          <Link
            className="que-flagship__secondary-button"
            to="/documentation"
            onClick={() => track("cta_click", { name: "explore_architecture_docs", page: "headless_cms" })}
          >
            Explore the architecture <ArrowUpRight size={16} strokeWidth={2.6} />
          </Link>
        </div>
      </Section>

      {/* 19 — FUTURE VISION */}
      <Section id="vision" accent="dark">
        <SectionIntro
          label="18 — WHERE THIS GOES"
          title={<>The best digital experiences are built around the business — not the software that happens to power them.</>}
          lead="Follow the trajectory. A single operational core, and every experience the business will ever need branching off it — web, mobile, portal, booking, partner. None of them copies the data. All of them share the truth."
        />
        <FutureVision />
        <p className="que-hcms-page__body que-hcms-page__body--wide">
          This is the destination the whole design points at: a business whose digital presence
          grows without growing its operational debt. New markets get new surfaces — localized,
          branded, independent — reading the same services, staff and availability. Partners get
          their own slice, scoped and walled. Products get embedding, apps get data, and the
          people who run the operation watch one system that never contradicts itself. The core
          does not chase trends; the experiences built on it can. That asymmetry — stable
          machinery, free imagination — is what a decade of building on this foundation looks
          like, and it is the most valuable property the architecture offers.
        </p>
      </Section>

      {/* 20 — FAQ */}
      <Section id="faq" accent="light">
        <SectionIntro label="19 — HONEST ANSWERS" title="Questions evaluators ask." />
        <div className="que-hcms-page__faq">
          {[
            {
              q: "What does headless mean in QUE?",
              a: "It means the customer-facing experience is built outside the platform, in your stack and your design, while QUE serves the operational data — content, bookings, availability, customers — through structured, versioned interfaces. The experience layer and the engine layer are separate by design.",
            },
            {
              q: "Is a developer required?",
              a: "For the experience layer, yes — building a custom surface is a software project, and it should be sized honestly. But QUE's standard booking experience, embeds and hosted pages work with no development at all, so teams can start where they are and grow into custom work.",
            },
            {
              q: "Can I still use QUE's standard booking experience?",
              a: "Yes — and most teams should. The standard surface is genuinely good, and a custom experience is worth building only when the business's needs exceed what it provides. The embedded route also lets a custom site host the standard booking flow unchanged.",
            },
            {
              q: "Can I create a custom booking experience?",
              a: "Yes. Availability, rules and reservations are served as structured data, so a custom booking flow can render QUE's real availability, reserve real slots and write real bookings — with the same rules, buffers and capacity enforcement as the standard UI.",
            },
            {
              q: "What data can the frontend access?",
              a: "Content and operational data served through scoped, tenant-isolated interfaces: services, staff, locations, prices, hours, pages, availability and bookings. What a surface can see is defined by its credentials — and nothing outside its tenant boundary is visible at all.",
            },
            {
              q: "Does headless work with the Booking Engine?",
              a: "Yes — this is the design, not a workaround. A custom frontend reads availability computed by the engine, reserves slots against the same rules the standard UI uses, and the resulting bookings flow into the same operational context the team works from.",
            },
            {
              q: "Can I use my own website?",
              a: "Yes. QUE renders content and serves data; it does not own your URL. Your website keeps its domain, its stack and its design, and pulls services, staff, prices and availability from QUE as structured data.",
            },
            {
              q: "Can I build a mobile experience?",
              a: "Yes. The same data interfaces that power a website power an app — booking, availability, accounts and history. The operational core does not change when the surface does.",
            },
            {
              q: "How does authentication work?",
              a: "Access to the data layer uses scoped, tenant-isolated credentials verified per request. One surface cannot read another tenant's customers, content or bookings — the wall is at the data layer, not in the interface.",
            },
            {
              q: "Where are the API docs?",
              a: "In the QUE documentation, which describes the content and data interfaces, versioned publishing and the operational primitives. Technical evaluators should read it directly — everything this page claims is written there in checkable form.",
            },
          ].map((f) => (
            <div key={f.q} className="que-hcms-page__faq-item">
              <h3>{f.q}</h3>
              <p>{f.a}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* FINAL CTA */}
      <section
        className="que-flagship__closing que-hcms-page__closing"
        aria-label="Get started with QUE's headless platform"
      >
        <div className="que-flagship__container que-flagship__closing-inner que-hcms-page__closing-inner">
          <p className="que-flagship__eyebrow">
            <span className="que-flagship__status-dot" aria-hidden="true" />
            THE NEXT STEP
          </p>
          <h2>
            Build the experience <span className="que-flagship__hero-accent">your business deserves.</span>
          </h2>
          <p>
            Keep QUE's operational foundation while giving your team the freedom to create the
            customer experience around it — one core, many surfaces, never a stale truth.
          </p>
          <div className="que-hcms-page__closing-actions">
            <Link
              className="que-flagship__primary-button"
              to="/auth"
              onClick={() => track("cta_click", { name: "build_with_que", page: "headless_cms_closing" })}
            >
              Build with QUE <ArrowRight size={16} strokeWidth={2.6} />
            </Link>
            <a
              className="que-flagship__secondary-button"
              href="/platform/booking-engine"
              onClick={() =>
                track("cta_click", { name: "explore_booking_engine", page: "headless_cms_closing" })
              }
            >
              Explore the Booking Engine <ArrowUpRight size={16} strokeWidth={2.6} />
            </a>
          </div>
        </div>
      </section>

      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </section>
  );
}
