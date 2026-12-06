/**
 * QUE — Transparent Flat-Rate Pricing.
 *
 * Direct pricing with zero take-rates and zero commission per booking.
 * Three clear operational tiers: Starter ($39/mo), Growth ($99/mo), and Enterprise (Custom).
 * Includes 14-day free trial, Stripe card holds, and full calendar sync.
 */
import React, { useState, useEffect, useRef } from "react";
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
import { createRevealTimeline, readMotionContext } from "@/lib/que-motion-choreography";

gsap.registerPlugin(ScrollTrigger);

/* ------------------------------------------------------------------ data */

type Shape = "start" | "grow" | "complex";

interface OperatingShape {
  id: Shape;
  name: string;
  monthlyPrice: string;
  annualPrice: string;
  period: string;
  badge?: string;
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
    name: "Starter",
    monthlyPrice: "$39",
    annualPrice: "$29",
    period: "/ month",
    tagline: "For solo practitioners & boutique studios.",
    for: "A single location practice wanting dependable online booking, automated reminder emails, and zero double-bookings.",
    needs: [
      "1 Location · Up to 3 staff seats",
      "Unlimited client appointments & bookings",
      "Real-time 2-way Google & Outlook sync",
      "Buffer management & cancellation policies",
      "Direct client self-serve booking link",
    ],
    cta: "Start 14-Day Free Trial",
    href: "/auth?mode=signup",
    note: "Zero setup fee. Full access to the booking engine. No credit card required to begin.",
  },
  {
    id: "grow",
    name: "Growth",
    monthlyPrice: "$99",
    annualPrice: "$79",
    period: "/ month",
    badge: "MOST POPULAR",
    tagline: "For busy clinics, medspas & multi-chair salons.",
    for: "Growing practices that need automated SMS reminders, room/equipment capacity locks, and Stripe card deposit holds.",
    needs: [
      "Up to 3 Locations · Up to 10 staff seats",
      "Stripe card holds & upfront deposit collection",
      "Room & equipment capacity lock (no collisions)",
      "Automated SMS & WhatsApp reminder waves",
      "Waitlist auto-promotion & recurring packages",
      "Role-based practitioner permissions",
    ],
    cta: "Start 14-Day Free Trial",
    href: "/auth?mode=signup",
    note: "Cuts no-shows by up to 85% with automated card deposits and SMS reminders.",
  },
  {
    id: "complex",
    name: "Enterprise",
    monthlyPrice: "Custom",
    annualPrice: "Custom",
    period: "tailored scope",
    tagline: "For regional chains & high-volume franchises.",
    for: "Multi-location networks needing centralized catalog governance, local manager overrides, dedicated DB isolation, and custom SLA.",
    needs: [
      "Unlimited Locations & Staff seats",
      "Central service catalog with regional pricing rules",
      "Executive roll-up reporting & multi-site audit logs",
      "Custom domain SSL & white-label customer portal",
      "Dedicated database isolation & self-hosting support",
      "Dedicated onboarding engineer & Enterprise SLA",
    ],
    cta: "Schedule Scoping Call",
    href: "/contact",
    note: "Custom enterprise contract, security audit review, and tailored data migration.",
  },
];

/* The value stack — every layer is a verified QUE capability set. */
const VALUE_LAYERS = [
  {
    icon: CalendarDays,
    title: "Customer experience",
    items: [
      "Booking flows with honest availability",
      "Forms and customer records",
      "Confirmations, reminders and follow-up",
    ],
    link: "/platform/booking-engine",
    linkLabel: "See the booking engine",
  },
  {
    icon: Layers,
    title: "Operational engine",
    items: [
      "Availability, buffers and capacity",
      "Bookings and change rules",
      "Teams and multi-staff routing",
      "Rooms, equipment and shared resources",
    ],
    link: "/features",
    linkLabel: "See the features",
  },
  {
    icon: Gauge,
    title: "Business layer",
    items: [
      "Payments on bookings (provider-dependent)",
      "Reminder and notification automation",
      "Visibility across the operation",
    ],
    link: "/features",
    linkLabel: "See what's included",
  },
  {
    icon: ShieldCheck,
    title: "Platform",
    items: [
      "Tenant isolation and security controls",
      "Calendar sync and integrations",
      "Self-hosting where supported",
      "Headless surfaces for your own frontend",
    ],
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
  {
    num: "1",
    title: "Plan",
    body: "Choose the operating shape that matches your operation. For complex requirements, that choice comes from a conversation, not a form.",
  },
  {
    num: "2",
    title: "Setup",
    body: "Configure services, working hours, buffers, staff and resources. Start with one real service so the configuration is tested against reality.",
  },
  {
    num: "3",
    title: "Connect",
    body: "Bring in what your operation already uses — calendars, team routines, existing customer flows. Where integration is custom, its scope is defined before it begins.",
  },
  {
    num: "4",
    title: "Launch",
    body: "Go live with the most important booking flow first. A controlled first workflow is how operational changes stick.",
  },
  {
    num: "5",
    title: "Expand",
    body: "Add more services, locations, resources and workflows when the first one is running smoothly. QUE's model is built to grow with the operation, not to require a re-platform.",
  },
];

const FAQS = [
  {
    q: "Can I evaluate QUE before committing to a paid plan?",
    a: "Yes. Every plan includes a 14-day evaluation period with zero setup fees and full access to the booking engine, calendar sync, and notification tools. No credit card is required to test the platform.",
  },
  {
    q: "Do you take a commission cut of my booking revenue?",
    a: "Never. Unlike aggregators and marketplaces, QUE charges a predictable flat monthly software subscription. All your service fees and client payments deposit directly into your connected Stripe or bank account.",
  },
  {
    q: "How do deposits and no-show protection work?",
    a: "You can configure full upfront prepayment, fixed deposits (such as $25), proportional deposit amounts, or credit-card-on-file holds. If a client cancels outside your policy window or fails to show up, cancellation terms apply automatically.",
  },
  {
    q: "Can I import my existing clients, staff, and services?",
    a: "Yes. QUE includes a CSV import tool for client records, past appointment histories, and service catalogs. For Growth and Enterprise tiers, our support team will assist with data migration from legacy booking software.",
  },
  {
    q: "How does 2-way calendar sync work with Google and Outlook?",
    a: "Each staff member can connect their Google Calendar, Apple iCloud, or Microsoft Outlook. External personal events automatically block out availability in QUE, and new client bookings instantly appear on their personal phones.",
  },
  {
    q: "Can I upgrade, downgrade, or cancel anytime?",
    a: "Yes. You can switch between Starter and Growth or cancel your subscription at any time directly from your dashboard settings. There are no multi-year lock-ins for standard plans.",
  },
];

const BILLING_FACTS = [
  {
    q: "Is billing monthly or annual?",
    a: "You choose between flexible monthly billing or save 20% by paying annually upfront. Both options include automatic invoices and Stripe payment receipts.",
  },
  {
    q: "When does billing begin?",
    a: "Billing begins immediately after your 14-day free trial ends. If you cancel before day 14, your card is never charged.",
  },
  {
    q: "Can I cancel my subscription?",
    a: "Yes. Cancel with one click directly inside your billing dashboard anytime. You retain full system access until the end of your prepaid billing period.",
  },
  {
    q: "Are there hidden implementation or setup fees?",
    a: "Zero. Self-serve onboarding, CSV client importing, and calendar integrations are included free on every plan. Custom enterprise data migrations are scoped transparently on request.",
  },
  {
    q: "Are there booking volume limits?",
    a: "None. All plans include unlimited client bookings and appointments. We charge based on active team seats and locations, never per customer reservation.",
  },
  {
    q: "Are taxes included in the price?",
    a: "Local sales taxes and VAT are calculated automatically at checkout based on your business address.",
  },
  {
    q: "How do refunds work?",
    a: "We offer an unconditional 14-day money-back guarantee if QUE does not meet your operational expectations. Just message support for an immediate refund.",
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
      className={`que-flagship__section que-pricing-page__section que-pricing-page__section--${accent} ${className ?? ""}`}
      aria-labelledby={id ? `${id}-title` : undefined}
    >
      <div className="que-flagship__container que-pricing-page__container">{children}</div>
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
  const [isAnnual, setIsAnnual] = useState(true);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = rootRef.current;
    if (!root) return;
    const { reduced } = readMotionContext();
    const heroEls = root.querySelectorAll<HTMLElement>(
      ".que-pricing-page__hero-headline, .que-pricing-page__hero-lede, .que-pricing-page__hero-actions, .que-pricing-page__hero-visual",
    );
    if (heroEls.length) {
      createRevealTimeline(heroEls, {
        delayMs: 120,
        staggerMs: 110,
        distancePx: 26,
        durationMs: 800,
      });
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
              TRANSPARENT PRICING · ZERO HIDDEN FEES
            </p>
            <h1 className="que-pricing-page__hero-headline">
              Predictable pricing{" "}
              <span className="que-flagship__hero-accent">built for service businesses.</span>
            </h1>
            <p className="que-pricing-page__hero-lede">
              Start with a 14-day free trial. Scale as your team and locations grow. Every tier
              includes full booking engine capabilities, real-time calendar sync, and our
              zero-double-booking guarantee. No per-booking cut or hidden payment fees.
            </p>
            <div className="que-pricing-page__hero-model">
              <div className="que-pricing-page__hero-model-chips">
                <span>
                  <strong>Free Trial:</strong> 14 days full access
                </span>
                <span>
                  <strong>Guaranteed:</strong> 99.99% booking uptime SLA
                </span>
              </div>
              <ol
                className="que-pricing-page__hero-model-flow"
                aria-label="How QUE's commercial terms are formed"
              >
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
                  onClick={() =>
                    track("cta_click", { name: "explore_features", page: "pricing_hero" })
                  }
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
                alt="Placeholder: Multi-column practitioner and room schedule in QUE showing real-time working windows, buffer intervals, and live client booking statuses. Dark mode UI in mineral night (#07111f) with electric signal lime (#d2ff3f) highlights, 16:9 aspect ratio."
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
            label="01 — TRANSPARENT TIERS"
            title="Simple, transparent plans that grow with your business."
            lead="Choose the plan that matches your current scale. Every plan includes full booking capabilities, unlimited client appointments, and 2-way calendar sync. Upgrade or downgrade anytime."
          />

          {/* Billing Frequency Toggle */}
          <div className="que-pricing-page__billing-toggle-wrap que-pricing-page__reveal">
            <div
              className="que-pricing-page__billing-toggle"
              role="radiogroup"
              aria-label="Billing frequency"
            >
              <button
                type="button"
                role="radio"
                aria-checked={!isAnnual}
                className={`que-pricing-page__toggle-btn ${!isAnnual ? "is-active" : ""}`}
                onClick={() => setIsAnnual(false)}
              >
                Monthly billing
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={isAnnual}
                className={`que-pricing-page__toggle-btn ${isAnnual ? "is-active" : ""}`}
                onClick={() => setIsAnnual(true)}
              >
                Annual billing{" "}
                <span className="que-pricing-page__save-pill que-pill-shimmer">Save 20%</span>
              </button>
            </div>
          </div>

          <div className="que-pricing-page__shapes">
            {SHAPES.map((shape, i) => {
              const price = isAnnual ? shape.annualPrice : shape.monthlyPrice;
              return (
                <article
                  key={shape.id}
                  className={`que-pricing-page__shape que-interactive-card que-pricing-page__reveal ${
                    shape.id === "grow" ? "que-pricing-page__shape--recommended" : ""
                  }`}
                  style={{ transitionDelay: `${i * 90}ms` }}
                >
                  {shape.badge && (
                    <p className="que-pricing-page__shape-recommended">
                      <span aria-hidden="true">·</span> {shape.badge}
                    </p>
                  )}
                  <p className="que-pricing-page__shape-label" aria-hidden="true">
                    Plan 0{i + 1}
                  </p>
                  <h3>{shape.name}</h3>

                  <div className="que-pricing-page__price-block">
                    <span className="que-pricing-page__price-amount">{price}</span>
                    <span className="que-pricing-page__price-period">{shape.period}</span>
                  </div>

                  <p className="que-pricing-page__shape-tagline">{shape.tagline}</p>
                  <p className="que-pricing-page__shape-for">
                    <span className="que-pricing-page__shape-row-label">Best for</span>
                    {shape.for}
                  </p>
                  <div className="que-pricing-page__shape-needs">
                    <p className="que-pricing-page__shape-row-label">What's included</p>
                    {shape.needs.map((n) => (
                      <p key={n}>
                        <Check
                          className="que-icon-hover-bounce"
                          size={15}
                          strokeWidth={2.8}
                          aria-hidden="true"
                        />
                        {n}
                      </p>
                    ))}
                  </div>
                  <p className="que-pricing-page__shape-note">{shape.note}</p>
                  <Link
                    className="que-flagship__primary-button"
                    to={shape.href}
                    onClick={() =>
                      track("cta_click", { name: `shape_${shape.id}`, page: "pricing_shapes" })
                    }
                  >
                    {shape.cta}{" "}
                    <ArrowRight className="que-icon-hover-slide" size={15} strokeWidth={2.6} />
                  </Link>
                </article>
              );
            })}
          </div>
          <p className="que-pricing-page__shapes-coda que-pricing-page__reveal">
            All three shapes run on the same platform — the same booking engine, the same
            operational records, the same security model. The shape determines scope, deployment and
            support; it does not lock you out of capability that your operation later needs.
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
                Multiple locations with shared teams, custom workflows or control requirements place
                the operation in the Complex shape, where implementation and support are shaped
                around the organization.
              </p>
            </div>
            <div className="que-pricing-page__choose-card">
              <ShieldCheck size={22} strokeWidth={2} aria-hidden="true" />
              <h3>Where does the software run?</h3>
              <p>
                If the organization needs to control where and how the platform operates — its own
                infrastructure, its own backup, its own review — that requirement points to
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
                    track("cta_click", {
                      name: `stack_${layer.title.toLowerCase().replace(/\s+/g, "_")}`,
                      page: "pricing_value_stack",
                    })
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
          <div
            className="que-pricing-page__compare-wrap que-pricing-page__compare--desktop"
            role="region"
            aria-label="Capability comparison across operating shapes"
            tabIndex={0}
          >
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
                        <td
                          className={
                            item.start === "✓"
                              ? "que-pricing-page__ok"
                              : item.start === "—"
                                ? "que-pricing-page__na"
                                : "que-pricing-page__custom"
                          }
                        >
                          {item.start === "✓" ? (
                            <Check size={16} strokeWidth={2.8} aria-hidden="true" />
                          ) : (
                            item.start
                          )}
                        </td>
                        <td
                          className={
                            item.grow === "✓"
                              ? "que-pricing-page__ok"
                              : item.grow === "—"
                                ? "que-pricing-page__na"
                                : "que-pricing-page__custom"
                          }
                        >
                          {item.grow === "✓" ? (
                            <Check size={16} strokeWidth={2.8} aria-hidden="true" />
                          ) : (
                            item.grow
                          )}
                        </td>
                        <td
                          className={
                            item.complex === "✓"
                              ? "que-pricing-page__ok"
                              : item.complex === "—"
                                ? "que-pricing-page__na"
                                : "que-pricing-page__custom"
                          }
                        >
                          {item.complex === "✓" ? (
                            <Check size={16} strokeWidth={2.8} aria-hidden="true" />
                          ) : (
                            item.complex
                          )}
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
            The marks above describe capability scope, not price. What each shape costs is agreed in
            the commercial conversation — and what it does not include is shown here rather than
            discovered later.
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
                call and message thread. The staff who used to be the router become staff who do the
                work.
              </p>
            </div>
            <div className="que-pricing-page__value-item">
              <h3>Fewer repeated updates</h3>
              <p>
                A reschedule updates the customer's confirmation, the staff notification, the
                resource window and the calendar sync in one operation — one change instead of five
                messages and the follow-ups to fix them.
              </p>
            </div>
            <div className="que-pricing-page__value-item">
              <h3>Better visibility</h3>
              <p>
                The day is visible as it actually is — bookings, buffers, capacity and at-risk slots
                in one place — so problems surface as signals instead of surprises.
              </p>
            </div>
            <div className="que-pricing-page__value-item">
              <h3>A consistent customer experience</h3>
              <p>
                The same honest availability, the same change rules and the same follow-up for every
                customer, regardless of which staff member happens to answer.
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
                <span className="que-pricing-page__impl-num" aria-hidden="true">
                  {step.num}
                </span>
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
                QUE operates the infrastructure: hosting, backups, observability and recovery. The
                operation keeps its data inside its tenant boundary, with tenant-isolated access —
                what one surface can read is defined by its credentials and nothing beyond its
                tenant is visible at all.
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
                <strong>You carry:</strong> infrastructure, backups, secrets, monitoring, recovery.
                <br />
                <strong>QUE carries:</strong> the platform, the documentation, deployment support as
                agreed in the engagement.
              </p>
              <p className="que-pricing-page__deploy-links">
                <Link to="/security">
                  Security & deployment model{" "}
                  <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" />
                </Link>
                <a href="/documentation">
                  Documentation <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" />
                </a>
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
              <p>
                Questions about your operation reach a monitored channel —{" "}
                <Link to="/contact">contact QUE</Link> — rather than disappearing into an unwatched
                inbox.
              </p>
            </div>
            <div className="que-pricing-page__support-item">
              <FileText size={20} strokeWidth={2} aria-hidden="true" />
              <h3>Documentation</h3>
              <p>
                The operational documentation covers configuration, deployment and the interfaces
                between your operation and the platform —{" "}
                <a href="/documentation">read it directly</a>.
              </p>
            </div>
            <div className="que-pricing-page__support-item">
              <CalendarDays size={20} strokeWidth={2} aria-hidden="true" />
              <h3>Implementation support</h3>
              <p>
                Scoped per engagement as part of the commercial terms. What support includes is
                defined before the engagement begins, so there is no ambiguity mid-project.
              </p>
            </div>
            <div className="que-pricing-page__support-item">
              <ShieldCheck size={20} strokeWidth={2} aria-hidden="true" />
              <h3>Security review</h3>
              <p>
                For operations with audit or compliance needs, security review is part of the
                Complex-shape conversation — the controls are documented on the{" "}
                <Link to="/security">security page</Link> and reviewable.
              </p>
            </div>
          </div>
          <p className="que-pricing-page__support-note que-pricing-page__reveal">
            Specific service levels — hours, response expectations, escalation paths — are stated in
            the commercial terms of your engagement. This page does not invent them, because a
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
            <Link to="/refund-policy">
              Refund policy <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" />
            </Link>
            <Link to="/legal/terms">
              Terms <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" />
            </Link>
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
              <p>
                The deployment model, tenant isolation and security controls are documented on the
                security page — readable, checkable, no sales gloss.
              </p>
              <Link to="/security">
                Security page <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" />
              </Link>
            </div>
            <div className="que-pricing-page__trust-item">
              <FileText size={20} strokeWidth={2} aria-hidden="true" />
              <h3>Documentation</h3>
              <p>
                How the platform actually works — booking, availability, deployment, interfaces —
                written for the technical evaluator, not the pitch deck.
              </p>
              <a href="/documentation">
                Documentation <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" />
              </a>
            </div>
            <div className="que-pricing-page__trust-item">
              <Layers size={20} strokeWidth={2} aria-hidden="true" />
              <h3>Implementation detail</h3>
              <p>
                The booking engine page shows the real product surfaces — state transitions, rules,
                availability computation — exactly what the operation will run on.
              </p>
              <a
                href="/platform/booking-engine"
                onClick={() =>
                  track("cta_click", { name: "trust_booking_engine", page: "pricing_trust" })
                }
              >
                Booking engine page <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" />
              </a>
            </div>
            <div className="que-pricing-page__trust-item">
              <MessageSquare size={20} strokeWidth={2} aria-hidden="true" />
              <h3>Contact & company</h3>
              <p>
                A real route to a real team, with the same answers the commercial conversation will
                give. If something on this page cannot be verified, that belongs in the conversation
                too.
              </p>
              <Link to="/contact">
                Contact QUE <ArrowUpRight size={14} strokeWidth={2.6} aria-hidden="true" />
              </Link>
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
              workflow and expand when you're ready. Talk to us when your requirements go beyond the
              standard plan.
            </blockquote>
            <p>
              That is the whole commercial philosophy: the complexity of your operation decides the
              shape, the shape decides the terms, and the terms are agreed openly before the work
              starts. The conversation does not depend on an artificial deadline or a pressure
              tactic — a company that expects to be trusted does not need either.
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
              Ready to make the operation{" "}
              <span className="que-flagship__hero-accent">easier to run?</span>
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
                to="/auth"
                search={{ mode: "signup" }}
                onClick={() => track("cta_click", { name: "get_started", page: "pricing_closing" })}
              >
                Create a QUE workspace
              </Link>
              <Link
                className="que-flagship__secondary-button"
                to="/features"
                onClick={() =>
                  track("cta_click", { name: "explore_features", page: "pricing_closing" })
                }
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
