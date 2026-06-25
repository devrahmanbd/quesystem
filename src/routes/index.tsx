import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { resolveTenantByRequestHost } from "@/lib/tenant.functions";
import { listPublicTestimonials } from "@/lib/testimonials.functions";
import * as React from "react";
import { useEffect, useRef, useState } from "react";
import {
  Calendar,
  ArrowRight,
  Check,
  Bell,
  BarChart3,
  Sparkles,
  Layers,
  CreditCard,
  Globe,
  Users,
  Zap,
  ShieldCheck,
  Star,
  Plus,
  Minus,
  ChevronLeft,
  ChevronRight,
} from "@/components/icons";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    if (typeof window !== "undefined") return;
    const match = await resolveTenantByRequestHost();
    if (match) throw redirect({ to: "/u/$slug", params: { slug: match.slug } });
  },
  head: () => ({
    meta: [
      { title: "Que — Bookings & CMS, simplified for modern teams" },
      {
        name: "description",
        content:
          "Que combines high-performance scheduling, a headless CMS, payments and analytics into one airy workspace built for service businesses.",
      },
      { name: "keywords", content: "booking software, scheduling, CMS, appointments, SaaS, salon, clinic, agency" },
      { name: "theme-color", content: "#3b82f6" },
      { property: "og:title", content: "Que — Bookings & CMS, simplified" },
      {
        property: "og:description",
        content: "Bookings, content, payments and analytics in one beautifully calm workspace.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Que — Bookings & CMS, simplified" },
      { name: "twitter:description", content: "Schedule, publish, charge and grow — all in one place." },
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
    ],
  }),
  component: Landing,
});

/* ------------------------------------------------------------------ */
/* Reveal-on-scroll hook                                              */
/* ------------------------------------------------------------------ */
function useReveal<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    el.style.opacity = "0";
    el.style.transform = "translateY(16px)";
    el.style.transition = "opacity 700ms cubic-bezier(0.22,1,0.36,1), transform 700ms cubic-bezier(0.22,1,0.36,1)";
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
function Landing() {
  return (
    <div className="que-landing min-h-screen bg-canvas text-ink antialiased">
      <Nav />
      <main>
        <HeroBento />
        <LogoMarquee />
        <FeaturesBento />
        <HowItWorks />
        <Testimonials />
        <Pricing />
        <Faq />
        <CtaBand />
      </main>
      <Footer />
    </div>
  );
}

/* ------------------------------ NAV ------------------------------- */
function Nav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <nav
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        scrolled
          ? "border-b border-hairline bg-surface-1/80 py-3 backdrop-blur-xl"
          : "border-b border-transparent bg-transparent py-5"
      }`}
    >
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 lg:px-8">
        <Link to="/" className="group flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-que-primary transition-transform duration-300 group-hover:rotate-6" />
          <span className="font-display text-xl font-bold tracking-tight text-ink">Que</span>
        </Link>
        <div className="hidden items-center gap-8 text-sm font-medium md:flex">
          <a href="#features" className="text-ink-muted transition-colors hover:text-que-primary">Features</a>
          <a href="#workflow" className="text-ink-muted transition-colors hover:text-que-primary">How it works</a>
          <a href="#pricing" className="text-ink-muted transition-colors hover:text-que-primary">Pricing</a>
          <a href="#faq" className="text-ink-muted transition-colors hover:text-que-primary">FAQ</a>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/auth" className="hidden text-sm font-medium text-ink-muted transition-colors hover:text-ink sm:block">
            Log in
          </Link>
          <Link
            to="/auth"
            className="inline-flex items-center gap-1.5 rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-que-primary hover:shadow-lg hover:shadow-blue-500/20"
          >
            Get started <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </nav>
  );
}

/* ----------------------------- HERO BENTO ------------------------- */
function HeroBento() {
  return (
    <section className="relative pt-28 pb-12 lg:pt-36 lg:pb-16">
      {/* ambient gradient blobs */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-32 top-20 h-96 w-96 rounded-full bg-que-primary/10 blur-[120px]" />
        <div className="absolute right-0 top-60 h-[28rem] w-[28rem] rounded-full bg-blue-300/15 blur-[140px]" />
      </div>

      <div className="relative mx-auto w-full max-w-7xl px-6 lg:px-8">
        <Reveal className="grid auto-rows-[minmax(140px,auto)] grid-cols-1 gap-4 md:grid-cols-4 md:grid-rows-6">
          {/* Hero Tile */}
          <div className="group relative overflow-hidden rounded-3xl border border-white/60 bg-surface-3 p-8 md:col-span-3 md:row-span-3 md:p-12">
            <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-que-primary/10 blur-[100px]" aria-hidden="true" />
            <div className="relative flex h-full flex-col justify-center">
              <span className="mb-4 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-que-primary">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-que-primary opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-que-primary" />
                </span>
                Built for service businesses
              </span>
              <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-tight text-ink md:text-6xl lg:text-[68px]">
                Bookings, beautifully <br className="hidden sm:block" /> on{" "}
                <span className="bg-gradient-to-r from-blue-500 to-blue-700 bg-clip-text text-transparent">autopilot.</span>
              </h1>
              <p className="mt-6 max-w-lg text-base text-ink-muted md:text-lg">
                Give your clients a calm, effortless way to book — while reminders, payments and follow-ups quietly take care of themselves.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-2 rounded-xl bg-que-primary px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-500/25 transition-all duration-200 hover:-translate-y-0.5 hover:bg-que-primary-hover hover:shadow-xl hover:shadow-blue-500/30"
                >
                  Get started <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#workflow"
                  className="inline-flex items-center gap-2 rounded-xl border border-hairline bg-surface-1 px-7 py-3.5 text-sm font-semibold text-ink transition-all duration-200 hover:-translate-y-0.5 hover:bg-surface-2"
                >
                  Live demo
                </a>
              </div>
            </div>
          </div>

          {/* Social Proof Tile */}
          <div className="flex flex-col justify-between rounded-3xl border border-hairline bg-surface-1 p-7 md:col-span-1 md:row-span-2">
            <div>
              <div className="mb-4 flex -space-x-2">
                <div className="h-10 w-10 rounded-full border-2 border-white bg-gradient-to-br from-blue-400 to-blue-600" />
                <div className="h-10 w-10 rounded-full border-2 border-white bg-gradient-to-br from-slate-400 to-slate-600" />
                <div className="h-10 w-10 rounded-full border-2 border-white bg-gradient-to-br from-indigo-300 to-indigo-500" />
              </div>
              <p className="font-display text-2xl font-bold text-ink">2.4k+</p>
              <p className="mt-1 text-sm text-ink-subtle">Teams scaling operations on Que.</p>
            </div>
            <div className="border-t border-hairline pt-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-que-primary">Trusted partner</p>
            </div>
          </div>

          {/* CMS Tile (dark) */}
          <div className="group relative flex flex-col justify-end overflow-hidden rounded-3xl bg-ink p-7 text-white md:col-span-1 md:row-span-2">
            <div className="absolute right-6 top-6 grid h-12 w-12 place-items-center rounded-xl bg-white/10 transition-transform duration-300 group-hover:rotate-12">
              <Layers className="h-5 w-5 text-que-primary" />
            </div>
            <div className="absolute -bottom-12 -right-12 h-40 w-40 rounded-full bg-que-primary/30 blur-3xl" aria-hidden="true" />
            <h3 className="relative font-display text-xl font-semibold">Fluid CMS</h3>
            <p className="relative mt-1 text-sm text-slate-400">Dynamic content for every booking touchpoint.</p>
          </div>

          {/* Smart Logic Tile */}
          <div className="flex flex-col gap-6 rounded-3xl border border-hairline bg-surface-1 p-7 md:col-span-2 md:row-span-2 md:flex-row md:items-center">
            <div className="md:w-1/2">
              <div className="mb-3 grid h-10 w-10 place-items-center rounded-lg bg-que-primary/10">
                <Zap className="h-5 w-5 text-que-primary" />
              </div>
              <h3 className="font-display text-xl font-semibold text-ink">Smart Logic</h3>
              <p className="mt-2 text-sm text-ink-subtle">
                Automate timezones, buffer times, and multi-staff routing effortlessly.
              </p>
            </div>
            <div className="flex flex-col gap-2 rounded-2xl border border-hairline bg-surface-2 p-4 md:w-1/2">
              <div className="flex items-center justify-between rounded-lg bg-white p-2.5 text-xs">
                <span className="font-mono text-ink-muted">09:30</span>
                <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600">Open</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-white p-2.5 text-xs">
                <span className="font-mono text-ink-muted">10:00</span>
                <span className="rounded bg-que-primary/10 px-2 py-0.5 text-[10px] font-semibold text-que-primary">Booked</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-white p-2.5 text-xs">
                <span className="font-mono text-ink-muted">11:30</span>
                <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600">Open</span>
              </div>
            </div>
          </div>

          {/* Integrations Tile */}
          <a
            href="#features"
            className="group flex cursor-pointer items-center justify-between rounded-3xl bg-surface-3 px-7 transition-colors duration-300 hover:bg-que-primary md:col-span-1 md:row-span-1"
          >
            <span className="font-display font-bold text-ink transition-colors group-hover:text-white">
              Integrations
            </span>
            <div className="grid h-8 w-8 place-items-center rounded-full bg-white">
              <ArrowRight className="h-4 w-4 text-ink transition-transform group-hover:translate-x-0.5" />
            </div>
          </a>

          {/* Conversion Tile */}
          <div className="flex flex-col justify-center rounded-3xl bg-que-primary p-6 text-white md:col-span-1 md:row-span-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-100">Conversion</p>
            <p className="font-display text-2xl font-bold tracking-tight">+42%</p>
          </div>

          {/* Mini-nav strip */}
          <div className="flex items-center justify-between rounded-3xl border border-hairline bg-surface-1 px-7 py-4 md:col-span-2 md:row-span-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-que-primary" />
              <span className="text-sm font-medium text-ink">Enterprise-grade security</span>
            </div>
            <span className="hidden text-xs text-ink-subtle sm:block">SOC 2 · GDPR</span>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* --------------------------- LOGO MARQUEE ------------------------- */
function LogoMarquee() {
  const logos = ["VERTEX", "FLUX·AI", "NORDIK", "RESONATE", "HALO", "ORBIT", "ECHO", "LUMIN"];
  return (
    <section className="border-y border-hairline bg-surface-1/50 py-10">
      <div className="mx-auto max-w-7xl px-6">
        <p className="mb-6 text-center text-xs font-bold uppercase tracking-[0.22em] text-ink-subtle">
          Trusted by the best creators
        </p>
        <div className="relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_15%,black_85%,transparent)]">
          <div className="flex animate-[marquee_30s_linear_infinite] gap-16 whitespace-nowrap">
            {[...logos, ...logos].map((l, i) => (
              <span
                key={`${l}-${i}`}
                className="font-display text-2xl font-bold tracking-tight text-ink/40 transition-colors hover:text-ink"
              >
                {l}
              </span>
            ))}
          </div>
        </div>
      </div>
      <style>{`@keyframes marquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }`}</style>
    </section>
  );
}

/* --------------------------- FEATURES BENTO ----------------------- */
function FeaturesBento() {
  return (
    <section id="features" className="py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <Reveal className="mx-auto mb-14 max-w-2xl text-center">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-que-primary">
            Everything you need
          </span>
          <h2 className="mt-3 font-display text-4xl font-bold tracking-tight text-ink md:text-5xl">
            One workspace,{" "}
            <span className="bg-gradient-to-r from-blue-500 to-blue-700 bg-clip-text text-transparent">
              every surface.
            </span>
          </h2>
          <p className="mt-4 text-base text-ink-muted md:text-lg">
            Scheduling, content, payments, analytics, automation — composed as calm tiles instead of crowded screens.
          </p>
        </Reveal>

        <div className="grid auto-rows-[minmax(180px,auto)] grid-cols-1 gap-4 md:grid-cols-6">
          <FeatureTile icon={Calendar} title="Smart scheduling" body="Buffers, timezones, multi-staff, multi-location — all handled by the engine." className="md:col-span-3" />
          <FeatureTile icon={Layers} title="Headless CMS" body="Pages, services, posts and forms with scheduling and version history." className="md:col-span-3" />
          <FeatureTile icon={CreditCard} title="Payments" body="Stripe deposits, deposits, coupons and a per-tenant earnings wallet." className="md:col-span-2" />
          <FeatureTile icon={Bell} title="Notifications" body="Email, SMS and WhatsApp templates with cron-powered reminders." className="md:col-span-2" />
          <FeatureTile icon={BarChart3} title="Analytics" body="Conversion funnels, abandonment recovery and revenue reporting." className="md:col-span-2" />
          <FeatureTile icon={Globe} title="Custom domains" body="White-label every tenant with their own subdomain or apex." className="md:col-span-2" />
          <FeatureTile icon={Users} title="Team & seats" body="Invite staff, set roles and gate features by subscription plan." className="md:col-span-2" />
          <FeatureTile icon={Sparkles} title="Form builder" body="Drag-and-drop schemas with lead capture and CSV export." className="md:col-span-2" />
        </div>
      </div>
    </section>
  );
}

function FeatureTile({
  icon: Icon,
  title,
  body,
  className = "",
}: {
  icon: typeof Calendar;
  title: string;
  body: string;
  className?: string;
}) {
  return (
    <div
      className={`group relative overflow-hidden rounded-3xl border border-hairline bg-surface-1 p-7 transition-all duration-300 hover:-translate-y-1 hover:border-que-primary/40 hover:shadow-xl hover:shadow-blue-500/5 ${className}`}
    >
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-que-primary/40 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
      <div className="mb-5 grid h-11 w-11 place-items-center rounded-xl bg-que-primary/10 transition-transform duration-300 group-hover:scale-110">
        <Icon className="h-5 w-5 text-que-primary" />
      </div>
      <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">{body}</p>
    </div>
  );
}

/* --------------------------- HOW IT WORKS ------------------------- */
function HowItWorks() {
  const steps = [
    { n: "01", t: "Spin up your space", d: "Pick a slug, brand it in seconds and publish a beautiful public profile." },
    { n: "02", t: "Add services & staff", d: "Configure availability, durations, locations and payment rules." },
    { n: "03", t: "Grow on autopilot", d: "Reminders, follow-ups and analytics keep your calendar humming." },
  ];
  return (
    <section id="workflow" className="border-t border-hairline bg-surface-2/50 py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <Reveal className="mb-14 max-w-2xl">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-que-primary">How it works</span>
          <h2 className="mt-3 font-display text-4xl font-bold tracking-tight text-ink md:text-5xl">
            Live in minutes, not weeks.
          </h2>
        </Reveal>
        <div className="grid gap-4 md:grid-cols-3">
          {steps.map((s, i) => (
            <Reveal key={s.n} delay={i * 100} className="rounded-3xl border border-hairline bg-surface-1 p-8">
              <div className="font-display text-5xl font-bold text-que-primary/30">{s.n}</div>
              <h3 className="mt-4 font-display text-xl font-semibold text-ink">{s.t}</h3>
              <p className="mt-2 text-sm text-ink-muted">{s.d}</p>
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
    { id: "f1", quote: "We stopped chasing no-shows. Our calendar just fills itself and our clients feel cared for.", author_name: "Maya Rivera", author_role: "Owner, Halo Studio", author_avatar_url: null, rating: 5 },
    { id: "f2", quote: "Bookings used to be a part-time job. Now it runs quietly in the background while we focus on clients.", author_name: "Theo Karlsson", author_role: "Founder, Vertex", author_avatar_url: null, rating: 5 },
    { id: "f3", quote: "Our online presence finally matches the quality of our service. Clients notice the difference.", author_name: "Léa Dubois", author_role: "Director, Resonate", author_avatar_url: null, rating: 5 },
  ];
  const listFn = useServerFn(listPublicTestimonials);
  const { data } = useQuery({ queryKey: ["public-testimonials"], queryFn: () => listFn() });
  const items = (data && data.length ? data : fallback) as typeof fallback;
  const [index, setIndex] = useState(0);
  const count = items.length;

  useEffect(() => {
    if (count <= 1) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % count), 6000);
    return () => clearInterval(id);
  }, [count]);

  const go = (delta: number) => setIndex((i) => (i + delta + count) % count);

  return (
    <section className="py-20 lg:py-28">
      <div className="mx-auto max-w-5xl px-6 lg:px-8">
        <Reveal className="mb-12 flex items-end justify-between gap-6">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-que-primary">Client stories</span>
            <h2 className="mt-3 font-display text-4xl font-bold tracking-tight text-ink md:text-5xl">
              Loved by operators.
            </h2>
          </div>
          <div className="hidden items-center gap-1 text-ink-subtle md:flex">
            {[0, 1, 2, 3, 4].map((i) => (
              <Star key={i} className="h-4 w-4 fill-current text-que-primary" />
            ))}
            <span className="ml-2 text-sm font-medium text-ink">4.9 / 5</span>
          </div>
        </Reveal>

        <Reveal className="relative overflow-hidden rounded-3xl border border-hairline bg-surface-1 p-8 md:p-14">
          <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-que-primary/10 blur-[100px]" aria-hidden="true" />
          <div
            className="flex transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: `translateX(-${index * 100}%)` }}
          >
            {items.map((t) => (
              <div key={t.id} className="w-full shrink-0 px-1">
                <div className="mb-5 flex gap-0.5 text-que-primary">
                  {Array.from({ length: t.rating || 5 }).map((_, s) => (
                    <Star key={s} className="h-4 w-4 fill-current" />
                  ))}
                </div>
                <p className="font-display text-2xl leading-relaxed text-ink md:text-3xl">
                  "{t.quote}"
                </p>
                <div className="mt-8 flex items-center gap-4">
                  {t.author_avatar_url ? (
                    <img src={t.author_avatar_url} alt={t.author_name} className="h-12 w-12 rounded-full object-cover" />
                  ) : (
                    <div className="h-12 w-12 rounded-full bg-gradient-to-br from-blue-400 to-blue-600" />
                  )}
                  <div>
                    <div className="text-sm font-semibold text-ink">{t.author_name}</div>
                    {t.author_role && <div className="text-xs text-ink-subtle">{t.author_role}</div>}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {items.map((_, i) => (
                <button
                  key={i}
                  aria-label={`Go to testimonial ${i + 1}`}
                  onClick={() => setIndex(i)}
                  className={`h-1.5 rounded-full transition-all ${i === index ? "w-8 bg-que-primary" : "w-1.5 bg-ink/15"}`}
                />
              ))}
            </div>
            <div className="flex gap-2">
              <button
                aria-label="Previous"
                onClick={() => go(-1)}
                className="grid h-10 w-10 place-items-center rounded-full border border-hairline bg-surface-1 text-ink transition hover:bg-surface-2"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                aria-label="Next"
                onClick={() => go(1)}
                className="grid h-10 w-10 place-items-center rounded-full border border-hairline bg-surface-1 text-ink transition hover:bg-surface-2"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------ PRICING --------------------------- */
function Pricing() {
  const tiers = [
    { n: "Starter", p: "Free", d: "Solo operators getting their first bookings.", features: ["1 location", "100 bookings/mo", "Basic CMS"], cta: "Start free" },
    { n: "Pro", p: "$29", per: "/mo", d: "Growing studios with regular clients.", features: ["Unlimited bookings", "Payments + coupons", "Custom domain", "Email + SMS"], highlight: true, cta: "Start trial" },
    { n: "Scale", p: "$79", per: "/mo", d: "Multi-location, multi-staff operations.", features: ["Everything in Pro", "Multi-location", "Team seats", "Priority support"], cta: "Talk to sales" },
  ];
  return (
    <section id="pricing" className="border-t border-hairline bg-surface-2/50 py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <Reveal className="mx-auto mb-12 max-w-2xl text-center">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-que-primary">Pricing</span>
          <h2 className="mt-3 font-display text-4xl font-bold tracking-tight text-ink md:text-5xl">
            Fair, transparent plans.
          </h2>
          <p className="mt-3 text-ink-muted">Start free. Upgrade when you outgrow it.</p>
        </Reveal>
        <div className="grid gap-4 md:grid-cols-3">
          {tiers.map((t, i) => (
            <Reveal
              key={t.n}
              delay={i * 80}
              className={`relative flex flex-col rounded-3xl p-8 transition-all hover:-translate-y-1 ${
                t.highlight
                  ? "border border-que-primary bg-ink text-white shadow-xl shadow-blue-500/20"
                  : "border border-hairline bg-surface-1"
              }`}
            >
              {t.highlight && (
                <span className="absolute -top-3 left-8 rounded-full bg-que-primary px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                  Most popular
                </span>
              )}
              <div className={`font-display text-sm font-semibold ${t.highlight ? "text-blue-200" : "text-ink-subtle"}`}>{t.n}</div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="font-display text-4xl font-bold">{t.p}</span>
                {t.per && <span className={t.highlight ? "text-blue-200" : "text-ink-subtle"}>{t.per}</span>}
              </div>
              <p className={`mt-2 text-sm ${t.highlight ? "text-blue-100" : "text-ink-muted"}`}>{t.d}</p>
              <ul className="mt-6 space-y-2 text-sm">
                {t.features.map((f) => (
                  <li key={f} className="flex items-center gap-2">
                    <Check className={`h-4 w-4 ${t.highlight ? "text-blue-300" : "text-que-primary"}`} />
                    <span className={t.highlight ? "text-blue-50" : "text-ink"}>{f}</span>
                  </li>
                ))}
              </ul>
              <Link
                to="/auth"
                className={`mt-8 inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-3 text-sm font-semibold transition-all hover:-translate-y-0.5 ${
                  t.highlight
                    ? "bg-que-primary text-white hover:bg-que-primary-hover"
                    : "border border-hairline bg-surface-2 text-ink hover:bg-surface-3"
                }`}
              >
                {t.cta} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------- FAQ ------------------------------ */
function Faq() {
  const items = [
    { q: "Can I bring my own domain?", a: "Yes — every plan above Starter supports custom subdomains and apex domains with automatic SSL." },
    { q: "Do you support payments?", a: "Stripe is built in. Take deposits, full payment or no-card holds. Coupons and refunds included." },
    { q: "Will reminders actually reduce no-shows?", a: "Our cron sends email, SMS or WhatsApp 24h and 1h ahead. Customers see ~40-60% no-show reduction." },
    { q: "Is there a free trial?", a: "Starter is free forever. Pro and Scale include a 14-day trial with no card required." },
    { q: "Can I migrate from another tool?", a: "Yes. Import via CSV or our API. We'll help during onboarding." },
  ];
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="py-20 lg:py-28">
      <div className="mx-auto max-w-3xl px-6 lg:px-8">
        <Reveal className="mb-10 text-center">
          <h2 className="font-display text-4xl font-bold tracking-tight text-ink md:text-5xl">
            Questions, answered.
          </h2>
        </Reveal>
        <div className="space-y-3">
          {items.map((it, i) => {
            const isOpen = open === i;
            return (
              <div key={it.q} className="overflow-hidden rounded-2xl border border-hairline bg-surface-1">
                <button
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-surface-2"
                  aria-expanded={isOpen}
                >
                  <span className="font-display text-base font-semibold text-ink">{it.q}</span>
                  {isOpen ? <Minus className="h-4 w-4 shrink-0 text-que-primary" /> : <Plus className="h-4 w-4 shrink-0 text-ink-subtle" />}
                </button>
                <div
                  className="grid transition-all duration-300"
                  style={{ gridTemplateRows: isOpen ? "1fr" : "0fr" }}
                >
                  <div className="overflow-hidden">
                    <p className="px-6 pb-5 text-sm text-ink-muted">{it.a}</p>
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
    <section className="px-6 pb-20 lg:px-8 lg:pb-28">
      <Reveal className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-ink p-10 text-white md:p-16">
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-que-primary/40 blur-[120px]" aria-hidden="true" />
        <div className="absolute -bottom-32 -left-32 h-80 w-80 rounded-full bg-blue-400/30 blur-[120px]" aria-hidden="true" />
        <div className="relative flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
          <div className="max-w-xl">
            <h2 className="font-display text-3xl font-bold tracking-tight md:text-4xl">
              Ready to manage bookings with precision?
            </h2>
            <p className="mt-3 text-blue-100/80">Spin up your space in under five minutes. No card required.</p>
          </div>
          <div className="flex gap-3">
            <Link
              to="/auth"
              className="inline-flex items-center gap-2 rounded-xl bg-que-primary px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-500/30 transition-all hover:-translate-y-0.5 hover:bg-que-primary-hover"
            >
              Start free <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#pricing"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur transition-all hover:-translate-y-0.5 hover:bg-white/10"
            >
              See pricing
            </a>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

/* ------------------------------ FOOTER ---------------------------- */
function Footer() {
  const cols: { t: string; l: { label: string; to: string; external?: boolean }[] }[] = [
    { t: "Product", l: [
      { label: "Features", to: "/features" },
      { label: "Pricing", to: "/pricing" },
      { label: "Blog", to: "/blog" },
      { label: "Docs", to: "/docs" },
    ]},
    { t: "Company", l: [
      { label: "About", to: "/about" },
      { label: "Contact", to: "/contact" },
    ]},
    { t: "Resources", l: [
      { label: "Docs", to: "/docs" },
    ]},
    { t: "Legal", l: [
      { label: "Privacy", to: "/legal/privacy" },
      { label: "Terms", to: "/legal/terms" },
    ]},
  ];
  return (
    <footer className="border-t border-hairline bg-surface-1">
      <div className="mx-auto max-w-7xl px-6 py-16 lg:px-8">
        <div className="grid gap-10 md:grid-cols-6">
          <div className="md:col-span-2">
            <Link to="/" className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-que-primary" />
              <span className="font-display text-xl font-bold tracking-tight text-ink">Que</span>
            </Link>
            <p className="mt-4 max-w-xs text-sm text-ink-muted">
              The calm workspace for bookings, content and growth — for service businesses that care about craft.
            </p>
            <div className="mt-6 flex items-center gap-3 text-xs text-ink-subtle">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Reliable, secure and always there for your clients.</span>
            </div>
          </div>
          {cols.map((c) => (
            <div key={c.t}>
              <div className="mb-4 text-[10px] font-bold uppercase tracking-[0.2em] text-ink-subtle">{c.t}</div>
              <ul className="space-y-2.5 text-sm">
                {c.l.map((i) => (
                  <li key={i.label}>
                    {i.external ? (
                      <a href={i.to} className="text-ink-muted transition-colors hover:text-que-primary">{i.label}</a>
                    ) : (
                      <Link to={i.to} className="text-ink-muted transition-colors hover:text-que-primary">{i.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-hairline pt-6 text-xs text-ink-subtle md:flex-row">
          <div>© {new Date().getFullYear()} Que Technologies Inc. All rights reserved.</div>
          <div className="flex items-center gap-5">
            <a href="https://twitter.com/que" target="_blank" rel="noopener noreferrer" className="hover:text-que-primary">Twitter</a>
            <a href="https://github.com/que" target="_blank" rel="noopener noreferrer" className="hover:text-que-primary">GitHub</a>
            <a href="https://linkedin.com/company/que" target="_blank" rel="noopener noreferrer" className="hover:text-que-primary">LinkedIn</a>
          </div>
        </div>
      </div>
    </footer>
  );
}

