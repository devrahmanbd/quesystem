import { createFileRoute, Link } from "@tanstack/react-router";
import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { resolveTenantByRequestHost } from "@/lib/tenant.functions";
import { getTenantTheme } from "@/lib/tenant-theme.functions";
import { getTenantPage } from "@/lib/pages.public.functions";
import { TenantHomeInline, WildcardUnknown } from "@/components/tenant-host-render";
import { BrandStyle } from "@/components/brand-style";
import { QueLogo } from "@/components/que-logo";
import {
  formatPlanPrice,
  getMarketingConfig,
  type MarketingConfig,
  type MarketingPlan,
  type MarketingSocial,
} from "@/lib/marketing-config.public.functions";
import { track } from "@/lib/analytics";
import { CANONICAL_LANDING_SECTION_META } from "@/lib/landing-architecture";
import { EvidenceBadge } from "@/components/evidence-badge";
import { findEvidenceEntry } from "@/lib/evidence-badge.helpers";
import {
  activePublicLeadAttempts,
  canSubmitPublicLead,
  nextPublicLeadAttempts,
  safePublicLeadRetryAfter,
} from "@/lib/public-lead-guard";
import {
  ArrowRight,
  Bell,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Globe,
  Layers,
  Lock,
  Mail,
  Menu,
  MessageSquare,
  ShieldCheck,
  Users,
  X,
  Zap,
} from "@/components/icons";

const FAQ_ITEMS = [
  {
    question: "What is QUE built to organise?",
    answer:
      "QUE brings bookings, availability, team coordination, customer follow-up, and operational visibility into one product. Teams use the management workspace while customers use a separate appointment experience.",
  },
  {
    question: "Can owners and staff work from the same account safely?",
    answer:
      "Yes. The subscriber workspace is role-aware: owners receive business controls, while staff receive the operational work they are permitted to handle. Customer appointments remain in a separate protected context.",
  },
  {
    question: "Where can I see current plans?",
    answer:
      "Published plans appear on this page from the live platform configuration. If you do not see the option you need, create an account or contact the QUE team to discuss the right setup.",
  },
  {
    question: "Will the public product page expose my customers' data?",
    answer:
      "No. Public product proof uses capability descriptions and only approved public configuration. Customer records and authenticated workspace routes are not indexed as public marketing content.",
  },
] as const;

const LEAD_ATTEMPT_KEY = "que_public_lead_attempts_v1";

type LeadState =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "success" }
  | { kind: "rate_limited"; retryAfterSeconds: number }
  | { kind: "error" };

type MarketingLeadPayload = {
  email: string;
  source: string;
  page: string;
  consent_marketing: true;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  referrer?: string;
};

export const Route = createFileRoute("/")({
  loader: async ({ context }) => {
    if (typeof window !== "undefined") {
      return { host: null as null, marketing: await getMarketingConfig() };
    }

    const match = await resolveTenantByRequestHost();
    if (match?.slug) {
      const [theme, page] = await Promise.all([
        getTenantTheme({ data: { slug: match.slug } }),
        getTenantPage({ data: { slug: match.slug } }),
      ]);
      if (page) {
        context.queryClient.setQueryData(["tenant-page", match.slug, "home"], page);
        context.queryClient.setQueryData(["tenant-theme", match.slug], theme);
        return {
          host: { slug: match.slug, theme } as const,
          marketing: null as MarketingConfig | null,
        };
      }
    }

    if (match && "source" in match && match.source === "wildcard-unknown") {
      return {
        host: { unknown: true, attempted: match.attemptedSlug } as const,
        marketing: null as MarketingConfig | null,
      };
    }

    return { host: null as null, marketing: await getMarketingConfig() };
  },
  head: ({ loaderData }) => {
    const social = loaderData?.marketing?.social;
    const sameAs = [
      social?.twitter,
      social?.linkedin,
      social?.github,
      social?.instagram,
      social?.youtube,
    ].filter((value): value is string => typeof value === "string" && value.length > 0);

    return {
      meta: [
        { title: "QUE — The operations layer for booking-led teams" },
        {
          name: "description",
          content:
            "QUE helps booking-led teams keep availability, customers, follow-up, and daily work in one clear operational flow.",
        },
        { name: "theme-color", content: "#07111f" },
        { property: "og:title", content: "QUE — The operations layer for booking-led teams" },
        {
          property: "og:description",
          content:
            "Keep the day visible. Move bookings, customers, and team work with less friction.",
        },
        { property: "og:type", content: "website" },
        { property: "og:url", content: "/" },
        { property: "og:image", content: "/og-preview.jpg" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: "QUE — The operations layer for booking-led teams" },
        { name: "twitter:description", content: "A clearer operating flow for booking-led teams." },
        { name: "twitter:image", content: "/og-preview.jpg" },
      ],
      links: [{ rel: "canonical", href: "/" }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: "QUE",
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web",
          }),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: FAQ_ITEMS.map((item) => ({
              "@type": "Question",
              name: item.question,
              acceptedAnswer: { "@type": "Answer", text: item.answer },
            })),
          }),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "QUE",
            url: "/",
            ...(sameAs.length ? { sameAs } : {}),
          }),
        },
      ],
    };
  },
  component: Landing,
});

function getLeadAttemptTimes(now = Date.now()) {
  if (typeof window === "undefined") return [] as number[];
  try {
    const raw = window.sessionStorage.getItem(LEAD_ATTEMPT_KEY);
    return activePublicLeadAttempts(raw ? (JSON.parse(raw) as unknown) : [], now);
  } catch {
    return [];
  }
}

function registerLeadAttempt(now = Date.now()) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      LEAD_ATTEMPT_KEY,
      JSON.stringify(nextPublicLeadAttempts(getLeadAttemptTimes(now), now)),
    );
  } catch {
    // Server-side rate limiting remains authoritative if browser storage is unavailable.
  }
}

function canAttemptLeadCapture(now = Date.now()) {
  return canSubmitPublicLead(getLeadAttemptTimes(now), now);
}

function getAttribution(): Omit<
  MarketingLeadPayload,
  "email" | "source" | "page" | "consent_marketing"
> {
  if (typeof window === "undefined") return {};
  const search = new URLSearchParams(window.location.search);
  const get = (key: string) => search.get(key) || undefined;
  return {
    utm_source: get("utm_source"),
    utm_medium: get("utm_medium"),
    utm_campaign: get("utm_campaign"),
    utm_term: get("utm_term"),
    utm_content: get("utm_content"),
    referrer: document.referrer || undefined,
  };
}

/**
 * Public lead capture deliberately uses the existing CSRF- and server-rate-limited
 * endpoint. The local guard only avoids accidental retries; the server remains the
 * source of truth for abuse protection and persistence.
 */
function useLeadCapture(source: string) {
  const [state, setState] = useState<LeadState>({ kind: "idle" });
  const controllerRef = useRef<AbortController | null>(null);
  const clearStateTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
      if (clearStateTimerRef.current !== null) window.clearTimeout(clearStateTimerRef.current);
    };
  }, []);

  const submit = async (email: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || state.kind === "sending") return false;

    if (!canAttemptLeadCapture()) {
      setState({ kind: "rate_limited", retryAfterSeconds: 5 * 60 });
      track("public_lead_blocked", { source, reason: "local_attempt_guard" });
      return false;
    }

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ kind: "sending" });
    registerLeadAttempt();

    const payload: MarketingLeadPayload = {
      email: normalizedEmail,
      source,
      page: typeof window === "undefined" ? "/" : window.location.pathname,
      consent_marketing: true,
      ...getAttribution(),
    };

    try {
      const response = await fetch("/api/public/marketing/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (response.status === 429) {
        const retryAfterSeconds = safePublicLeadRetryAfter(response.headers.get("Retry-After"));
        setState({ kind: "rate_limited", retryAfterSeconds });
        track("public_lead_blocked", {
          source,
          reason: "server_rate_limit",
          retry_after: retryAfterSeconds,
        });
        return false;
      }

      if (!response.ok) throw new Error(`lead_status_${response.status}`);

      setState({ kind: "success" });
      track("public_lead_submitted", { source });
      clearStateTimerRef.current = window.setTimeout(() => setState({ kind: "idle" }), 7_000);
      return true;
    } catch (error) {
      if ((error as { name?: string } | null)?.name === "AbortError") return false;
      setState({ kind: "error" });
      track("public_lead_failed", { source, reason: "network_or_server" });
      return false;
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  };

  return { state, submit };
}

function usePublicMotion(rootRef: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    try {
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      const reducedTransparency = window.matchMedia("(prefers-reduced-transparency: reduce)");
      const sync = () => {
        root.dataset.motion = reducedMotion.matches ? "reduced" : "standard";
        root.dataset.transparency = reducedTransparency.matches ? "reduced" : "standard";
      };
      sync();
      root.dataset.publicReady = "true";
      const listener = () => sync();
      reducedMotion.addEventListener?.("change", listener);
      reducedTransparency.addEventListener?.("change", listener);
      return () => {
        reducedMotion.removeEventListener?.("change", listener);
        reducedTransparency.removeEventListener?.("change", listener);
        delete root.dataset.publicReady;
        delete root.dataset.motion;
        delete root.dataset.transparency;
      };
    } catch {
      root.dataset.motion = "reduced";
      root.dataset.transparency = "reduced";
      root.dataset.publicReady = "true";
      return () => {
        delete root.dataset.publicReady;
        delete root.dataset.motion;
        delete root.dataset.transparency;
      };
    }
  }, [rootRef]);
}

function PublicReveal({
  children,
  delay = 0,
  className = "",
  priority = false,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  /** Critical first-view content must never wait for observer scheduling. */
  priority?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (
      priority ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ||
      typeof IntersectionObserver === "undefined"
    ) {
      element.dataset.revealState = "visible";
      return;
    }

    element.dataset.revealState = "hidden";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        element.dataset.revealState = "visible";
        observer.disconnect();
      },
      { threshold: 0.12, rootMargin: "0px 0px -4%" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [priority]);

  return (
    <div
      ref={ref}
      data-reveal
      data-reveal-state="visible"
      className={`que-public-reveal ${className}`}
      style={{ "--que-reveal-delay": `${delay}ms` } as React.CSSProperties}
    >
      {children}
    </div>
  );
}

function Landing() {
  const { host, marketing } = Route.useLoaderData();
  const rootRef = useRef<HTMLDivElement>(null);
  usePublicMotion(rootRef);

  if (host && "unknown" in host && host.unknown)
    return <WildcardUnknown attempted={host.attempted} />;
  if (host && "slug" in host) {
    return (
      <>
        {host.theme && (
          <BrandStyle
            accent={host.theme.accent_color}
            secondary={host.theme.secondary_color}
            fontHeading={host.theme.font_heading}
            fontBody={host.theme.font_body}
            customCss={host.theme.custom_css}
          />
        )}
        <TenantHomeInline slug={host.slug} />
      </>
    );
  }

  const config = marketing ?? { plans: [], social: emptySocial, trustLogos: [] };
  return (
    <div ref={rootRef} className="que-public" data-motion="reduced" data-transparency="reduced">
      <a className="que-public-skip" href="#main">
        Skip to main content
      </a>
      <PublicNav />
      <main id="main">
        {/* Section render order is governed by `CANONICAL_LANDING_ORDER`
            (src/lib/landing-architecture.ts). Adding, removing, or reordering
            a section without updating the registry fails the static audit. */}
        <Hero />
        <OperationalProof />
        <CapabilityGrid trustLogos={config.trustLogos} />
        <RoleModel />
        <Pricing plans={config.plans} />
        <Faq />
        <ControlAndOwnership />
        <ConversionBand />
      </main>
      <PublicFooter social={config.social} />
    </div>
  );
}

const emptySocial: MarketingSocial = {
  twitter: null,
  linkedin: null,
  github: null,
  instagram: null,
  youtube: null,
  email: null,
};

function PublicNav() {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const priorOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const getItems = () =>
      Array.from(menuRef.current?.querySelectorAll<HTMLElement>(focusableSelector) ?? []);
    const initial = getItems()[0];
    requestAnimationFrame(() => initial?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      const items = getItems();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = priorOverflow;
      window.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus();
    };
  }, [open]);

  const onNavigate = () => setOpen(false);
  return (
    <header className="que-public-nav-wrap">
      <nav className="que-public-nav" aria-label="Primary navigation">
        <Link to="/" aria-label="QUE home" className="que-public-brand">
          <QueLogo contextual className="h-8 w-8" />
        </Link>
        <div className="que-public-nav-links" aria-label="Page sections">
          <a href="#product">Product</a>
          <a href="#roles">Roles</a>
          <a href="#pricing">Pricing</a>
          <a href="#faq">FAQ</a>
        </div>
        <div className="que-public-nav-actions">
          <Link to="/auth" className="que-public-signin">
            Sign in
          </Link>
          <Link
            to="/auth"
            onClick={() => track("public_cta_clicked", { location: "nav", action: "start" })}
            className="que-public-button que-public-button--small"
          >
            Start with QUE <ArrowRight aria-hidden="true" />
          </Link>
          <button
            ref={triggerRef}
            type="button"
            className="que-public-menu-trigger"
            aria-label={open ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={open}
            aria-controls="que-public-mobile-menu"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
      </nav>
      {open && (
        <div
          className="que-public-mobile-layer"
          role="dialog"
          aria-modal="true"
          aria-label="Site navigation"
        >
          <button
            className="que-public-mobile-backdrop"
            type="button"
            onClick={onNavigate}
            aria-label="Close navigation menu"
          />
          <div ref={menuRef} id="que-public-mobile-menu" className="que-public-mobile-menu">
            {/* The mobile menu panel supplies its own accessible name; the
                mark inside stays hidden from the accessibility tree. */}
            <div className="que-public-mobile-menu__top" aria-label="QUE navigation">
              <QueLogo contextual className="h-8 w-8" />
              <button
                type="button"
                className="que-public-menu-trigger"
                aria-label="Close navigation menu"
                onClick={onNavigate}
              >
                <X aria-hidden="true" />
              </button>
            </div>
            <a href="#product" onClick={onNavigate}>
              Product <ArrowRight aria-hidden="true" />
            </a>
            <a href="#roles" onClick={onNavigate}>
              Roles <ArrowRight aria-hidden="true" />
            </a>
            <a href="#pricing" onClick={onNavigate}>
              Pricing <ArrowRight aria-hidden="true" />
            </a>
            <a href="#faq" onClick={onNavigate}>
              FAQ <ArrowRight aria-hidden="true" />
            </a>
            <Link to="/auth" onClick={onNavigate} className="que-public-button">
              Start with QUE <ArrowRight aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

function Hero() {
  return (
    <section className="que-public-hero" aria-labelledby="hero-title">
      <div className="que-public-hero__aurora" aria-hidden="true" />
      <div className="que-public-container que-public-hero__grid">
        <PublicReveal priority className="que-public-hero__copy">
          <p className="que-public-kicker">
            <span aria-hidden="true" /> THE OPERATING SYSTEM FOR TIME-BASED TEAMS
          </p>
          <h1 id="hero-title">
            Your day moves fast. <em>QUE keeps it legible.</em>
          </h1>
          <p className="que-public-hero__lede">
            An operating system for time-based teams: bookings, capacity, customers, and follow-up
            in one deliberate flow — so the next decision arrives before the shift starts.
          </p>
          <div className="que-public-hero__actions">
            <Link
              to="/auth"
              onClick={() => track("public_cta_clicked", { location: "hero", action: "start" })}
              className="que-public-button"
            >
              Start with QUE <ArrowRight aria-hidden="true" />
            </Link>
            <a
              href="#product"
              onClick={() => track("public_cta_clicked", { location: "hero", action: "explore" })}
              className="que-public-text-action"
            >
              See the operating pattern <ChevronDown aria-hidden="true" />
            </a>
          </div>
          <p className="que-public-hero__note">
            Start from a real workspace, not a template. Configure the booking flow your team
            actually runs.
          </p>
        </PublicReveal>
        <PublicReveal priority className="que-public-hero__signal">
          <OperationalSignal />
          {/* §3.3 hero evidence rule: the hero's product visual declares what
              it is — today an illustrative composition (illustrative signal
              fed from the seeded non-production tenant shape), never fake
              product footage. The evidence manifest entry gates it. */}
          <div className="que-public-hero__evidence">
            <EvidenceBadge
              entry={findEvidenceEntry("/", "visitor", "desktop-1440")}
              caption="Illustrative — operating pattern"
            />
          </div>
        </PublicReveal>
      </div>
    </section>
  );
}

function OperationalSignal() {
  return (
    <div
      className="que-public-signal"
      aria-label="Illustrative QUE operating pattern — seeded non-production tenant shape"
    >
      <div className="que-public-signal__glow" aria-hidden="true" />
      <div className="que-public-signal__top">
        <span className="que-public-signal__label">
          WORKLINE / ILLUSTRATIVE — SEEDED NON-PRODUCTION TENANT DATA
        </span>
        <span className="que-public-signal__live">
          <i aria-hidden="true" /> Live orientation
        </span>
      </div>
      <div className="que-public-signal__now">
        <p>NOW</p>
        <strong>Keep the next decision visible.</strong>
        <span>Every control is designed to reduce another scan, tab, or handoff.</span>
      </div>
      <div className="que-public-signal__timeline" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="que-public-signal__cards">
        <article>
          <small>NEXT</small>
          <strong>Today’s schedule</strong>
          <span>Bookings and availability in context</span>
        </article>
        <article className="is-attention">
          <small>AT RISK</small>
          <strong>Follow-up needs a decision</strong>
          <span>Human attention is a deliberate signal—not dashboard noise.</span>
        </article>
      </div>
      <div className="que-public-signal__footer">
        <span>Designed for decisions</span>
        <span>not decorative metrics</span>
      </div>
    </div>
  );
}

function OperationalProof() {
  const pillars = [
    {
      icon: Calendar,
      title: "Time stays visible",
      text: "Bookings, availability, and the day’s next commitment have a shared operational rhythm — bookings and services live in the same workspace the day is drawn from.",
    },
    {
      icon: MessageSquare,
      title: "Follow-up stays attached",
      text: "Customer conversation and status work remain close to the decision they support.",
    },
    {
      icon: Users,
      title: "Roles stay clear",
      text: "Owners, staff, and customers do not inherit a confusing shared interface or authority model.",
    },
  ];
  return (
    <section
      id="product"
      className="que-public-section que-public-proof"
      aria-labelledby="product-heading"
    >
      <div className="que-public-container">
        <PublicReveal className="que-public-section-heading">
          <p className="que-public-kicker">BUILT FOR THE WORK BETWEEN BOOKINGS</p>
          <h2 id="product-heading">Less interface theatre. More forward motion.</h2>
          <p>
            QUE is structured around the operational reality of a booking-led team: a schedule
            changes, a customer needs an answer, a staff member needs context, and the owner needs
            to know what is at risk.
          </p>
        </PublicReveal>
        <div className="que-public-proof-grid">
          <div id="workline-proof" className="que-public-proof__signal" aria-label="Workline proof">
            <PublicReveal>
              <OperationalSignal />
            </PublicReveal>
          </div>
          {pillars.map(({ icon: Icon, title, text }, index) => (
            <PublicReveal key={title} delay={index * 80}>
              <article className="que-public-proof-card">
                <span className="que-public-proof-card__icon">
                  <Icon aria-hidden="true" />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
                <span className="que-public-proof-card__index">0{index + 1}</span>
              </article>
            </PublicReveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function CapabilityGrid({ trustLogos }: { trustLogos: MarketingConfig["trustLogos"] }) {
  const capabilities = [
    {
      icon: Layers,
      title: "One operating flow",
      text: "Bookings, service setup, staff, availability, and customer inbox work are designed as connected surfaces.",
    },
    {
      icon: ShieldCheck,
      title: "Separate protected contexts",
      text: "The management workspace and customer appointment space remain distinct by design.",
    },
    {
      icon: Bell,
      title: "Signal before noise",
      text: "Status, attention, and completion use stable semantic signals instead of a dashboard full of competing colors.",
    },
    {
      icon: Zap,
      title: "Fast by default",
      text: "Scoped payloads, deferred work, recovery states, and intent loading keep the path to the next task lean.",
    },
  ];
  return (
    <section
      className="que-public-section que-public-capabilities"
      aria-labelledby="capability-heading"
    >
      <div className="que-public-container que-public-capabilities__layout">
        <PublicReveal>
          <div className="que-public-section-heading">
            <p className="que-public-kicker">PRODUCT PRINCIPLES, MADE CONCRETE</p>
            <h2 id="capability-heading">Serious operations should feel lighter, not flatter.</h2>
            <p>
              The point is not to add another control center. The point is to make productive work
              feel decisive, calm, and quick.
            </p>
          </div>
        </PublicReveal>
        <div className="que-public-capability-list">
          {capabilities.map(({ icon: Icon, title, text }, index) => (
            <PublicReveal key={title} delay={index * 55}>
              <article className="que-public-capability">
                <Icon aria-hidden="true" />
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
                <span aria-hidden="true">0{index + 1}</span>
              </article>
            </PublicReveal>
          ))}
        </div>
      </div>
      {trustLogos.length > 0 && (
        <div className="que-public-container que-public-trust">
          <p>Approved public partners and customers</p>
          <div>
            {trustLogos.map((logo) =>
              logo.url ? (
                <img key={logo.name} src={logo.url} alt={logo.name} loading="lazy" />
              ) : (
                <span key={logo.name}>{logo.name}</span>
              ),
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function RoleModel() {
  return (
    <section
      id="roles"
      className="que-public-section que-public-roles"
      aria-labelledby="roles-heading"
    >
      <div className="que-public-container que-public-roles__layout">
        <PublicReveal>
          <div className="que-public-section-heading">
            <p className="que-public-kicker">ONE IDENTITY. CLEAR CONTEXT.</p>
            <h2 id="roles-heading">Everybody sees the work that belongs to them.</h2>
            <p>
              QUE does not merge business control and customer activity into one confusing screen.
              It makes the current role visible and keeps sensitive responsibility bounded.
            </p>
          </div>
        </PublicReveal>
        <PublicReveal delay={100}>
          <div className="que-public-role-stack">
            <article className="que-public-role-card is-owner">
              <span>
                <ShieldCheck aria-hidden="true" /> MANAGEMENT
              </span>
              <h3>Owners direct the business.</h3>
              <p>
                Business decisions, team setup, capacity, bookings, and follow-up live in a
                protected management workspace.
              </p>
            </article>
            <article className="que-public-role-card is-staff">
              <span>
                <Users aria-hidden="true" /> OPERATIONS
              </span>
              <h3>Staff move the day forward.</h3>
              <p>
                Personal queue, assigned bookings, availability, and permitted customer work stay in
                a focused operational flow.
              </p>
            </article>
            <article className="que-public-role-card is-customer">
              <span>
                <Calendar aria-hidden="true" /> APPOINTMENTS
              </span>
              <h3>Customers manage their own time.</h3>
              <p>
                Appointments and account activity remain separate from business controls, even when
                the same person holds both contexts.
              </p>
            </article>
          </div>
        </PublicReveal>
      </div>
    </section>
  );
}

function Pricing({ plans }: { plans: MarketingPlan[] }) {
  return (
    <section
      id="pricing"
      className="que-public-section que-public-pricing"
      aria-labelledby="pricing-heading"
    >
      <div className="que-public-container">
        <PublicReveal className="que-public-pricing__head">
          <div className="que-public-section-heading">
            <p className="que-public-kicker">LIVE PLAN CONFIGURATION</p>
            <h2 id="pricing-heading">Choose the workspace that fits the work.</h2>
            <p>
              Pricing and inclusions below come from the active platform configuration. There are no
              invented comparison claims or placeholder enterprise promises.
            </p>
          </div>
          <Link to="/pricing" className="que-public-text-action">
            View pricing details <ArrowRight aria-hidden="true" />
          </Link>
        </PublicReveal>
        {plans.length > 0 ? (
          <div className={`que-public-pricing-grid ${plans.length === 1 ? "is-single" : ""}`}>
            {plans.map((plan, index) => (
              <PublicReveal key={plan.id} delay={index * 75}>
                <PlanCard plan={plan} />
              </PublicReveal>
            ))}
          </div>
        ) : (
          <PublicReveal>
            <div className="que-public-pricing-empty">
              <Clock aria-hidden="true" />
              <div>
                <h3>Plans will appear here when they are published.</h3>
                <p>
                  Use the account flow to begin setting up QUE, or contact the product team for
                  current options.
                </p>
              </div>
              <Link to="/auth" className="que-public-button que-public-button--secondary">
                Start with QUE <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          </PublicReveal>
        )}
      </div>
    </section>
  );
}

function PlanCard({ plan }: { plan: MarketingPlan }) {
  const price = formatPlanPrice(plan);
  const isFeatured = plan.highlight;
  return (
    <article className={`que-public-plan ${isFeatured ? "is-featured" : ""}`}>
      <div className="que-public-plan__top">
        <p>{plan.name}</p>
        {isFeatured && <span>Recommended</span>}
      </div>
      <div className="que-public-plan__price">
        <strong>{price.display}</strong>
        {price.per && <span>{price.per}</span>}
      </div>
      <p className="que-public-plan__description">
        {plan.description || "Configuration and capacity for your booking operation."}
      </p>
      <ul>
        {plan.features.map((feature) => (
          <li key={feature}>
            <Check aria-hidden="true" />
            {feature}
          </li>
        ))}
      </ul>
      <Link
        to="/auth"
        onClick={() =>
          track("public_cta_clicked", { location: "pricing", action: "start", plan: plan.code })
        }
        className={`que-public-button ${isFeatured ? "" : "que-public-button--secondary"}`}
      >
        Start with QUE <ArrowRight aria-hidden="true" />
      </Link>
    </article>
  );
}

function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="que-public-section que-public-faq" aria-labelledby="faq-heading">
      <div className="que-public-container que-public-faq__layout">
        <PublicReveal>
          <div className="que-public-section-heading">
            <p className="que-public-kicker">STRAIGHT ANSWERS</p>
            <h2 id="faq-heading">No operational mystery.</h2>
            <p>
              We keep product claims tied to the behavior that can actually be verified in the
              platform.
            </p>
          </div>
        </PublicReveal>
        <div className="que-public-faq-list">
          {FAQ_ITEMS.map((item, index) => {
            const isOpen = open === index;
            const panelId = `public-faq-panel-${index}`;
            const buttonId = `public-faq-button-${index}`;
            return (
              <PublicReveal key={item.question} delay={index * 45}>
                <article className="que-public-faq-item">
                  <h3>
                    <button
                      id={buttonId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpen(isOpen ? null : index)}
                    >
                      <span>{item.question}</span>
                      <ChevronDown aria-hidden="true" />
                    </button>
                  </h3>
                  <div id={panelId} role="region" aria-labelledby={buttonId} hidden={!isOpen}>
                    <p>{item.answer}</p>
                  </div>
                </article>
              </PublicReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/**
 * Control and ownership — Phase 3.3.
 *
 * §3.3 evidence rule: every claim in this section must be satisfiable by the
 * implementation's verified deployment/authorization documentation
 * (`PROVEN_CLAIMS` in the narrative contract) and survive the static fear-
 * marketing scan in the landing-architecture contract (`scanLandingSource`
 * / `FORBIDDEN_LANDING_PATTERNS`). Roles, data boundaries, and the Node
 * self-host preset are provable posture; fear-marketing language and
 * invented deployment promises fail the build.
 *
 * The section renders verified posture only: what the product actually does
 * with roles, boundaries, and deployment — and a plainly-acknowledged limit
 * (the audit refuses to pretend otherwise).
 */
const CONTROL_ITEMS = [
  {
    tag: "ROLES",
    title: "Roles are enforced, not decorated.",
    text: "Owner, staff, and customer contexts are bounded by authorization checks in the workspace data layer. A staff member cannot reach owner surfaces, and customer appointment data never merges into the management workspace.",
  },
  {
    tag: "BOUNDARIES",
    title: "Your customer data stays in your workspace.",
    text: "Bookings, customers, and service records live in your tenant's own Postgres workspace. The public storefront renders the published subset you choose — not your operational records.",
  },
  {
    tag: "SELF-HOSTING",
    title: "You can run QUE on your own infrastructure.",
    text: "The Node.js build preset deploys the platform onto infrastructure you control when configured. Funds move through your own Stripe account; QUE never touches the money.",
  },
  {
    tag: "PORTABILITY",
    title: "You can take the data with you.",
    text: "Exportable booking, customer, and service data is a first-class workspace capability. Adoption should not become a lock-in contract.",
  },
] as const;

function ControlAndOwnership() {
  return (
    <section
      id="control"
      className="que-public-section que-public-control"
      aria-labelledby="control-heading"
    >
      <div className="que-public-container">
        <PublicReveal className="que-public-section-heading">
          <p className="que-public-kicker">CONTROL IS A WORKSPACE PROPERTY</p>
          <h2 id="control-heading">You keep the keys to your business.</h2>
          <p>
            Privacy, hosting, and portability are answered with the platform's actual authorization
            and deployment design — not with security theatre. Every sentence below describes
            behavior the implementation verifies.
          </p>
        </PublicReveal>
        <PublicReveal delay={80}>
          <div className="que-public-control__list">
            {CONTROL_ITEMS.map((item, index) => (
              <article key={item.tag} className="que-public-control__item">
                <span className="que-public-control__tag">{item.tag}</span>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
                <span aria-hidden="true" className="que-public-control__index">
                  0{index + 1}
                </span>
              </article>
            ))}
          </div>
        </PublicReveal>
        <PublicReveal delay={140}>
          <div className="que-public-control__note" role="note">
            <p>
              <strong>Stated plainly:</strong> QUE does not promise to be unhackable or anonymous.
              What it guarantees is verifiable — role-bounded authorization, tenant-owned data,
              exportable records, and a self-hosting path. If you need those four in writing, the
              deployment documentation and authorization checks are public in the repository.
            </p>
          </div>
        </PublicReveal>
      </div>
    </section>
  );
}

function ConversionBand() {
  return (
    <section className="que-public-conversion" aria-labelledby="conversion-heading">
      <div className="que-public-container que-public-conversion__grid">
        <PublicReveal>
          <div>
            <p className="que-public-kicker">BUILD A CALMER OPERATING FLOW</p>
            <h2 id="conversion-heading">Put the next decision where your team can see it.</h2>
            <p>
              Start with an account, then configure the actual booking flow, team roles, and
              customer experience you need.
            </p>
          </div>
        </PublicReveal>
        <PublicReveal delay={100}>
          <LeadForm
            source="conversion_band"
            title="Stay close to QUE"
            description="Receive product updates from the team. You can unsubscribe at any time."
          />
        </PublicReveal>
      </div>
    </section>
  );
}

function LeadForm({
  source,
  title,
  description,
}: {
  source: string;
  title: string;
  description: string;
}) {
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const { state, submit } = useLeadCapture(source);
  const inputRef = useRef<HTMLInputElement>(null);
  const consentRef = useRef<HTMLInputElement>(null);
  const isBusy = state.kind === "sending";
  const message = validationError
    ? validationError
    : state.kind === "success"
      ? "You’re on the list. We’ll only use this address for product updates."
      : state.kind === "rate_limited"
        ? `Please wait about ${Math.ceil(state.retryAfterSeconds / 60)} minute${state.retryAfterSeconds > 90 ? "s" : ""} before trying again.`
        : state.kind === "error"
          ? "We couldn’t save that right now. Check your connection and try again."
          : description;
  const messageKind =
    validationError || state.kind === "error" || state.kind === "rate_limited"
      ? "error"
      : state.kind === "success"
        ? "success"
        : "idle";

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBusy) return;
    const input = inputRef.current;
    if (!input?.validity.valid) {
      setValidationError("Enter a valid work email to receive product updates.");
      input?.focus();
      return;
    }
    if (!consent) {
      setValidationError("Confirm your consent before we can save this email address.");
      consentRef.current?.focus();
      return;
    }
    setValidationError(null);
    const sent = await submit(email);
    if (sent) setEmail("");
    if (!sent) inputRef.current?.focus();
  };

  return (
    <form className="que-public-lead" onSubmit={onSubmit} noValidate>
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      <label htmlFor={`lead-email-${source}`}>Work email</label>
      <div className="que-public-lead__row">
        <input
          ref={inputRef}
          id={`lead-email-${source}`}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (validationError) setValidationError(null);
          }}
          required
          disabled={isBusy}
          aria-invalid={validationError?.includes("email") || undefined}
          aria-describedby={`lead-status-${source}`}
        />
        <button type="submit" disabled={isBusy}>
          {isBusy ? "Saving…" : "Get updates"}
          <ArrowRight aria-hidden="true" />
        </button>
      </div>
      <label className="que-public-lead__consent">
        <input
          ref={consentRef}
          type="checkbox"
          checked={consent}
          onChange={(event) => {
            setConsent(event.target.checked);
            if (validationError) setValidationError(null);
          }}
          disabled={isBusy}
          required
          aria-invalid={validationError?.includes("consent") || undefined}
          aria-describedby={`lead-status-${source}`}
        />
        <span>I agree to receive QUE product updates at this email address.</span>
      </label>
      <p
        id={`lead-status-${source}`}
        className={`que-public-lead__status is-${messageKind}`}
        aria-live="polite"
      >
        {message}
      </p>
    </form>
  );
}

function PublicFooter({ social }: { social: MarketingSocial }) {
  const socialLinks = [
    { label: "X / Twitter", href: social.twitter },
    { label: "LinkedIn", href: social.linkedin },
    { label: "GitHub", href: social.github },
  ].filter(
    (item): item is { label: string; href: string } =>
      typeof item.href === "string" && item.href.length > 0,
  );

  return (
    <footer className="que-public-footer" aria-labelledby="footer-heading">
      <div className="que-public-container">
        <div className="que-public-footer__top">
          <div>
            {/* The footer heading directly below the mark supplies the
                accessible name for this brand block. */}
            <QueLogo contextual className="h-9 w-9" />
            <h2 id="footer-heading">QUE keeps booking-led work moving.</h2>
            <p>Clearer decisions for teams that take time, customers, and trust seriously.</p>
          </div>
          <nav aria-label="Footer navigation">
            <a href="#product">Product</a>
            <a href="#roles">Roles</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
            <Link to="/auth">Sign in</Link>
            {social.email && <a href={`mailto:${social.email}`}>Contact</a>}
          </nav>
        </div>
        <div className="que-public-footer__bottom">
          <span>© {new Date().getFullYear()} QUE. All rights reserved.</span>
          <div>
            {socialLinks.map((item) => (
              <a key={item.label} href={item.href} target="_blank" rel="noreferrer noopener">
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
