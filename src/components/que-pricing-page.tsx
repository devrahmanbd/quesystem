/**
 * QUE — Pricing page ("the commercial room of the same QUE website").
 *
 * Commercial truth: QUE has no approved public price sheet, so this page
 * does not publish plan names, prices, discounts, or billing schedules.
 * Instead it presents three verified operating shapes (start / grow /
 * complex) and a polished conversation-based path: "Tell us about your
 * operation". Every capability listed here is verified against the real
 * product (booking engine, workline coordination, resources, reminders,
 * payments, calendar sync, headless/CMS, self-hosting, tenant isolation).
 *
 * Follows the flagship shell used by Home, Features, Why QUE, Booking
 * Engine and Headless CMS: same nav, footer, tokens, typography, buttons.
 */
import React, { useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CalendarDays,
  Users,
  Blocks,
  BellRing,
  CreditCard,
  ShieldCheck,
  Layers,
  Gauge,
  Building2,
  MessageSquare,
  FileText,
  MapPin,
  Clock,
} from "@/components/icons";
import { track } from "@/lib/analytics";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import {
  createRevealTimeline,
  readMotionContext,
} from "@/lib/que-motion-choreography";

gsap.registerPlugin(ScrollTrigger);

/* ------------------------------------------------------------------ data */

type Shape = "start" | "grow" | "complex";

interface OperatingShape {
  id: Shape;
  name: string;
  tagline: string;
  for: string;
  needs: string[];
  cta: string;
  href: string;
  note: string;
}

const SHAPES: OperatingShape[] = [
  {
    id: "start",
    name: "Start",
    tagline: "Centralize your booking operation.",
    for: "A service business putting its booking, availability and customer experience on one dependable surface.",
    needs: ["A reliable booking flow", "Honest availability (buffers, notice windows, capacity)", "A good customer experience", "Simple team coordination"],
    cta: "Start here",
    href: "/auth",
    note: "One service or program is enough to begin. Start with the workflow that matters most and expand later.",
  },
  {
    id: "grow",
    name: "Grow",
    tagline: "Coordinate people, resources and workflows.",
    for: "A team whose operation has grown past the single-scheduler — multiple staff, shared resources, automated follow-up.",
    needs: ["Team coordination with clear ownership", "Shared rooms, rooms-able resources and capacity", "Automation (reminders, notifications, follow-up)", "Visibility across the whole day, not just one list"],
    cta: "Explore with QUE",
    href: "/contact",
    note: "This is where operational complexity starts costing time. A conversation helps size what you actually need.",
  },
  {
    id: "complex",
    name: "Complex",
    tagline: "Large, multi-location, or tightly controlled operations.",
    for: "An organization with multiple locations, advanced control requirements, custom implementation, or self-hosting needs.",
    needs: ["Multiple locations and teams", "Advanced controls and permissions", "Custom implementation", "Self-hosting and security review"],
    cta: "Talk to QUE",
    href: "/contact",
    note: "Complex operations deserve a considered plan — commercial terms, implementation scope and support are shaped around your specifics.",
  },
];

/* The value stack — every layer is a verified QUE capability set. */
const VALUE_LAYERS = [
  {
    icon: CalendarDays,
    title: "Customer experience",
    items: ["Booking flows with honest availability", "Forms and customer records", "Confirmations, reminders and follow-up"],
    link: "/platform/booking-engine",
    linkLabel: "See the booking engine",
  },
  {
    icon: Layers,
    title: "Operational engine",
    items: ["Availability, buffers and capacity", "Bookings and change rules", "Teams and multi-staff routing", "Rooms, equipment and shared resources"],
    link: "/features",
    linkLabel: "See the features",
  },
  {
    icon: Gauge,
    title: "Business layer",
    items: ["Payments on bookings (provider-dependent)", "Reminder and notification automation", "Visibility across the operation"],
    link: "/features",
    linkLabel: "See what's included",
  },
  {
    icon: ShieldCheck,
    title: "Platform",
    items: ["Tenant isolation and security controls", "Calendar sync and integrations", "Self-hosting where supported", "Headless surfaces for your own frontend"],
    link: "/security",
    linkLabel: "Read the security page",
  },
];

interface CompRow {
  group: string;
  items: { name: string; start: string; grow: string; complex: string }[];
}

const COMPARISON: CompRow[] = [
  {
    group: "Booking",
    items: [
      { name: "Online booking flow", start: "✓", grow: "✓", complex: "✓" },
      { name: "Buffers, notice windows, lead time", start: "✓", grow: "✓", complex: "✓" },
      { name: "Group and ticketed events", start: "✓", grow: "✓", complex: "✓" },
      { name: "Recurring bookings and packages", start: "✓", grow: "✓", complex: "✓" },
      { name: "Deposits and cancellation windows", start: "✓", grow: "✓", complex: "✓" },
      { name: "Custom booking surfaces", start: "—", grow: "Custom", complex: "Custom" },
    ],
  },
  {
    group: "Team",
    items: [
      { name: "Staff schedules and assignments", start: "✓", grow: "✓", complex: "✓" },
      { name: "Multi-staff routing and skills", start: "—", grow: "✓", complex: "✓" },
      { name: "Team workline and daily visibility", start: "—", grow: "✓", complex: "✓" },
      { name: "Role-based permissions", start: "—", grow: "Custom", complex: "✓" },
    ],
  },
  {
    group: "Resources",
    items: [
      { name: "Rooms and equipment scheduling", start: "—", grow: "✓", complex: "✓" },
      { name: "Capacity and competing-bookings view", start: "—", grow: "✓", complex: "✓" },
      { name: "Location-based availability", start: "—", grow: "✓", complex: "✓" },
    ],
  },
  {
    group: "Automation",
    items: [
      { name: "Reminders (customer, staff, appointee)", start: "✓", grow: "✓", complex: "✓" },
      { name: "Notification waves and retries", start: "✓", grow: "✓", complex: "✓" },
      { name: "Calendar sync (Google, Zoom, Teams)", start: "✓", grow: "✓", complex: "✓" },
      { name: "Webhooks and data access", start: "—", grow: "Custom", complex: "Custom" },
    ],
  },
  {
    group: "Platform",
    items: [
      { name: "Tenant isolation", start: "✓", grow: "✓", complex: "✓" },
      { name: "Accessibility (WCAG 2.2 AA)", start: "✓", grow: "✓", complex: "✓" },
      { name: "Self-hosted deployment", start: "—", grow: "Custom", complex: "✓" },
      { name: "Security review and audit support", start: "—", grow: "Custom", complex: "✓" },
    ],
  },
];

interface ImplementationStep {
  num: string;
  title: string;
  body: string;
}

const IMPLEMENTATION: ImplementationStep[] = [
  { num: "1", title: "Plan", body: "Choose the operating shape that matches your operation. For complex requirements, that choice comes from a conversation, not a form." },
  { num: "2", title: "Setup", body: "Configure services, working hours, buffers, staff and resources. Start with one real service so the configuration is tested against reality." },
  { num: "3", title: "Connect", body: "Bring in what your operation already uses — calendars, team routines, existing customer flows. Where integration is custom, its scope is defined before it begins." },
  { num: "4", title: "Launch", body: "Go live with the most important booking flow first. A controlled first workflow is how operational changes stick." },
  { num: "5", title: "Expand", body: "Add more services, locations, resources and workflows when the first one is running smoothly. QUE's model is built to grow with the operation, not to require a re-platform." },
];

const FAQS = [
  {
    q: "Is there a free plan or trial?",
    a: "Trial availability and evaluation access are part of the conversation when you contact QUE. Tell us what you want to test — one real service, one workflow — and QUE will tell you how to see it working with your own configuration before anything commercial is decided.",
  },
  {
    q: "What determines the price?",
    a: "Operational scope: what is being booked, how many staff and resources shape availability, how many locations are involved, what automation and integrations the operation needs, and how much control — including self-hosting — the organization wants. Terms are shaped around those answers, so the conversation is where the number comes from.",
  },
  {
    q: "Do you charge per user?",
    a: "Team scope is one factor in the commercial model, not a hidden per-seat tax. Staff, roles and permissions are configured as part of the operation's setup, and how that maps to terms is answered directly when you talk to QUE.",
  },
  {
    q: "Are there usage limits?",
    a: "Operational configuration — services, staff, resources, locations, booking volume — is what shapes the deployment, and it is sized honestly during evaluation. If your operation needs capacity that exceeds standard deployment, that is exactly what the conversation is for.",
  },
  {
    q: "Is implementation included?",
    a: "Implementation support is scoped per engagement. Configuration and launch support are part of the commercial terms shaped for your operation; large custom implementation is defined, priced and agreed before it starts. There are no surprise phases in the middle of a project.",
  },
  {
    q: "Can I change plans later?",
    a: "Yes. The operating shapes on this page are a way to think about fit, and operations move between them as they grow. What changes between levels — scope, deployment, support — is described plainly during the conversation, so the change is a decision you can plan, not a negotiation.",
  },
  {
    q: "Can I cancel?",
    a: "Stopping future service and reversing a charge are different things, and both are governed by your agreement rather than a one-size policy. The refund policy page explains how to identify the operative terms and the monitored route for any billing question.",
  },
  {
    q: "Do you support self-hosting?",
    a: "Yes. QUE's architecture supports self-hosted deployment, with operator responsibility for hosting, backup, secrets, observability and maintenance. The security page describes the deployment model, and the documentation covers how a self-hosted setup runs.",
  },
  {
    q: "What happens if my team grows?",
    a: "The platform is built for growth — more staff, more locations, more resources and more automation join an operation that is already running. That is deliberate: the commercial model is meant to fit the operation as it becomes more complex, not to force a re-platform at the moment of growth.",
  },
  {
    q: "Can I talk to someone before buying?",
    a: "Yes — that is the recommended path for most operations. The qualification conversation covers business type, team size, locations, booking volume, current systems, self-hosting needs and timeline, and it is a genuine scoping discussion, not a sales script.",
  },
  {
    q: "What payment methods are supported?",
    a: "Payment processing on bookings is provider-dependent — which providers apply to your operation is answered during the commercial conversation, along with fees, settlement and refund behavior that belong to the provider's terms.",
  },
  {
    q: "How do refunds work?",
    a: "Refund eligibility depends on the agreement, invoice, plan, deployment and jurisdiction that govern your transaction. The refund policy page explains how to identify the operative terms and carry the right questions to the monitored support route.",
  },
];

const BILLING_FACTS = [
  { q: "Is billing monthly or annual?", a: "Billing frequency is part of the commercial terms shaped for your operation. What matters is that the frequency, scope and amounts are written into the agreement you sign — the conversation is where they are agreed." },
  { q: "When does billing begin?", a: "Billing begins when the agreed deployment starts — setup, launch and expansion phases are defined in the commercial terms before any charge applies." },
  { q: "Can I cancel?", a: "Stopping future service follows the agreement's cancellation terms. Cancellation is not automatically a refund — the refund policy page explains the distinction and the monitored route." },
  { q: "Are there implementation fees?", a: "Implementation is scoped and agreed per engagement before it starts. If your operation needs custom implementation, its cost is part of the commercial terms, not a surprise line item." },
  { q: "Are there usage limits?", a: "Operational capacity — services, staff, resources, locations, volume — is sized during evaluation. Capacity beyond standard deployment is handled as part of the commercial discussion." },
  { q: "Are taxes included?", a: "Tax treatment depends on jurisdiction and provider arrangements and is stated in the commercial terms that govern your deployment." },
  { q: "How do refunds work?", a: "Refund decisions follow the operative agreement, invoice and transaction evidence, reviewed through the monitored support route. The refund policy page describes how to identify and carry the right terms forward." },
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
      className={`que-flagship__section que-pricing-page__section que-pricing-page__section--${accent} ${className ?? ""}`}
      aria-labelledby={id ? `${id}-title` : undefined}
    >
      <div className="que-flagship__container que-pricing-page__container">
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
    <div className="que-flagship__section-intro que-pricing-page__reveal">
      <p className="que-flagship__section-label">{label}</p>
      <h2 id={`${label.split(" ")[0]}-title`}>{title}</h2>
      {lead && <p>{lead}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ page */

export function QuePricingPage() {
  const rootRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = rootRef.current;
    if (!root) return;
    const { reduced } = readMotionContext();
    const heroEls = root.querySelectorAll<HTMLElement>(
      ".que-pricing-page__hero-headline, .que-pricing-page__hero-lede, .que-pricing-page__hero-actions, .que-pricing-page__hero-visual",
    );
    if (heroEls.length) {
      createRevealTimeline(heroEls, { delayMs: 120, staggerMs: 110, distancePx: 26, durationMs: 800 });
    }
    const intros = root.querySelectorAll<HTMLElement>(".que-pricing-page__reveal");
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
    <section
      ref={rootRef}
      className="que-flagship que-pricing-page"
      data-que-page="pricing"
      aria-label="QUE pricing"
    >
      <PublicSiteNav />

      {/* 1 — HERO */}
      <header className="que-flagship__hero que-pricing-page__hero">
        <div className="que-flagship__container que-flagship__hero-grid que-pricing-page__hero-grid">
          <div>
            <p className="que-flagship__eyebrow">
              <span className="que-flagship__status-dot" aria-hidden="true" />
              PRICING · COMMERCIAL CLARITY
            </p>
            <h1 className="que-pricing-page__hero-headline">
              A simpler way to choose <span className="que-flagship__hero-accent">what's right for your operation.</span>
            </h1>
            <p className="que-pricing-page__hero-lede">
              QUE's pricing reflects the operational scope, team needs, implementation
              requirements and level of control the customer chooses. There is no published price
              sheet, because a price without an accountable source is marketing, not commerce.
              What exists instead is a clearer way to reach a number: understand the operating
              shape that matches your work, see what every shape includes, and talk to QUE with
              your specifics in hand.
            </p>
            <div className="que-pricing-page__hero-model">
              <div className="que-pricing-page__hero-model-chips">
                <span><strong>What is QUE?</strong> The operating layer for booking-led work.</span>
                <span><strong>How do I choose?</strong> <Link to="#shapes">Start / Grow / Complex</Link> — three operating shapes.</span>
                <span><strong>What do I do next?</strong> Talk to QUE.</span>
              </div>
              <ol className="que-pricing-page__hero-model-flow" aria-label="How QUE's commercial terms are formed">
                <li>Operation</li>
                <li>Scope</li>
                <li>Deployment</li>
                <li>Support</li>
                <li>Commercial terms</li>
              </ol>
              <div className="que-pricing-page__hero-actions">
                <Link
                  className="que-flagship__primary-button que-pricing-page__cta--primary"
                  to="/contact"
                  onClick={() => track("cta_click", { name: "talk_to_que", page: "pricing_hero" })}
                >
                  Start with QUE <ArrowRight size={18} strokeWidth={2.6} />
                </Link>
                <Link
                  className="que-flagship__secondary-button"
                  to="/features"
                  onClick={() => track("cta_click", { name: "explore_features", page: "pricing_hero" })}
                >
                  See what's included
                </Link>
              </div>
              <p className="que-flagship__hero-caption">
                No fixed price sheet — QUE is scoped around the complexity of the operation. No
                pressure, no countdown, no invented savings.
              </p>
            </div>
          </div>
          <div className="que-pricing-page__hero-visual" aria-hidden="true">
            <div className="que-pricing-page__visual-frame">
              <img
                src="/marketing/que-product-schedule.png"
                alt="A QUE operational schedule: working windows, buffers and capacity applied to real availability"
              />
              <p className="que-pricing-page__visual-caption">
                QUE — the operational surface you are planning around.
              </p>
            </div>
          </div>
        </div>
      </header>

      <main id="que-main-content" tabIndex={-1}>
        {/* 2 — THREE OPERATING SHAPES (the most important section) */}
        <Section id="shapes">
          <SectionIntro
            label="01 — THE OPERATING SHAPES"
            title="Three ways of working. One way to choose."
            lead="QUE does not force you to decode ten tiers of nearly identical plans. Most operations fit one of three shapes, and the shape — not a badge or a discount — determines what the commercial conversation looks like."
          />
          <div className="que-pricing-page__shapes">
            {SHAPES.map((shape, i) => (
              <article
                key={shape.id}
                className={`que-pricing-page__shape que-pricing-page__reveal ${
                  shape.id === "grow" ? "que-pricing-page__shape--recommended" : ""
                }`}
                style={{ transitionDelay: `${i * 90}ms` }}
              >
                {shape.id === "grow" && (
                  <p className="que-pricing-page__shape-recommended">
                    <span aria-hidden="true">·</span> MOST COMMON FIT
                  </p>
                )}
                <p className="que-pricing-page__shape-label" aria-hidden="true">
                  Operating shape {i + 1}
                </p>
                <h3>{shape.name}</h3>
                <p className="que-pricing-page__shape-tagline">{shape.tagline}</p>
                <p className="que-pricing-page__shape-for">
                  <span className="que-pricing-page__shape-row-label">Who it is for</span>
                  {shape.for}
                </p>
                <div className="que-pricing-page__shape-needs">
                  <p className="que-pricing-page__shape-row-label">What changes</p>
                  {shape.needs.map((n) => (
                    <p key={n}>
                      <Check size={15} strokeWidth={2.8} aria-hidden="true" />
                      {n}
                    </p>
                  ))}
                  <p className="que-pricing-page__shape-row-label">Next action</p>
                </div>
                <p className="que-pricing-page__shape-note">{shape.note}</p>
                <Link
                  className="que-flagship__primary-button"
                  to={shape.href}
                  onClick={() =>
                    track("cta_click", { name: `shape_${shape.id}`, page: "pricing_shapes" })
                  }
                >
                  {shape.cta} <ArrowRight size={15} strokeWidth={2.6} />
                </Link>
              </article>
            ))}
          </div>
          <p className="que-pricing-page__shapes-coda que-pricing-page__reveal">
            All three shapes run on the same platform — the same booking engine, the same
            operational records, the same security model. The shape determines scope, deployment
            and support; it does not lock you out of capability that your operation later needs.
          </p>
        </Section>

        {/* 3 — HOW TO CHOOSE */}
        <Section id="choose" accent="light">
          <SectionIntro
            label="02 — HOW TO CHOOSE"
            title="Which way of working sounds like you?"
            lead="Answer these four questions and the right shape usually becomes obvious. If it does not, that is what the conversation is for."
          />
          <div className="que-pricing-page__choose-grid">
            <div className="que-pricing-page__choose-card">
              <Building2 size={22} strokeWidth={2} aria-hidden="true" />
              <h3>Where does the booking happen today?</h3>
              <p>
                If it happens on the phone, in a notebook or across three different tools, the
                operation needs the Start shape: one reliable surface that customers and staff can
                both trust.
              </p>
            </div>
            <div className="que-pricing-page__choose-card">
              <Users size={22} strokeWidth={2} aria-hidden="true" />
              <h3>Who carries the coordination?</h3>
              <p>
                If one person is still the human router between staff, rooms and customers, the
                operation is ready for the Grow shape — team schedules, shared resources and
                automation take that burden off.
              </p>
            </div>
            <div className="que-pricing-page__choose-card">
              <MapPin size={22} strokeWidth={2} aria-hidden="true" />
              <h3>How many places does the work happen?</h3>
              <p>
                Multiple locations with shared teams, custom workflows or control requirements
                place the operation in the Complex shape, where implementation and support are
                shaped around the organization.
              </p>
            </div>
            <div className="que-pricing-page__choose-card">
              <ShieldCheck size={22} strokeWidth={2} aria-hidden="true" />
              <h3>Where does the software run?</h3>
              <p>
                If the organization needs to control where and how the platform operates — its
                own infrastructure, its own backup, its own review — that requirement points to
                self-hosted deployment, covered under the Complex shape.
              </p>
            </div>
          </div>
        </Section>

        {/* 4 — WHAT YOU'RE ACTUALLY GETTING */}
        <Section id="value-stack">
          <SectionIntro
            label="03 — WHAT THE MONEY BUILDS"
            title="You're not paying for another calendar."
            lead="Most booking tools sell a time slot. QUE sells the operating layer the time slot sits on top of — and the layers below explain why the commercial model is shaped around scope, not seats."
          />
          <div className="que-pricing-page__stack">
            {VALUE_LAYERS.map((layer, i) => (
              <div
                key={layer.title}
                className="que-pricing-page__stack-card que-pricing-page__reveal"
                style={{ transitionDelay: `${i * 80}ms` }}
              >
                <div className="que-pricing-page__stack-head">
                  <layer.icon size={22} strokeWidth={2} aria-hidden="true" />
                  <h3>{layer.title}</h3>
                </div>
                <ul>
                  {layer.items.map((item) => (
                    <li key={item}>
                      <Check size={15} strokeWidth={2.8} aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
                <Link
                  className="que-pricing-page__stack-link"
                  to={layer.link}
                  onClick={() =>
                    track("cta_click", { name: `stack_${layer.title.toLowerCase().replace(/\s+/g, "_")}`, page: "pricing_value_stack" })
                  }
                >
                  {layer.linkLabel} <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
          <p className="que-pricing-page__stack-coda que-pricing-page__reveal">
            The point of the stack: a booking is where the value lands, but the booking is only as
            good as the engine, team, automation and platform underneath it. Every one of those
            layers is real product — described on the{" "}
            <a href="/platform/booking-engine">booking engine page</a> and{" "}
            <Link to="/features">features page</Link>, in checkable form.
          </p>
        </Section>

        {/* 5 — CAPABILITY COMPARISON */}
        <Section id="comparison" accent="light">
          <SectionIntro
            label="04 — CAPABILITY BY SHAPE"
            title="What each shape includes."
            lead="Grouped by what actually matters to an operation, not by feature-table theater. ✓ means included. Where a capability depends on engagement scope, the honest mark is Custom — and the conversation defines it."
          />
          <div className="que-pricing-page__compare-wrap que-pricing-page__compare--desktop" role="region" aria-label="Capability comparison across operating shapes" tabIndex={0}>
            <table className="que-pricing-page__compare">
              <thead>
                <tr>
                  <th scope="col">Capability</th>
                  <th scope="col">Start</th>
                  <th scope="col">Grow</th>
                  <th scope="col">Complex</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map((group) => (
                  <React.Fragment key={group.group}>
                    <tr className="que-pricing-page__compare-group">
                      <td colSpan={4}>{group.group}</td>
                    </tr>
                    {group.items.map((item) => (
                      <tr key={item.name}>
                        <td>{item.name}</td>
                        <td className={item.start === "✓" ? "que-pricing-page__ok" : item.start === "—" ? "que-pricing-page__na" : "que-pricing-page__custom"}>
                          {item.start === "✓" ? <Check size={16} strokeWidth={2.8} aria-hidden="true" /> : item.start}
                        </td>
                        <td className={item.grow === "✓" ? "que-pricing-page__ok" : item.grow === "—" ? "que-pricing-page__na" : "que-pricing-page__custom"}>
                          {item.grow === "✓" ? <Check size={16} strokeWidth={2.8} aria-hidden="true" /> : item.grow}
                        </td>
                        <td className={item.complex === "✓" ? "que-pricing-page__ok" : item.complex === "—" ? "que-pricing-page__na" : "que-pricing-page__custom"}>
                          {item.complex === "✓" ? <Check size={16} strokeWidth={2.8} aria-hidden="true" /> : item.complex}
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="que-pricing-page__compare-wrap que-pricing-page__compare-mobile">
            {COMPARISON.map((group) => (
              <React.Fragment key={group.group}>
                <dt className="que-pricing-page__compare-mobile-group">{group.group}</dt>
                {group.items.map((item) => (
                  <div key={item.name} className="que-pricing-page__compare-mobile-row">
                    <div className="que-pricing-page__compare-mobile-name">{item.name}</div>
                    <div className="que-pricing-page__compare-mobile-marks">
                      {[
                        { shape: "Start", mark: item.start },
                        { shape: "Grow", mark: item.grow },
                        { shape: "Complex", mark: item.complex },
                      ].map(({ shape, mark }) => (
                        <span
                          key={shape}
                          className={
                            mark === "✓"
                              ? "que-pricing-page__ok"
                              : mark === "—"
                                ? "que-pricing-page__na"
                                : "que-pricing-page__custom"
                          }
                        >
                          <span className="que-pricing-page__compare-mobile-shape">{shape}</span>
                          {mark === "✓" ? (
                            <>
                              <Check size={14} strokeWidth={2.8} aria-hidden="true" /> Yes
                            </>
                          ) : mark === "—" ? (
                            "Not included"
                          ) : (
                            "Custom"
                          )}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </React.Fragment>
            ))}
          </dl>
          <p className="que-pricing-page__compare-note que-pricing-page__reveal">
            The marks above describe capability scope, not price. What each shape costs is agreed
            in the commercial conversation — and what it does not include is shown here rather
            than discovered later.
          </p>
        </Section>

        {/* 6 — VALUE STORY */}
        <Section id="value">
          <SectionIntro
            label="05 — WHERE THE VALUE COMES FROM"
            title="The value isn't another seat in another tool."
            lead="Commercial value in a booking-led operation does not come from a license key. It comes from work that stops happening by hand. That is measurable from the inside of the operation, which is why the honest claims are process claims."
          />
          <div className="que-pricing-page__value-grid">
            <div className="que-pricing-page__value-item">
              <h3>Less manual coordination</h3>
              <p>
                Availability computed once, at the database, instead of re-checked on every phone
                call and message thread. The staff who used to be the router become staff who do
                the work.
              </p>
            </div>
            <div className="que-pricing-page__value-item">
              <h3>Fewer repeated updates</h3>
              <p>
                A reschedule updates the customer's confirmation, the staff notification, the
                resource window and the calendar sync in one operation — one change instead of
                five messages and the follow-ups to fix them.
              </p>
            </div>
            <div className="que-pricing-page__value-item">
              <h3>Better visibility</h3>
              <p>
                The day is visible as it actually is — bookings, buffers, capacity and at-risk
                slots in one place — so problems surface as signals instead of surprises.
              </p>
            </div>
            <div className="que-pricing-page__value-item">
              <h3>A consistent customer experience</h3>
              <p>
                The same honest availability, the same change rules and the same follow-up for
                every customer, regardless of which staff member happens to answer.
              </p>
            </div>
            <div className="que-pricing-page__value-item">
              <h3>Operations that scale without re-platforming</h3>
              <p>
                More services, staff, locations and resources join an operation that is already
                running. Growth extends the configuration; it does not restart the project.
              </p>
            </div>
            <div className="que-pricing-page__value-item">
              <h3>Where the claim ends</h3>
              <p>
                This page will not promise revenue uplift or hours saved per week — those numbers
                belong to your operation, not to marketing. What is promised is the mechanism:
                coordination, updates and visibility that stop leaking time.
              </p>
            </div>
          </div>
        </Section>

        {/* 7 — IMPLEMENTATION */}
        <Section id="implementation" accent="light">
          <SectionIntro
            label="06 — WHAT HAPPENS AFTER YOU CHOOSE"
            title="A path, not a cliff."
            lead="Pricing questions usually turn out to be implementation questions. This is the honest shape of the path — five steps, defined before they begin."
          />
          <ol className="que-pricing-page__impl-steps">
            {IMPLEMENTATION.map((step) => (
              <li key={step.num} className="que-pricing-page__impl-step que-pricing-page__reveal">
                <span className="que-pricing-page__impl-num" aria-hidden="true">{step.num}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="que-pricing-page__impl-note que-pricing-page__reveal">
            Instant setup is not promised because it is not true — a real operation needs real
            configuration. What is true is that the path is defined, scoped and agreed before it
            starts, and the first workflow goes live before the whole project does.
          </p>
        </Section>

        {/* 8 — SELF-HOSTING / CONTROL */}
        <Section id="control">
          <SectionIntro
            label="07 — CONTROL AND SELF-HOSTING"
            title="Need more control over where and how QUE runs?"
            lead="Two deployment models, one platform. The difference is where the responsibility sits — and the responsibility should be assigned honestly, not assumed."
          />
          <div className="que-pricing-page__deploy-grid">
            <div className="que-pricing-page__deploy-card">
              <h3>Standard deployment</h3>
              <p>
                QUE operates the infrastructure: hosting, backups, observability and recovery.
                The operation keeps its data inside its tenant boundary, with tenant-isolated
                access — what one surface can read is defined by its credentials and nothing
                beyond its tenant is visible at all.
              </p>
              <p>
                <strong>QUE carries:</strong> infrastructure, backups, monitoring, recovery.
                <br />
                <strong>You carry:</strong> your content, your operation, your people.
              </p>
            </div>
            <div className="que-pricing-page__deploy-card que-pricing-page__deploy-card--self">
              <h3>Self-hosted deployment</h3>
              <p>
                The same platform, running on your infrastructure. QUE supports self-hosted
                deployment, and the architecture is documented on the security page. With control
                comes operator responsibility — hosting, backup, secrets, observability and
                maintenance are then your team's work.
              </p>
              <p>
                <strong>You carry:</strong> infrastructure, backups, secrets, monitoring,
                recovery.
                <br />
                <strong>QUE carries:</strong> the platform, the documentation, deployment support
                as agreed in the engagement.
              </p>
              <p className="que-pricing-page__deploy-links">
                <Link to="/security">Security & deployment model <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" /></Link>
                <a href="/documentation">Documentation <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" /></a>
              </p>
            </div>
          </div>
        </Section>

        {/* 9 — SUPPORT */}
        <Section id="support" accent="light">
          <SectionIntro
            label="08 — SUPPORT"
            title="You should know what help comes with the plan."
            lead="Support is described here as it actually is, without invented response-time guarantees. What is promised is a monitored route and honest scoping."
          />
          <div className="que-pricing-page__support-grid">
            <div className="que-pricing-page__support-item">
              <MessageSquare size={20} strokeWidth={2} aria-hidden="true" />
              <h3>A monitored contact route</h3>
              <p>Questions about your operation reach a monitored channel — <Link to="/contact">contact QUE</Link> — rather than disappearing into an unwatched inbox.</p>
            </div>
            <div className="que-pricing-page__support-item">
              <FileText size={20} strokeWidth={2} aria-hidden="true" />
              <h3>Documentation</h3>
              <p>The operational documentation covers configuration, deployment and the interfaces between your operation and the platform — <a href="/documentation">read it directly</a>.</p>
            </div>
            <div className="que-pricing-page__support-item">
              <CalendarDays size={20} strokeWidth={2} aria-hidden="true" />
              <h3>Implementation support</h3>
              <p>Scoped per engagement as part of the commercial terms. What support includes is defined before the engagement begins, so there is no ambiguity mid-project.</p>
            </div>
            <div className="que-pricing-page__support-item">
              <ShieldCheck size={20} strokeWidth={2} aria-hidden="true" />
              <h3>Security review</h3>
              <p>For operations with audit or compliance needs, security review is part of the Complex-shape conversation — the controls are documented on the <Link to="/security">security page</Link> and reviewable.</p>
            </div>
          </div>
          <p className="que-pricing-page__support-note que-pricing-page__reveal">
            Specific service levels — hours, response expectations, escalation paths — are stated
            in the commercial terms of your engagement. This page does not invent them, because a
            support promise that has not been operationally agreed is a marketing promise.
          </p>
        </Section>

        {/* 10 — BILLING CLARITY */}
        <Section id="billing">
          <SectionIntro
            label="09 — BILLING CLARITY"
            title="What the money conversation looks like."
            lead="Every answer below is the actual policy position. Where the answer depends on your agreement, it says so — that is the clarity, not a dodge."
          />
          <div className="que-pricing-page__billing">
            {BILLING_FACTS.map((fact) => (
              <div key={fact.q} className="que-pricing-page__billing-item que-pricing-page__reveal">
                <h3>{fact.q}</h3>
                <p>{fact.a}</p>
              </div>
            ))}
          </div>
          <p className="que-pricing-page__billing-links que-pricing-page__reveal">
            <Link to="/refund-policy">Refund policy <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" /></Link>
            <Link to="/legal/terms">Terms <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" /></Link>
          </p>
        </Section>

        {/* 11 — FAQ */}
        <Section id="faq" accent="light">
          <SectionIntro
            label="10 — HONEST ANSWERS"
            title="Questions buyers ask."
            lead="Direct answers to the purchasing questions. Where an answer depends on your specific operation, the answer says where that gets resolved."
          />
          <div className="que-pricing-page__faq">
            {FAQS.map((f) => (
              <div key={f.q} className="que-pricing-page__faq-item">
                <h3>{f.q}</h3>
                <p>{f.a}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* 12 — TRUST */}
        <Section id="trust">
          <SectionIntro
            label="11 — WHAT YOU CAN VERIFY"
            title="Trust is checked, not claimed."
            lead="Before any commercial commitment, the buyer should verify the platform itself. Everything below is real material on this site, and it is the same material the sales conversation will use."
          />
          <div className="que-pricing-page__trust-grid">
            <div className="que-pricing-page__trust-item">
              <ShieldCheck size={20} strokeWidth={2} aria-hidden="true" />
              <h3>Security & deployment</h3>
              <p>The deployment model, tenant isolation and security controls are documented on the security page — readable, checkable, no sales gloss.</p>
              <Link to="/security">Security page <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" /></Link>
            </div>
            <div className="que-pricing-page__trust-item">
              <FileText size={20} strokeWidth={2} aria-hidden="true" />
              <h3>Documentation</h3>
              <p>How the platform actually works — booking, availability, deployment, interfaces — written for the technical evaluator, not the pitch deck.</p>
              <a href="/documentation">Documentation <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" /></a>
            </div>
            <div className="que-pricing-page__trust-item">
              <Layers size={20} strokeWidth={2} aria-hidden="true" />
              <h3>Implementation detail</h3>
              <p>The booking engine page shows the real product surfaces — state transitions, rules, availability computation — exactly what the operation will run on.</p>
              <a href="/platform/booking-engine" onClick={() => track("cta_click", { name: "trust_booking_engine", page: "pricing_trust" })}>
                Booking engine page <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" />
              </a>
            </div>
            <div className="que-pricing-page__trust-item">
              <MessageSquare size={20} strokeWidth={2} aria-hidden="true" />
              <h3>Contact & company</h3>
              <p>A real route to a real team, with the same answers the commercial conversation will give. If something on this page cannot be verified, that belongs in the conversation too.</p>
              <Link to="/contact">Contact QUE <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" /></Link>
            </div>
          </div>
        </Section>

        {/* 13 — THE SALES MESSAGE */}
        <Section id="message" accent="light">
          <div className="que-pricing-page__message que-pricing-page__reveal">
            <p className="que-flagship__eyebrow">
              <span className="que-flagship__status-dot" aria-hidden="true" />
              THE SALES MESSAGE
            </p>
            <blockquote>
              Choose the setup that matches the complexity of your operation. Start with one
              workflow and expand when you're ready. Talk to us when your requirements go beyond
              the standard plan.
            </blockquote>
            <p>
              That is the whole commercial philosophy: the complexity of your operation decides
              the shape, the shape decides the terms, and the terms are agreed openly before the
              work starts. The conversation does not depend on an artificial deadline or a
              pressure tactic — a company that expects to be trusted does not need either.
            </p>
          </div>
        </Section>

        {/* 14 — FINAL CTA */}
        <section
          className="que-flagship__closing que-pricing-page__closing"
          aria-label="Start with QUE"
        >
          <div className="que-flagship__container que-flagship__closing-inner que-pricing-page__closing-inner">
            <p className="que-flagship__eyebrow">
              <span className="que-flagship__status-dot" aria-hidden="true" />
              THE NEXT STEP
            </p>
            <h2>
              Ready to make the operation <span className="que-flagship__hero-accent">easier to run?</span>
            </h2>
            <p>
              Tell QUE about your operation — the business type, team size, locations, booking
              volume, current systems and timeline — and the commercial conversation starts from
              your specifics, not from a generic sheet.
            </p>
            <div className="que-pricing-page__closing-actions">
              <Link
                className="que-flagship__primary-button"
                to="/contact"
                onClick={() => track("cta_click", { name: "talk_to_que", page: "pricing_closing" })}
              >
                Start with QUE <ArrowRight size={16} strokeWidth={2.6} />
              </Link>
              <Link
                className="que-flagship__secondary-button"
                to="/auth" search={{ mode: "signup" }}
                onClick={() => track("cta_click", { name: "get_started", page: "pricing_closing" })}
              >
                Create a QUE workspace
              </Link>
              <Link
                className="que-flagship__secondary-button"
                to="/features"
                onClick={() => track("cta_click", { name: "explore_features", page: "pricing_closing" })}
              >
                Explore features
              </Link>
            </div>
          </div>
        </section>
      </main>

      <QueSiteFooter />
    </section>
  );
}
