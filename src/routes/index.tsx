import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { resolveTenantByRequestHost } from "@/lib/tenant.functions";
import { getTenantTheme } from "@/lib/tenant-theme.functions";
import { getTenantPage } from "@/lib/pages.public.functions";
import { TenantHomeInline, WildcardUnknown } from "@/components/tenant-host-render";
import { BrandStyle } from "@/components/brand-style";
import { QueLogo } from "@/components/que-logo";
import { listPublicTestimonials } from "@/lib/testimonials.functions";
import {
  getMarketingConfig,
  formatPlanPrice,
  type MarketingConfig,
  type MarketingPlan,
} from "@/lib/marketing-config.public.functions";
import { track, getAbVariant, getExperimentVariant } from "@/lib/analytics";
import { getActiveExperiment } from "@/lib/experiments-config.functions";
import * as React from "react";
import { useEffect, useRef, useState } from "react";

import {
  Calendar,
  ArrowRight,
  Check,
  Bell,
  BarChart3,
  Layers,
  CreditCard,
  ShieldCheck,
  Star,
  Plus,
  Minus,
  ChevronLeft,
  ChevronRight,
  Mail,
  Twitter,
  Linkedin,
  Github,
  Menu,
  X,
  Lock,
  Clock,
  Globe,
} from "@/components/icons";

const FAQ_ITEMS = [
  {
    q: "Will this actually save me time?",
    a: "Most owners get four to eight hours back every week — no more late-night rescheduling, chasing deposits, or copying details between apps. Que quietly handles the busywork so you can focus on your clients.",
  },
  {
    q: "What if my clients don't show up?",
    a: "Friendly reminders go out automatically before every appointment, so clients arrive on time and prepared. Owners typically see roughly half as many no-shows within the first month.",
  },
  {
    q: "Do I need to be technical to set this up?",
    a: "Not at all. If you can write a social post, you can launch your booking page. Pick your services, set your hours, and you're taking appointments the same day.",
  },
  {
    q: "Can I try it before I commit?",
    a: "Yes. Start free for 14 days, no card needed. Keep what works, walk away if it doesn't — your data stays yours either way.",
  },
  {
    q: "What if I'm already using another tool?",
    a: "We'll help you move your services, clients and history across. Most teams switch over a weekend and never look back.",
  },
  {
    q: "Is my business and client information safe?",
    a: "Yes. Your data is encrypted, backed up daily, and never sold or shared. Only the people you invite can see it.",
  },
];

export const Route = createFileRoute("/")({
  // Host-based rendering: when the request host matches a tenant (custom
  // domain or *.<WILDCARD_BASE_DOMAIN>) we render the tenant inline at
  // the clean root URL — no redirect to /u/$slug. Wildcard hits with an
  // unknown slug surface a friendly 404 instead of falling through to
  // the marketing landing page.
  loader: async ({ context }) => {
    if (typeof window !== "undefined") {
      // Client-side re-runs (router invalidations) — load only the cheap marketing data.
      const marketing = await getMarketingConfig();
      return { host: null as null, marketing };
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
    const marketing = await getMarketingConfig();
    return { host: null as null, marketing };
  },
  head: ({ loaderData }) => {
    const social = loaderData?.marketing?.social;
    const sameAs = [
      social?.twitter,
      social?.linkedin,
      social?.github,
      social?.instagram,
      social?.youtube,
    ].filter((u): u is string => typeof u === "string" && u.length > 0);
    return {
      meta: [
        { title: "Que — Get your evenings back. Let Que run the bookings." },
        {
          name: "description",
          content:
            "Que takes the admin off your plate so you can spend more time with clients (and family). Beautiful booking pages, gentle reminders, and payments that just work.",
        },
        {
          name: "keywords",
          content:
            "appointment booking, client scheduling, calm business, fewer no-shows, small business, salon, clinic, studio, coach",
        },
        { name: "theme-color", content: "#0f172a" },
        { property: "og:title", content: "Que — Get your evenings back" },
        {
          property: "og:description",
          content:
            "Stop juggling DMs, spreadsheets and reminders. Que quietly runs the schedule so you can focus on the work you love.",
        },
        { property: "og:type", content: "website" },
        { property: "og:url", content: "/" },
        { property: "og:image", content: "/og-preview.jpg" },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "640" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: "Que — Get your evenings back" },
        { name: "twitter:description", content: "The calm way to run a booked-out business." },
        { name: "twitter:image", content: "/og-preview.jpg" },
      ],
      links: [{ rel: "canonical", href: "/" }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: "Que",
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web",
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            aggregateRating: { "@type": "AggregateRating", ratingValue: "4.9", reviewCount: "212" },
          }),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: FAQ_ITEMS.map((it) => ({
              "@type": "Question",
              name: it.q,
              acceptedAnswer: { "@type": "Answer", text: it.a },
            })),
          }),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "Que",
            url: "/",
            ...(sameAs.length ? { sameAs } : {}),
          }),
        },
      ],
    };
  },
  component: Landing,
});

/* ----------------------------- shared ----------------------------- */
const serif: React.CSSProperties = { fontFamily: "'Instrument Serif', 'Times New Roman', serif" };

function useReveal<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    el.style.opacity = "0";
    el.style.transform = "translateY(12px)";
    el.style.transition =
      "opacity 700ms cubic-bezier(0.22,1,0.36,1), transform 700ms cubic-bezier(0.22,1,0.36,1)";
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            el.style.opacity = "1";
            el.style.transform = "translateY(0)";
            io.unobserve(el);
          }
        }
      },
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

function Reveal({
  as: Tag = "div",
  className,
  children,
  delay = 0,
}: {
  as?: React.ElementType;
  className?: string;
  children: React.ReactNode;
  delay?: number;
}) {
  const ref = useReveal<HTMLDivElement>();
  const style = delay ? { transitionDelay: `${delay}ms` } : undefined;
  return (
    <Tag ref={ref} className={className} style={style}>
      {children}
    </Tag>
  );
}

/* ------------------------------------------------------------------ */
function useScrollDepthTracker() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const milestones = [25, 50, 75, 100];
    const fired = new Set<number>();
    const onScroll = () => {
      const h = document.documentElement;
      const scrolled = h.scrollTop + window.innerHeight;
      const total = h.scrollHeight;
      if (total <= 0) return;
      const pct = Math.min(100, Math.round((scrolled / total) * 100));
      for (const m of milestones) {
        if (pct >= m && !fired.has(m)) {
          fired.add(m);
          track("scroll_depth", { page: "home", depth: m });
        }
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
}

function Landing() {
  const { host, marketing } = Route.useLoaderData();
  // Hooks must run unconditionally — call before any early return.
  useScrollDepthTracker();
  if (host && "unknown" in host && host.unknown) {
    return <WildcardUnknown attempted={host.attempted} />;
  }
  if (host && "slug" in host) {
    const theme = host.theme;
    return (
      <>
        {theme && (
          <BrandStyle
            accent={theme.accent_color}
            secondary={theme.secondary_color}
            fontHeading={theme.font_heading}
            fontBody={theme.font_body}
            customCss={theme.custom_css}
          />
        )}
        <TenantHomeInline slug={host.slug} />
      </>
    );
  }
  const social = marketing?.social ?? null;
  const plans = marketing?.plans ?? [];
  const trustLogos = marketing?.trustLogos ?? [];
  return (
    <div className="min-h-dvh bg-white font-['Inter',system-ui,sans-serif] text-slate-900 antialiased">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-sm focus:bg-slate-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>
      <Nav />
      <main id="main">
        <Hero />
        {trustLogos.length > 0 && <TrustCues logos={trustLogos} />}
        <CostOfWaiting />
        <UrgencyBand
          eyebrow="Right now"
          headline="Every Monday you wait, six more hours vanish."
          sub="Set Que up in under 7 minutes. First booking by tonight — or your money back."
          ctaLabel="Start free in 7 minutes"
          ctaId="urgency_after_cost"
        />
        <Features />
        <HowItWorks />
        <UrgencyBand
          eyebrow="No risk"
          headline="14 days free. No card. Cancel in one click."
          sub="Keep what works. Walk away if it doesn't — your data stays yours either way."
          ctaLabel="Claim your 14 days"
          ctaId="urgency_after_workflow"
        />
        <Testimonials />
        <Guarantee />
        <TrustSecurity />
        <Pricing plans={plans} />
        <Objections />
        <Faq />
        <CtaBand />
      </main>
      <Footer social={social} />
    </div>
  );
}

/* --------------------------- URGENCY BAND ------------------------- */
function UrgencyBand({
  eyebrow,
  headline,
  sub,
  ctaLabel,
  ctaId,
}: {
  eyebrow: string;
  headline: string;
  sub: string;
  ctaLabel: string;
  ctaId: string;
}) {
  return (
    <section aria-label={headline} className="border-y border-slate-100 bg-white py-12 lg:py-16">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 md:flex-row md:items-center md:justify-between">
        <div className="max-w-2xl">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.22em] text-signature-coral">
            {eyebrow}
          </p>
          <h3 style={serif} className="text-2xl text-slate-900 md:text-3xl">
            {headline}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 md:text-base">{sub}</p>
        </div>
        <Link
          to="/auth"
          onClick={() => track("cta_click", { id: ctaId, location: "urgency_band" })}
          className="inline-flex shrink-0 items-center gap-2 rounded-sm bg-slate-900 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
        >
          {ctaLabel} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}

/* --------------------------- OBJECTIONS --------------------------- */
function Objections() {
  const items = [
    {
      worry: "“It's too expensive for where I'm at.”",
      answer:
        "Que costs less than one missed appointment a month. Start free for 14 days — if it doesn't pay for itself in week one, walk away.",
    },
    {
      worry: "“Setting it up sounds like a project.”",
      answer:
        "Most owners are taking real bookings within 7 minutes. Add your services, set your hours, share the link. That's the whole setup.",
    },
    {
      worry: "“My clients still no-show.”",
      answer:
        "Friendly reminders go out automatically — text and email — at the times that actually work. Owners typically cut no-shows in half within the first month.",
    },
    {
      worry: "“I'm already using something else.”",
      answer:
        "We'll move your services, hours and client history over for you. Most teams switch in a weekend — and never look back.",
    },
  ];
  return (
    <section
      id="objections"
      aria-labelledby="objections-heading"
      className="border-t border-slate-100 bg-slate-50 py-20 lg:py-28"
    >
      <div className="mx-auto max-w-5xl px-6">
        <Reveal className="mb-12 max-w-2xl">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-slate-500">
            Still on the fence?
          </p>
          <h2 id="objections-heading" style={serif} className="text-4xl text-slate-900 md:text-5xl">
            The worries we hear most — answered plainly.
          </h2>
        </Reveal>
        <div className="grid gap-px overflow-hidden rounded-sm border border-slate-200 bg-slate-200 md:grid-cols-2">
          {items.map((it) => (
            <div key={it.worry} className="bg-white p-8 lg:p-10">
              <p style={serif} className="text-xl text-slate-900 md:text-2xl">
                {it.worry}
              </p>
              <p className="mt-4 text-sm leading-relaxed text-slate-600 md:text-base">
                {it.answer}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ NAV ------------------------------- */
function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <nav
      aria-label="Primary"
      className={`sticky top-0 z-50 border-b transition-colors ${
        scrolled ? "border-slate-200 bg-white/85 backdrop-blur-md" : "border-transparent bg-white"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          to="/"
          className="flex shrink-0 items-center rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
          aria-label="Que home"
        >
          <QueLogo className="h-9 w-9 text-slate-900" />
        </Link>
        <div className="hidden items-center gap-8 md:flex">
          <a
            href="#features"
            className="text-sm font-medium text-slate-600 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
          >
            Product
          </a>
          <a
            href="#workflow"
            className="text-sm font-medium text-slate-600 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
          >
            How it works
          </a>
          <a
            href="#pricing"
            className="text-sm font-medium text-slate-600 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
          >
            Pricing
          </a>
          <a
            href="#faq"
            className="text-sm font-medium text-slate-600 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
          >
            FAQ
          </a>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            to="/auth"
            className="hidden text-sm font-medium text-slate-900 hover:text-slate-600 sm:block"
          >
            Sign in
          </Link>
          <Link
            to="/auth"
            onClick={() => track("cta_click", { id: "nav_request_access", location: "nav" })}
            className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Get Started
          </Link>
          <button
            type="button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((v) => !v)}
            className="grid h-11 w-11 place-items-center rounded-md border border-slate-200 text-slate-900 md:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <div
          id="mobile-menu"
          className="border-t border-slate-200 bg-white px-4 py-4 sm:px-6 md:hidden"
        >
          <Link
            to="/"
            onClick={() => setOpen(false)}
            className="mb-3 flex items-center"
            aria-label="Que home"
          >
            <QueLogo className="h-9 w-9 text-slate-900" />
          </Link>
          <div className="flex flex-col text-base font-medium text-slate-700">
            <a href="#features" onClick={() => setOpen(false)} className="min-h-11 py-3">
              Product
            </a>
            <a href="#workflow" onClick={() => setOpen(false)} className="min-h-11 py-3">
              How it works
            </a>
            <a href="#pricing" onClick={() => setOpen(false)} className="min-h-11 py-3">
              Pricing
            </a>
            <a href="#faq" onClick={() => setOpen(false)} className="min-h-11 py-3">
              FAQ
            </a>
            <Link
              to="/auth"
              onClick={() => setOpen(false)}
              className="min-h-11 py-3 text-slate-900"
            >
              Sign in
            </Link>
          </div>
        </div>
      )}
    </nav>
  );
}

/* --------------------------- TRUST / SECURITY --------------------- */
function TrustSecurity() {
  const stats = [
    { v: "Always on", l: "Your booking page never sleeps — clients can reserve at 2am" },
    { v: "Instant", l: "Confirmations land in inboxes the moment a booking is made" },
    { v: "Private", l: "Your client list is yours alone — never sold, never shared" },
    { v: "Backed up", l: "Every booking saved safely, every single day" },
  ];
  const pillars = [
    {
      icon: Lock,
      t: "Your data, locked tight",
      d: "Client details stay private — protected the same way banks protect yours.",
    },
    {
      icon: ShieldCheck,
      t: "Only the right people in",
      d: "Decide exactly what your team can see and do. No accidents, no overreach.",
    },
    {
      icon: Clock,
      t: "Never lose a booking",
      d: "We keep daily copies of everything. If something goes wrong, we fix it — you won't even notice.",
    },
    {
      icon: Globe,
      t: "Fast for every client",
      d: "Whether they book from across town or across the world, the page loads instantly.",
    },
  ];
  return (
    <section
      id="security"
      aria-labelledby="security-heading"
      className="border-t border-slate-100 py-20 lg:py-28"
    >
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mb-12 max-w-2xl">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-slate-500">
            Peace of mind
          </p>
          <h2 id="security-heading" style={serif} className="text-4xl text-slate-900 md:text-5xl">
            Sleep well. Your business is in safe hands.
          </h2>
          <p className="mt-5 text-base leading-relaxed text-slate-600 md:text-lg">
            Your clients trust you. We make sure nothing breaks that trust — no lost bookings, no
            leaked details, no surprises on a Sunday night.
          </p>
        </Reveal>
        <dl className="mb-16 grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-slate-200 bg-slate-200 md:grid-cols-4">
          {stats.map((s) => (
            <div key={s.l} className="bg-white p-6 lg:p-8">
              <dt style={serif} className="text-3xl text-slate-900 md:text-4xl">
                {s.v}
              </dt>
              <dd className="mt-2 text-xs leading-relaxed text-slate-500 md:text-sm">{s.l}</dd>
            </div>
          ))}
        </dl>
        <div className="grid gap-px overflow-hidden rounded-sm border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
          {pillars.map(({ icon: Icon, t, d }) => (
            <div key={t} className="bg-white p-6 lg:p-8">
              <Icon className="h-5 w-5 text-slate-900" />
              <h3 className="mt-5 text-base font-semibold text-slate-900">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">{d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ HERO ------------------------------ */
function Hero() {
  const [variant, setVariant] = useState<string | null>(null);
  const [override, setOverride] = useState<Record<string, string> | null>(null);
  const fetchExp = useServerFn(getActiveExperiment);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const exp = await fetchExp({ data: { key: "home_hero" } });
        if (!alive) return;
        if (exp?.variants?.length) {
          const v = getExperimentVariant(
            exp.key,
            exp.variants.map((x) => ({ key: x.key, weight: x.weight })),
          );
          const chosen = exp.variants.find((x) => x.key === v);
          setVariant(v);
          setOverride(chosen?.copy ?? null);
          track("ab_exposure", { experiment: exp.key, variant: v, page: "home" });
          return;
        }
      } catch {
        /* fall through */
      }
      const v = getAbVariant();
      setVariant(v);
      track("ab_exposure", { experiment: "hero_v1", variant: v, page: "home" });
    })();
    return () => {
      alive = false;
    };
  }, [fetchExp]);

  const defaults =
    variant === "B"
      ? {
          badge: "Trusted by 2,400+ owners — 38,000 clients booked last month",
          headlineLead: "Stop chasing bookings.",
          headlineEm: "Start filling your calendar",
          headlineTail: " — on autopilot.",
          sub: "You're losing $1,800 a month to no-shows and DMs you forgot to answer. Que plugs that leak in under 7 minutes.",
          cta: "Start free — keep every client",
          secondary: "Watch the 90-second tour",
        }
      : {
          badge: "2,400+ owners booked 38,000 clients last month",
          headlineLead: "Get your evenings back. Let Que run the ",
          headlineEm: "bookings",
          headlineTail: ".",
          sub: 'Every week you wait, another six hours disappear into DMs, no-shows and "did you get my deposit?" texts. Que ends that — quietly, in the background — starting today.',
          cta: "Claim your free 14 days",
          secondary: "See it in 90 seconds",
        };
  const pick = (k: keyof typeof defaults) => (override?.[k as string] ?? defaults[k]) as string;
  const copy = {
    badge: pick("badge"),
    headlineLead: pick("headlineLead"),
    headlineEm: pick("headlineEm"),
    headlineTail: pick("headlineTail"),
    sub: pick("sub"),
    cta: pick("cta"),
    secondary: pick("secondary"),
  };

  return (
    <section className="relative border-b border-slate-100" data-ab-variant={variant ?? "pending"}>
      <div className="mx-auto max-w-7xl px-6 py-20 lg:py-32">
        <Reveal className="max-w-4xl">
          <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-600">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {copy.badge}
          </p>
          <h1
            style={serif}
            className="text-[2.75rem] leading-[1.05] text-slate-900 sm:text-6xl md:text-7xl lg:text-8xl"
          >
            {copy.headlineLead}
            <span className="italic text-slate-700">{copy.headlineEm}</span>
            {copy.headlineTail}
          </h1>
          <p className="mt-8 max-w-2xl text-lg leading-relaxed text-slate-600 md:text-xl">
            {copy.sub}
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link
              to="/auth"
              onClick={() => track("cta_click", { id: "hero_primary", location: "hero", variant })}
              className="inline-flex items-center gap-2 rounded-sm bg-slate-900 px-7 py-4 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
            >
              {copy.cta} <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#workflow"
              onClick={() =>
                track("cta_click", { id: "hero_secondary", location: "hero", variant })
              }
              className="inline-flex items-center gap-2 rounded-sm border border-slate-300 bg-white px-7 py-4 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50"
            >
              {copy.secondary}
            </a>
          </div>
          <p className="mt-5 text-xs text-slate-500">
            No credit card. Live in under 7 minutes. Cancel with one click — keep your data.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

/* ----------------------- COST OF WAITING -------------------------- */
function CostOfWaiting() {
  const items = [
    { v: "1 in 4", l: "Clients who silently leave after one bad booking experience" },
    { v: "$1,800", l: "Average monthly revenue lost to no-shows for a solo operator" },
    { v: "6 hrs", l: "Per week most owners waste on admin that should be automatic" },
    { v: "7 min", l: "All it takes to switch — keep your clients, lose the chaos" },
  ];
  return (
    <section
      aria-label="The real cost of doing nothing"
      className="border-y border-slate-100 bg-slate-50 py-16 lg:py-20"
    >
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mb-10 max-w-2xl">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-slate-500">
            The quiet cost
          </p>
          <h2 style={serif} className="text-3xl text-slate-900 md:text-4xl">
            Doing nothing isn't free.
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Every week without a proper system, money walks out the door — and you don't even see it
            leave.
          </p>
        </Reveal>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-slate-200 bg-slate-200 md:grid-cols-4">
          {items.map((s) => (
            <div key={s.l} className="bg-white p-6 lg:p-8">
              <dt style={serif} className="text-3xl text-slate-900 md:text-4xl">
                {s.v}
              </dt>
              <dd className="mt-2 text-xs leading-relaxed text-slate-500 md:text-sm">{s.l}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* --------------------------- GUARANTEE ---------------------------- */
function Guarantee() {
  return (
    <section className="border-t border-slate-100 py-20 lg:py-24">
      <div className="mx-auto max-w-4xl px-6 text-center">
        <Reveal>
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-slate-500">
            Our promise
          </p>
          <h2 style={serif} className="text-3xl text-slate-900 md:text-5xl">
            Booked-out in 30 days — or you don't pay.
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 md:text-lg">
            Set Que up this week. If you haven't taken more bookings — and saved more hours — in
            your first 30 days, email us. We'll refund every cent, no awkward forms, no hard
            feelings.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            <span className="inline-flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-emerald-600" /> No card to start
            </span>
            <span className="inline-flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-emerald-600" /> Cancel in one click
            </span>
            <span className="inline-flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-emerald-600" /> Your data is yours
            </span>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* --------------------------- TRUST CUES --------------------------- */
function TrustCues({ logos }: { logos: { name: string; url?: string | null }[] }) {
  return (
    <section className="border-b border-slate-100">
      <div className="mx-auto max-w-7xl px-6 py-12">
        <p className="mb-8 text-center text-xs font-bold uppercase tracking-[0.22em] text-slate-400">
          Powering industry leaders
        </p>
        <div className="grid grid-cols-2 items-center gap-x-8 gap-y-6 opacity-70 sm:grid-cols-3 md:grid-cols-6">
          {logos.map((l) =>
            l.url ? (
              <img
                key={l.name}
                src={l.url}
                alt={l.name}
                loading="lazy"
                className="mx-auto h-8 w-auto object-contain grayscale"
              />
            ) : (
              <span
                key={l.name}
                className="text-center text-sm font-bold tracking-[0.18em] text-slate-400"
              >
                {l.name}
              </span>
            ),
          )}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ FEATURES -------------------------- */
function Features() {
  const items = [
    {
      icon: Calendar,
      t: "A calendar that fills itself",
      d: "Clients book the slots you want them to, on the days you want to work. You wake up to a planned week.",
    },
    {
      icon: Layers,
      t: "A beautiful page in minutes",
      d: "Share one link — your services, your story, your bookings. No web designer, no theme to fight.",
    },
    {
      icon: ShieldCheck,
      t: "Boundaries that hold",
      d: "Set your hours, breaks, buffers and limits once. No more 9pm requests slipping through.",
    },
    {
      icon: CreditCard,
      t: "Money in the bank, not chasing it",
      d: "Take deposits or full payment upfront. Refunds and receipts handled — your bookkeeper will thank you.",
    },
    {
      icon: Bell,
      t: "Gentle reminders, fewer no-shows",
      d: "Clients hear from you before they forget. Empty chairs become rare visitors.",
    },
    {
      icon: BarChart3,
      t: "See what's actually working",
      d: "One simple dashboard tells you where clients come from and what keeps them coming back.",
    },
  ];
  return (
    <section id="features" className="py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mb-12 max-w-2xl">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-slate-500">
            What you'll feel
          </p>
          <h2 style={serif} className="text-4xl text-slate-900 md:text-5xl">
            Less juggling. More of the work you love.
          </h2>
        </Reveal>
        <div className="grid gap-px overflow-hidden rounded-sm border border-slate-200 bg-slate-200 md:grid-cols-3">
          {items.map(({ icon: Icon, t, d }) => (
            <div key={t} className="bg-white p-8 lg:p-10">
              <div className="mb-6 text-slate-900">
                <Icon className="h-6 w-6" />
              </div>
              <h3 className="mb-3 text-lg font-semibold text-slate-900">{t}</h3>
              <p className="text-sm leading-relaxed text-slate-500">{d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* --------------------------- HOW IT WORKS ------------------------- */
function HowItWorks() {
  const steps = [
    {
      n: "01",
      t: "Tell us about your work",
      d: "Add what you offer, when you're free, and how you like to be paid. Coffee-break easy.",
    },
    {
      n: "02",
      t: "Share your link",
      d: "Pop it in your bio, your emails, your texts. Clients book themselves — no back-and-forth.",
    },
    {
      n: "03",
      t: "Show up and do the work",
      d: "Que sends reminders, takes payments and keeps your day organised. You just do what you do best.",
    },
  ];
  return (
    <section id="workflow" className="border-t border-slate-100 bg-slate-50 py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mb-12 max-w-2xl">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-slate-500">
            How it works
          </p>
          <h2 style={serif} className="text-4xl text-slate-900 md:text-5xl">
            Booked-out by this weekend.
          </h2>
        </Reveal>
        <div className="grid gap-px overflow-hidden rounded-sm border border-slate-200 bg-slate-200 md:grid-cols-3">
          {steps.map((s, i) => (
            <Reveal key={s.n} delay={i * 80} className="bg-white p-8 lg:p-10">
              <div style={serif} className="text-5xl text-slate-300">
                {s.n}
              </div>
              <h3 className="mt-6 text-lg font-semibold text-slate-900">{s.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">{s.d}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* --------------------------- TESTIMONIALS ------------------------- */
function Testimonials() {
  const fallback = [
    {
      id: "f1",
      quote:
        "Transitioning to Que was the single best operational decision we've made. The reliability is unmatched, and the design signals exactly the level of professionalism our clients expect.",
      author_name: "Dr. Sarah Chen",
      author_role: "Director, Aura Wellness Clinic",
      author_avatar_url: null,
      rating: 5,
    },
    {
      id: "f2",
      quote:
        "We stopped chasing no-shows. The calendar fills itself and our clients feel cared for from the first booking.",
      author_name: "Maya Rivera",
      author_role: "Owner, Halo Studio",
      author_avatar_url: null,
      rating: 5,
    },
    {
      id: "f3",
      quote:
        "Our online presence finally matches the quality of our service. Clients notice the difference within the first visit.",
      author_name: "Léa Dubois",
      author_role: "Director, Resonate",
      author_avatar_url: null,
      rating: 5,
    },
  ];
  const listFn = useServerFn(listPublicTestimonials);
  const { data } = useQuery({ queryKey: ["public-testimonials"], queryFn: () => listFn() });
  const items = (data && data.length ? data : fallback) as typeof fallback;
  const [index, setIndex] = useState(0);
  const count = items.length;

  useEffect(() => {
    if (count <= 1) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % count), 7000);
    return () => clearInterval(id);
  }, [count]);

  const go = (delta: number) => setIndex((i) => (i + delta + count) % count);
  const current = items[index];

  return (
    <section className="bg-slate-50 py-20 lg:py-28">
      <div className="mx-auto max-w-4xl px-6 text-center">
        <Reveal>
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-slate-500">
            Client stories
          </p>
          <h2 style={serif} className="mb-12 text-4xl text-slate-900 md:text-5xl">
            Trusted by serious operators.
          </h2>
          <blockquote
            key={current.id}
            style={serif}
            className="mx-auto max-w-3xl text-2xl leading-snug text-slate-900 md:text-[2rem] md:leading-[1.25]"
          >
            "{current.quote}"
          </blockquote>
          <div className="mt-8 flex items-center justify-center gap-3">
            {current.author_avatar_url ? (
              <img
                src={current.author_avatar_url}
                alt={current.author_name}
                className="h-11 w-11 rounded-full object-cover"
              />
            ) : (
              <div className="h-11 w-11 rounded-full bg-slate-300" />
            )}
            <div className="text-left">
              <p className="text-sm font-semibold text-slate-900">{current.author_name}</p>
              {current.author_role && (
                <p className="text-xs text-slate-500">{current.author_role}</p>
              )}
            </div>
          </div>
          <div className="mt-10 flex items-center justify-center gap-4">
            <button
              aria-label="Previous"
              onClick={() => go(-1)}
              className="grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-1.5">
              {items.map((_, i) => (
                <button
                  key={i}
                  aria-label={`Go to testimonial ${i + 1}`}
                  onClick={() => setIndex(i)}
                  className={`h-1.5 rounded-full transition-all ${i === index ? "w-8 bg-slate-900" : "w-1.5 bg-slate-300"}`}
                />
              ))}
            </div>
            <button
              aria-label="Next"
              onClick={() => go(1)}
              className="grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-10 flex items-center justify-center gap-1 text-slate-900">
            {[0, 1, 2, 3, 4].map((i) => (
              <Star key={i} className="h-4 w-4 fill-current" />
            ))}
            <span className="ml-2 text-sm font-medium text-slate-700">
              4.9 / 5 across 212 reviews
            </span>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------ PRICING --------------------------- */
function Pricing({ plans }: { plans: MarketingPlan[] }) {
  // Fall back to a single "Contact sales" tier if no plans configured yet.
  const tiers: { plan: MarketingPlan | null; highlight: boolean }[] =
    plans.length > 0
      ? plans.map((p, i) => ({
          plan: p,
          highlight: p.highlight || (plans.length > 1 && i === plans.length - 1),
        }))
      : [{ plan: null, highlight: true }];
  const sectionRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            track("pricing_engage", { id: "pricing_view", tiers: tiers.length });
            io.disconnect();
            break;
          }
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [tiers.length]);
  return (
    <section ref={sectionRef} id="pricing" className="border-t border-slate-100 py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal className="mb-14 text-center">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-slate-500">
            Pricing
          </p>
          <h2 style={serif} className="text-4xl text-slate-900 md:text-5xl">
            Pays for itself the first week.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm text-slate-500">
            One missed appointment usually costs more than a month of Que.{" "}
            <Link to="/pricing" className="underline hover:text-slate-900">
              Compare plans →
            </Link>
          </p>
        </Reveal>
        <div
          className={`mx-auto grid max-w-6xl gap-6 ${
            tiers.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2"
          }`}
        >
          {tiers.map((t, idx) => {
            const isContact =
              !t.plan ||
              (t.plan.price_cents === 0 && t.plan.code.toLowerCase().includes("enterprise"));
            const name = t.plan?.name ?? "Enterprise";
            const desc = t.plan?.description ?? "Multi-location operations requiring custom SLAs.";
            const features = t.plan?.features ?? [
              "Unlimited staff & locations",
              "Dedicated account manager",
              "SSO, audit logs, HIPAA terms",
              "99.9% uptime SLA",
            ];
            const priceLabel = t.plan
              ? formatPlanPrice(t.plan)
              : { display: "Contact sales", per: null };
            const ctaTo = isContact ? "/contact" : "/auth";
            const ctaLabel = isContact ? "Speak to sales" : "Get started";
            return (
              <div
                key={t.plan?.id ?? `tier-${idx}`}
                className={`flex flex-col p-10 lg:p-12 transition-colors ${
                  t.highlight
                    ? "border border-slate-900 bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-900 hover:border-slate-900"
                }`}
              >
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.22em] text-slate-400">
                  {name}
                </p>
                <p style={serif} className="mb-2 text-5xl">
                  {priceLabel.display}
                  {priceLabel.per && (
                    <span
                      className={`ml-1 text-lg ${t.highlight ? "text-slate-400" : "text-slate-500"}`}
                    >
                      {priceLabel.per}
                    </span>
                  )}
                </p>
                <p className={`mb-10 text-sm ${t.highlight ? "text-slate-300" : "text-slate-500"}`}>
                  {desc}
                </p>
                <ul className="mb-10 space-y-4 text-sm">
                  {features.map((f) => (
                    <li key={f} className="flex items-start gap-3">
                      <Check
                        className={`mt-0.5 h-4 w-4 shrink-0 ${t.highlight ? "text-white" : "text-slate-900"}`}
                      />
                      <span className={t.highlight ? "text-slate-100" : "text-slate-700"}>{f}</span>
                    </li>
                  ))}
                </ul>
                <Link
                  to={ctaTo}
                  onClick={() =>
                    track("pricing_engage", {
                      id: "pricing_cta",
                      plan: t.plan?.code ?? "contact",
                      tier_index: idx,
                      highlight: t.highlight,
                    })
                  }
                  className={`mt-auto inline-flex items-center justify-center gap-2 rounded-sm px-6 py-3.5 text-sm font-semibold transition-colors ${
                    t.highlight
                      ? "bg-white text-slate-900 hover:bg-slate-100"
                      : "border border-slate-900 text-slate-900 hover:bg-slate-900 hover:text-white"
                  }`}
                >
                  {ctaLabel} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------- FAQ ------------------------------ */
function Faq() {
  const items = FAQ_ITEMS;
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="border-t border-slate-100 py-20 lg:py-28"
    >
      <div className="mx-auto max-w-3xl px-6">
        <Reveal className="mb-12 text-center">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-slate-500">
            Honest answers
          </p>
          <h2 id="faq-heading" style={serif} className="text-4xl text-slate-900 md:text-5xl">
            The things owners actually ask us.
          </h2>
        </Reveal>
        <div className="border-t border-slate-200">
          {items.map((it, i) => {
            const isOpen = open === i;
            const panelId = `faq-panel-${i}`;
            const buttonId = `faq-button-${i}`;
            return (
              <div key={it.q} className="border-b border-slate-200">
                <h3>
                  <button
                    id={buttonId}
                    onClick={() => setOpen(isOpen ? null : i)}
                    className="flex min-h-11 w-full items-center justify-between gap-4 py-5 text-left transition-colors hover:text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                  >
                    <span className="text-base font-semibold text-slate-900">{it.q}</span>
                    {isOpen ? (
                      <Minus className="h-4 w-4 shrink-0 text-slate-900" />
                    ) : (
                      <Plus className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  hidden={!isOpen}
                  className="grid transition-all duration-300"
                  style={{ gridTemplateRows: isOpen ? "1fr" : "0fr" }}
                >
                  <div className="overflow-hidden">
                    <p className="pb-5 text-sm leading-relaxed text-slate-600">{it.a}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ CTA BAND -------------------------- */
function CtaBand() {
  return (
    <section className="bg-slate-900 py-20 text-white lg:py-28">
      <div className="mx-auto max-w-4xl px-6 text-center">
        <h2 style={serif} className="text-4xl md:text-5xl">
          A quieter, more booked-out business — starting today.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-base text-slate-300 md:text-lg">
          Set things up before your next coffee. Take your first booking by the end of the day.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/auth"
            onClick={() => track("cta_click", { id: "cta_band_primary", location: "cta_band" })}
            className="inline-flex items-center gap-2 rounded-sm bg-white px-7 py-4 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100"
          >
            Start free — no card needed <ArrowRight className="h-4 w-4" />
          </Link>
          <a
            href="#pricing"
            className="inline-flex items-center gap-2 rounded-sm border border-white/30 px-7 py-4 text-sm font-semibold text-white transition-colors hover:bg-white/10"
          >
            See pricing
          </a>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ FOOTER ---------------------------- */
function Footer({
  social,
}: {
  social: {
    twitter: string | null;
    linkedin: string | null;
    github: string | null;
    instagram: string | null;
    youtube: string | null;
    email: string | null;
  } | null;
}) {
  const cols: { t: string; l: { label: string; to: string; external?: boolean }[] }[] = [
    {
      t: "Platform",
      l: [
        { label: "Booking engine", to: "/platform/booking-engine" },
        { label: "Headless CMS", to: "/platform/headless-cms" },
        { label: "Payments", to: "/platform/payments" },
        { label: "Analytics", to: "/platform/analytics" },
        { label: "Integrations", to: "/platform/integrations" },
      ],
    },
    {
      t: "Solutions",
      l: [
        { label: "Clinics & medspas", to: "/solutions/clinics-medspas" },
        { label: "Studios & salons", to: "/solutions/studios-salons" },
        { label: "Multi-location teams", to: "/solutions/multi-location-teams" },
        { label: "Enterprise", to: "/solutions/enterprise" },
      ],
    },
    {
      t: "Company",
      l: [
        { label: "About", to: "/about" },
        { label: "Blog", to: "/blog" },
        { label: "Contact", to: "/contact" },
        { label: "Pricing", to: "/pricing" },
      ],
    },
    {
      t: "Resources",
      l: [
        { label: "Documentation", to: "/docs" },
        { label: "Status", to: "/status" },
        { label: "Security", to: "/security" },
        { label: "Support", to: "/support" },
      ],
    },
    {
      t: "Legal",
      l: [
        { label: "Privacy", to: "/legal/privacy" },
        { label: "Terms", to: "/legal/terms" },
        { label: "Cookies", to: "/legal/cookies" },
        { label: "DPA", to: "/legal/dpa" },
      ],
    },
  ];
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const params =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search)
          : new URLSearchParams();
      const res = await fetch("/api/public/marketing/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          source: "footer_newsletter",
          page: typeof window !== "undefined" ? window.location.pathname : "/",
          referrer: typeof document !== "undefined" ? document.referrer || undefined : undefined,
          utm_source: params.get("utm_source") || undefined,
          utm_medium: params.get("utm_medium") || undefined,
          utm_campaign: params.get("utm_campaign") || undefined,
          utm_term: params.get("utm_term") || undefined,
          utm_content: params.get("utm_content") || undefined,
          consent_marketing: true,
        }),
      });
      if (!res.ok) throw new Error("network");
      setSent(true);
      setEmail("");
      setTimeout(() => setSent(false), 5000);
    } catch {
      setErr("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <footer className="border-t border-slate-200 bg-white" aria-labelledby="footer-heading">
      <h2 id="footer-heading" className="sr-only">
        Footer
      </h2>
      <div className="mx-auto max-w-7xl px-6 py-16">
        {/* Top: brand + newsletter */}
        <div className="grid gap-12 border-b border-slate-200 pb-12 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-md">
            <Link to="/" className="flex items-center" aria-label="Que home">
              <QueLogo className="h-9 w-9 text-slate-900" />
            </Link>
            <p style={serif} className="mt-6 text-2xl leading-snug text-slate-900 md:text-3xl">
              The operating system for the world's most sophisticated service brands.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-slate-500">
              Built for clinics, studios and high-performance teams. Reliable, secure, and quietly
              powerful.
            </p>
          </div>
          <form
            onSubmit={onSubmit}
            className="w-full max-w-sm"
            aria-label="Subscribe to newsletter"
          >
            <label
              htmlFor="footer-email"
              className="mb-3 block text-xs font-bold uppercase tracking-[0.22em] text-slate-900"
            >
              Stay informed
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="footer-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="min-h-11 flex-1 rounded-sm border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-sm bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-60"
              >
                <Mail className="h-4 w-4" /> {busy ? "Sending…" : "Subscribe"}
              </button>
            </div>
            <p className="mt-3 text-xs text-slate-500" aria-live="polite">
              {err
                ? err
                : sent
                  ? "Thanks — we'll be in touch."
                  : "Product updates, no spam. Unsubscribe anytime."}
            </p>
          </form>
        </div>

        {/* Link columns */}
        <nav
          aria-label="Footer"
          className="mt-12 grid grid-cols-2 gap-10 sm:grid-cols-3 lg:grid-cols-5"
        >
          {cols.map((c) => (
            <div key={c.t}>
              <div className="mb-5 text-xs font-bold uppercase tracking-[0.22em] text-slate-900">
                {c.t}
              </div>
              <ul className="space-y-3 text-sm">
                {c.l.map((i) => (
                  <li key={i.label}>
                    {i.external ? (
                      <a
                        href={i.to}
                        className="text-slate-500 transition-colors hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                      >
                        {i.label}
                      </a>
                    ) : (
                      <Link
                        to={i.to}
                        className="text-slate-500 transition-colors hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                      >
                        {i.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        {/* Trust badges */}
        <div className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-slate-200 pt-8 text-xs font-medium text-slate-500">
          <span className="inline-flex items-center gap-2">
            <Lock className="h-3.5 w-3.5" /> TLS 1.3 encrypted
          </span>
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5" /> SOC 2 Type II in progress
          </span>
          <span className="inline-flex items-center gap-2">
            <Clock className="h-3.5 w-3.5" /> 99.99% uptime
          </span>
          <span className="inline-flex items-center gap-2">
            <Globe className="h-3.5 w-3.5" /> GDPR & CCPA ready
          </span>
        </div>

        {/* Bottom row */}
        <div className="mt-8 flex flex-col items-start justify-between gap-4 border-t border-slate-200 pt-8 text-xs text-slate-500 md:flex-row md:items-center">
          <p>&copy; {new Date().getFullYear()} Que Systems Inc. All rights reserved.</p>
          <ul className="flex items-center gap-2" aria-label="Social media">
            {social?.twitter && (
              <li>
                <a
                  href={social.twitter}
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label="Que on Twitter"
                  className="grid h-10 w-10 place-items-center rounded-sm border border-slate-200 text-slate-600 transition-colors hover:border-slate-900 hover:text-slate-900"
                >
                  <Twitter className="h-4 w-4" />
                </a>
              </li>
            )}
            {social?.linkedin && (
              <li>
                <a
                  href={social.linkedin}
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label="Que on LinkedIn"
                  className="grid h-10 w-10 place-items-center rounded-sm border border-slate-200 text-slate-600 transition-colors hover:border-slate-900 hover:text-slate-900"
                >
                  <Linkedin className="h-4 w-4" />
                </a>
              </li>
            )}
            {social?.github && (
              <li>
                <a
                  href={social.github}
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label="Que on GitHub"
                  className="grid h-10 w-10 place-items-center rounded-sm border border-slate-200 text-slate-600 transition-colors hover:border-slate-900 hover:text-slate-900"
                >
                  <Github className="h-4 w-4" />
                </a>
              </li>
            )}
            {social?.email && (
              <li>
                <a
                  href={`mailto:${social.email}`}
                  aria-label="Email Que"
                  className="grid h-10 w-10 place-items-center rounded-sm border border-slate-200 text-slate-600 transition-colors hover:border-slate-900 hover:text-slate-900"
                >
                  <Mail className="h-4 w-4" />
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>
    </footer>
  );
}
