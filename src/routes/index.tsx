import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { getRequestHost } from "@tanstack/react-start/server";
import { resolveTenantByHost } from "@/lib/tenant.functions";
import { useMemo, useState } from "react";
import {
  Calendar,
  ArrowRight,
  Check,
  Bell,
  BarChart3,
  Shield,
  Smartphone,
  Zap,
  Cpu,
  Send,
  Database,
  Server,
  Network,
  HelpCircle,
  Quote,
  ShieldCheck,
  Clock,
  Lock,
  XCircle,
  AlertCircle,
  CheckCircle2,
} from "@/components/icons";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    // Custom-domain / subdomain tenants land on "/" but should see their public profile.
    // Skip on the client (host is the platform once mounted) and on platform hosts.
    if (typeof window !== "undefined") return;
    let host = "";
    try { host = getRequestHost(); } catch { return; }
    if (!host) return;
    const bare = host.split(":")[0].toLowerCase();
    if (
      bare === "localhost" ||
      bare.endsWith(".lovable.app") ||
      bare.endsWith(".lovableproject.com") ||
      bare.endsWith(".vercel.app")
    ) return;
    const match = await resolveTenantByHost({ data: { host: bare } });
    if (match) throw redirect({ to: "/u/$slug", params: { slug: match.slug } });
  },
  head: () => ({
    meta: [
      { title: "QUE — Scheduling clarity for modern business" },
      {
        name: "description",
        content:
          "QUE orchestrates bookings, payments, and automated reminders in one beautiful workspace built for busy service professionals.",
      },
      { property: "og:title", content: "QUE — Scheduling clarity for modern business" },
      {
        property: "og:description",
        content: "Unified scheduling, payments, and reminders for service-based businesses.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

/* ------------------------------------------------------------------ */
/* Shared utility class strings (no @apply — keep utilities in JSX)   */
/* ------------------------------------------------------------------ */
const container = "mx-auto w-full max-w-[1440px] px-6 lg:px-12";
const sectionPad = "py-16 lg:py-24";
const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-md bg-ink px-5 py-2.5 text-sm font-medium text-canvas transition-all duration-200 hover:bg-que-primary hover:text-white active:scale-[0.98]";
const btnSecondary =
  "inline-flex items-center justify-center gap-2 rounded-md border border-hairline bg-surface-1 px-5 py-2.5 text-sm font-medium text-ink transition-all duration-200 hover:bg-surface-2 active:scale-[0.98]";
const eyebrow =
  "inline-flex items-center gap-2 rounded-md border border-que-primary/20 bg-que-primary/10 px-3 py-1 font-mono text-xs font-semibold text-que-primary";
const headlineSerifGradient =
  "italic bg-gradient-to-r from-que-primary via-indigo-500 to-purple-500 bg-clip-text text-transparent";
const h2 =
  "font-display text-4xl md:text-5xl lg:text-[56px] font-semibold leading-[1.1] tracking-[-0.02em] text-ink";
const h1 =
  "font-display text-5xl md:text-6xl lg:text-[72px] font-semibold leading-[1.0] tracking-[-0.03em] text-ink";
const sub = "text-lg lg:text-[20px] leading-relaxed text-ink-muted";

/* ------------------------------------------------------------------ */
function Landing() {
  return (
    <div className="que-landing min-h-screen bg-canvas text-ink antialiased">
      <Nav />
      <main>
        <Hero />
        <TrustStrip />
        <Problem />
        <Features />
        <Workflow />
        <Integrations />
        <Testimonials />
        <Pricing />
        <Faq />
        <Cta />
      </main>
      <Footer />
    </div>
  );
}

/* ------------------------------ NAV ------------------------------- */
function Nav() {
  return (
    <nav className="fixed inset-x-0 top-0 z-50 border-b border-hairline bg-surface-1/80 py-4 backdrop-blur-xl">
      <div className={`${container} flex items-center justify-between`}>
        <Link to="/" className="group flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink font-bold text-canvas transition-transform group-hover:scale-105">
            Q
          </div>
          <span className="font-display text-xl font-semibold tracking-tight text-ink">QUE</span>
        </Link>
        <div className="hidden items-center gap-8 text-xs font-semibold uppercase tracking-wider md:flex">
          <a href="#features" className="text-ink-muted transition-colors hover:text-que-primary">Features</a>
          <a href="#workflow" className="text-ink-muted transition-colors hover:text-que-primary">Workflow</a>
          <a href="#pricing" className="text-ink-muted transition-colors hover:text-que-primary">Pricing</a>
          <a href="#faqs" className="text-ink-muted transition-colors hover:text-que-primary">FAQ</a>
        </div>
        <div className="flex items-center gap-5">
          <Link to="/auth" className="hidden text-sm font-semibold text-ink-muted transition-colors hover:text-ink sm:block">
            Log in
          </Link>
          <Link to="/auth" className={`${btnPrimary} px-4 py-2 text-xs`}>Start Free</Link>
        </div>
      </div>
    </nav>
  );
}

/* ----------------------------- HERO ------------------------------- */
function Hero() {
  const days = useMemo(
    () => [
      { id: "Mon", date: "18", slots: [
        { time: "09:00 AM", status: "available" as const },
        { time: "11:00 AM", status: "booked" as const },
        { time: "02:30 PM", status: "available" as const },
      ]},
      { id: "Tue", date: "19", slots: [
        { time: "10:00 AM", status: "available" as const },
        { time: "01:30 PM", status: "available" as const },
        { time: "04:00 PM", status: "booked" as const },
      ]},
      { id: "Wed", date: "20", slots: [
        { time: "09:30 AM", status: "booked" as const },
        { time: "12:00 PM", status: "available" as const },
        { time: "03:00 PM", status: "available" as const },
      ]},
      { id: "Thu", date: "21", slots: [
        { time: "11:30 AM", status: "available" as const },
        { time: "02:00 PM", status: "available" as const },
        { time: "05:00 PM", status: "booked" as const },
      ]},
      { id: "Fri", date: "22", slots: [
        { time: "09:00 AM", status: "available" as const },
        { time: "10:30 AM", status: "available" as const },
        { time: "01:00 PM", status: "available" as const },
      ]},
    ],
    [],
  );
  const [dayId, setDayId] = useState("Wed");
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "processing" | "success">("idle");
  const currentDay = days.find((d) => d.id === dayId)!;

  function allocate() {
    if (!selected) return;
    setStatus("processing");
    setTimeout(() => setStatus("success"), 1000);
  }

  return (
    <section className={`${container} pt-32 pb-16 lg:pt-40 lg:pb-24`}>
      <div className="grid grid-cols-12 items-center gap-8 lg:gap-16">
        <div className="col-span-12 space-y-8 lg:col-span-6 lg:pr-8">
          <div className={eyebrow}>
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-que-primary opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-que-primary" />
            </span>
            Campaign Launch 2026
          </div>
          <h1 className={h1}>
            Scheduling clarity for{" "}
            <span className={headlineSerifGradient}>modern business.</span>
          </h1>
          <p className={`${sub} max-w-lg`}>
            QUE orchestrates your bookings, client payments, and automated reminders in one beautiful place.
            A unified workspace built for busy service professionals.
          </p>
          <div className="flex flex-col gap-4 pt-2 sm:flex-row">
            <Link to="/auth" className={btnPrimary}>
              Start Free Trial <ArrowRight className="h-4 w-4" />
            </Link>
            <button className={btnSecondary}>Watch How It Works</button>
          </div>
        </div>

        {/* Interactive scheduler mockup */}
        <div className="col-span-12 mt-12 lg:col-span-6 lg:mt-0">
          <div className="relative mx-auto max-w-md overflow-hidden rounded-lg border border-hairline bg-surface-1/80 p-6 shadow-2xl backdrop-blur-xl md:p-8 lg:max-w-none">
            <div className="mb-6 flex items-center justify-between border-b border-hairline pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-md bg-que-primary/10">
                  <Calendar className="h-5 w-5 text-que-primary" />
                </div>
                <div>
                  <div className="font-display text-base font-semibold text-ink">Client Booking Calendar</div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">Smart Booking Live</div>
                </div>
              </div>
              <div className="rounded-md border border-hairline bg-surface-2 px-2 py-1 font-mono text-[10px] text-ink-muted">
                Q-MODE
              </div>
            </div>

            {/* Day picker */}
            <div className="mb-5 grid grid-cols-5 gap-2">
              {days.map((d) => (
                <button
                  key={d.id}
                  onClick={() => { setDayId(d.id); setSelected(null); setStatus("idle"); }}
                  className={`rounded-md border px-2 py-3 text-center transition-all ${
                    dayId === d.id
                      ? "border-que-primary bg-que-primary/10 text-que-primary"
                      : "border-hairline bg-surface-1 text-ink-muted hover:border-que-primary/40"
                  }`}
                >
                  <div className="font-mono text-[10px] uppercase tracking-wider">{d.id}</div>
                  <div className="mt-1 font-display text-lg font-semibold text-ink">{d.date}</div>
                </button>
              ))}
            </div>

            {/* Slots */}
            <div className="mb-5 space-y-2">
              {currentDay.slots.map((s) => {
                const isBooked = s.status === "booked";
                const isSelected = selected === s.time;
                return (
                  <button
                    key={s.time}
                    disabled={isBooked || status === "processing"}
                    onClick={() => { setSelected(s.time); if (status === "success") setStatus("idle"); }}
                    className={`flex w-full items-center justify-between rounded-md border px-4 py-3 text-left text-sm transition-all ${
                      isBooked
                        ? "cursor-not-allowed border-hairline bg-surface-2 text-ink-disabled line-through"
                        : isSelected
                        ? "border-que-primary bg-que-primary/10 text-ink"
                        : "border-hairline bg-surface-1 text-ink hover:border-que-primary/40"
                    }`}
                  >
                    <span className="font-mono font-medium">{s.time}</span>
                    <span className={`rounded px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                      isBooked ? "bg-red-500/10 text-red-500" : "bg-emerald-500/10 text-emerald-600"
                    }`}>
                      {isBooked ? "Booked" : "Open"}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              disabled={!selected || status === "processing"}
              onClick={allocate}
              className={`${btnPrimary} w-full ${(!selected || status === "processing") ? "opacity-50" : ""}`}
            >
              {status === "processing" && <Cpu className="h-4 w-4 animate-spin" />}
              {status === "success" && <Check className="h-4 w-4" />}
              {status === "idle" && <ArrowRight className="h-4 w-4" />}
              {status === "success" ? "Booking confirmed" : status === "processing" ? "Allocating slot…" : "Allocate slot"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------- TRUST STRIP -------------------------- */
function TrustStrip() {
  const stats = [
    { v: "1.2M+", l: "Appointments Managed" },
    { v: "42%", l: "No-Show Reduction" },
    { v: "15hrs", l: "Time Saved Weekly" },
    { v: "2.5x", l: "Business Growth" },
  ];
  return (
    <section className="relative z-10 border-y border-hairline bg-surface-1/40 py-12">
      <div className={container}>
        <div className="mb-10 text-center">
          <div className="mb-6 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
            Trusted by industry leaders
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-12 gap-y-6 opacity-40">
            {["MODERN", "LUMIN", "VECTOR", "HALO", "ORBIT", "ECHO"].map((b) => (
              <div key={b} className="font-display text-xl font-black tracking-tighter text-ink">{b}</div>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-6 border-t border-hairline pt-10 md:grid-cols-4">
          {stats.map((s) => (
            <div key={s.l} className="text-center">
              <div className="font-display text-3xl font-semibold text-ink">{s.v}</div>
              <div className="mt-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
                {s.l}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- PROBLEM ---------------------------- */
function Problem() {
  const cards = [
    { Icon: XCircle, t: "Manual Back-and-Forth", d: "Endless email threads just to find a 30-minute window. Slow and unprofessional." },
    { Icon: AlertCircle, t: "Missed Bookings", d: "Conflicting calendars and forgotten reminders lead to ghosted sessions and lost revenue." },
    { Icon: XCircle, t: "Admin Overload", d: "Time spent on scheduling instead of the high-level service you actually provide." },
  ];
  return (
    <section className={`${sectionPad} overflow-hidden border-t border-hairline bg-canvas`}>
      <div className={container}>
        <div className="mb-16 max-w-3xl">
          <h2 className={`${h2} mb-6`}>
            Scheduling shouldn't feel like<br />
            <span className={headlineSerifGradient}>friction.</span>
          </h2>
          <p className={`${sub} leading-relaxed`}>
            Most businesses lose hours every week to manual booking and missed appointments. The back-and-forth isn't just annoying — it's expensive.
          </p>
        </div>

        <div className="mb-20 grid grid-cols-1 gap-6 md:grid-cols-3">
          {cards.map(({ Icon, t, d }) => (
            <div key={t} className="group rounded-lg border border-hairline bg-surface-1 p-8 transition-colors hover:border-red-500/30">
              <Icon className="mb-6 h-8 w-8 text-red-500/80 transition-transform group-hover:scale-105" />
              <h3 className="mb-3 font-display text-2xl font-semibold text-ink">{t}</h3>
              <p className="text-sm text-ink-muted">{d}</p>
            </div>
          ))}
        </div>

        <div className="relative overflow-hidden rounded-lg border border-hairline bg-surface-2 p-8 lg:p-12">
          <div className="grid grid-cols-12 items-center gap-8">
            <div className="col-span-12 space-y-6 lg:col-span-7">
              <h2 className={h2}>
                QUE brings <span className={headlineSerifGradient}>operational clarity</span> to your calendar.
              </h2>
              <p className={sub}>
                We've redesigned the booking workflow from the ground up. Clean interfaces, automated reminders, seamless sync — so you can focus on growth.
              </p>
              <div className="flex flex-wrap gap-3 font-mono">
                {["Automated Sync", "Frictionless Flow", "Zero Conflicts"].map((x) => (
                  <div key={x} className="flex items-center gap-2 rounded border border-que-primary/20 bg-que-primary/10 px-3 py-1.5 text-xs font-semibold text-que-primary">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {x}
                  </div>
                ))}
              </div>
            </div>
            <div className="col-span-12 lg:col-span-5">
              <div className="rotate-1 rounded-lg border border-hairline bg-surface-1 p-6 shadow-md transition-transform duration-300 hover:rotate-0">
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded bg-que-primary font-mono font-bold text-white">Q</div>
                  <div>
                    <div className="text-xs font-semibold text-ink">Next Success Co.</div>
                    <div className="font-mono text-[10px] text-ink-subtle">5 mins ago</div>
                  </div>
                </div>
                <div className="text-xs italic leading-relaxed text-ink-muted">
                  "Since switching to QUE, we've reduced no-shows by 60% and saved 10 hours of admin work weekly."
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- FEATURES --------------------------- */
function Features() {
  return (
    <section id="features" className={`${sectionPad} border-t border-hairline bg-canvas`}>
      <div className={container}>
        <div className="mx-auto mb-16 max-w-2xl text-center">
          <h2 className={`${h2} mb-6`}>
            Designed for<br />
            <span className={headlineSerifGradient}>serious</span> operations.
          </h2>
          <p className={sub}>
            Powerful features that feel simple. We've automated the complex parts of appointment-setting so you don't have to.
          </p>
        </div>

        <div className="grid auto-rows-[220px] grid-cols-12 gap-6">
          <div className="group relative col-span-12 row-span-2 overflow-hidden rounded-lg border border-hairline bg-surface-1 p-8 lg:col-span-8 lg:p-10">
            <div className="relative z-10 max-w-md space-y-4">
              <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-md bg-que-primary/10 text-que-primary">
                <Calendar className="h-6 w-6" />
              </div>
              <h3 className="font-display text-3xl font-semibold leading-tight text-ink lg:text-[40px]">
                Intuitive<br />Calendar Control
              </h3>
              <p className="text-sm leading-relaxed text-ink-muted">
                Manage team schedules with ease. Beautiful calendars that keep everyone in sync and ensure your business runs smoothly.
              </p>
            </div>
            <div className="absolute -bottom-20 -right-20 h-96 w-96 rounded-lg border border-hairline bg-surface-2 p-6 shadow-2xl transition-transform duration-500 group-hover:-translate-x-2 group-hover:-translate-y-2">
              <div className="mb-4 flex gap-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-32 flex-1 rounded border border-dashed border-que-primary/20 bg-que-primary/5" />
                ))}
              </div>
              <div className="mb-2 h-4 w-1/3 rounded-full border border-hairline bg-surface-1" />
              <div className="h-4 w-1/4 rounded-full border border-hairline bg-surface-1" />
            </div>
          </div>

          {[
            { Icon: Bell, t: "Smart Reminders", d: "Automated WhatsApp, SMS, and email alerts keep no-shows to a minimum.", bg: "bg-surface-2" },
            { Icon: BarChart3, t: "Deep Analytics", d: "Track conversions, lifetime value, and team utilization at a glance.", bg: "bg-surface-1" },
            { Icon: Shield, t: "Bank-Grade Security", d: "Encrypted at rest and in transit. Your client data stays yours.", bg: "bg-surface-1" },
            { Icon: Smartphone, t: "PWA & Mobile", d: "Install on any device. Your clients book from their pocket.", bg: "bg-surface-2" },
            { Icon: Zap, t: "Workflows", d: "Trigger custom automations when bookings, payments, or events happen.", bg: "bg-surface-1" },
          ].map(({ Icon, t, d, bg }) => (
            <div key={t} className={`flex flex-col justify-between rounded-lg border border-hairline ${bg} col-span-12 row-span-1 p-8 lg:col-span-4`}>
              <Icon className="h-7 w-7 text-que-primary" />
              <div>
                <h3 className="mb-1 text-base font-semibold text-ink">{t}</h3>
                <p className="text-xs leading-relaxed text-ink-muted">{d}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- WORKFLOW --------------------------- */
function Workflow() {
  const steps = [
    { n: "01", t: "Clients Choose a Time", d: "Your clients visit your branded booking page and pick a slot — no back-and-forth emails." },
    { n: "02", t: "Instant Confirmation", d: "The system secures the slot, updates your calendar, and handles payments on the spot." },
    { n: "03", t: "Automatic Reminders", d: "Friendly confirmations and reminders go out via email or WhatsApp so clients never forget." },
  ];
  return (
    <section id="workflow" className={`${sectionPad} relative overflow-hidden border-t border-hairline bg-canvas`}>
      <div className={container}>
        <div className="grid grid-cols-12 items-start gap-12">
          <div className="col-span-12 space-y-16 lg:col-span-5">
            <div className="space-y-6 lg:sticky lg:top-28">
              <h2 className={h2}>
                Effortless booking in<br />
                <span className={headlineSerifGradient}>three simple steps.</span>
              </h2>
              <p className={`${sub} max-w-md`}>
                We handle all the details in the background, making it incredibly easy for your clients to schedule time with you.
              </p>
            </div>
            <div className="space-y-16 pt-8">
              {steps.map((s) => (
                <div key={s.n} className="space-y-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-md bg-que-primary/10 font-mono text-sm font-semibold text-que-primary">
                    {s.n}
                  </div>
                  <h3 className="font-display text-2xl font-semibold text-ink">{s.t}</h3>
                  <p className="text-sm leading-relaxed text-ink-muted">{s.d}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="col-span-12 lg:col-span-7 lg:sticky lg:top-28">
            <div className="flex aspect-[4/5] flex-col overflow-hidden rounded-lg border border-hairline bg-surface-1/80 shadow-2xl backdrop-blur-xl lg:aspect-square">
              <div className="flex items-center justify-between border-b border-hairline bg-surface-2 p-4">
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-2.5 rounded-full bg-red-500/80" />
                  <div className="h-2.5 w-2.5 rounded-full bg-yellow-500/80" />
                  <div className="h-2.5 w-2.5 rounded-full bg-green-500/80" />
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">
                  <Server className="h-3.5 w-3.5 animate-pulse text-que-primary" />
                  Live Booking Stream
                </div>
              </div>
              <div className="flex flex-1 flex-col justify-center space-y-4 p-6 font-mono md:p-8">
                <TelemetryRow Icon={Cpu} tag="Client Booking" label="Consultation Session Requested" sub="Selected: Wed, May 20 @ 10:30 AM" tone="amber" spin />
                <div className="translate-x-4 lg:translate-x-8">
                  <TelemetryRow Icon={Send} tag="Confirmed" label="Calendar Updated & Confirmed" sub="Notification dispatched to client" tone="emerald" />
                </div>
                <TelemetryRow Icon={Database} tag="Reminder Sent" label="No-Show Protection Triggered" sub="Automated message delivered 24 hours prior" tone="primary" />
              </div>
              <div className="flex items-center justify-between border-t border-hairline bg-surface-2 p-4 font-mono text-[9px] text-ink-subtle">
                <div>Booking Status: <span className="font-semibold text-emerald-500">Connected</span></div>
                <div>Auto-Updates: <span className="text-ink">Synchronized</span></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function TelemetryRow({
  Icon, tag, label, sub, tone, spin,
}: {
  Icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  tag: string; label: string; sub: string;
  tone: "amber" | "emerald" | "primary"; spin?: boolean;
}) {
  const toneClasses = {
    amber: "bg-amber-500/10 text-amber-600",
    emerald: "bg-emerald-500/10 text-emerald-600",
    primary: "bg-que-primary/10 text-que-primary",
  }[tone];
  const iconColor = { amber: "text-amber-500", emerald: "text-emerald-500", primary: "text-que-primary" }[tone];
  return (
    <div className="group rounded-md border border-hairline bg-surface-1 p-4 shadow-sm transition-all duration-200 hover:border-que-primary hover:bg-surface-2">
      <div className="mb-2 flex items-center justify-between">
        <span className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${toneClasses}`}>{tag}</span>
        <span className="text-[10px] text-ink-subtle">ID • Live</span>
      </div>
      <div className="flex items-center gap-3">
        <Icon className={`h-5 w-5 ${iconColor} ${spin ? "animate-spin" : ""}`} style={spin ? { animationDuration: "3s" } : undefined} />
        <div className="flex-1">
          <div className="text-xs font-semibold text-ink">{label}</div>
          <div className="mt-0.5 text-[10px] text-ink-subtle">{sub}</div>
        </div>
      </div>
    </div>
  );
}

/* --------------------------- INTEGRATIONS ------------------------- */
function Integrations() {
  return (
    <section className={`${sectionPad} relative overflow-hidden border-y border-hairline bg-surface-1`}>
      <div className={container}>
        <div className="grid grid-cols-12 items-center gap-12">
          <div className="col-span-12 space-y-6 lg:col-span-5">
            <div className={eyebrow}>
              <Network className="h-3.5 w-3.5" />
              Seamless Connections
            </div>
            <h2 className={h2}>
              Connects with the tools you{" "}
              <span className={headlineSerifGradient}>already use.</span>
            </h2>
            <p className={`${sub} max-w-md`}>
              QUE integrates effortlessly with your favorite applications, keeping your schedule, calendar, payments, and messaging in perfect sync.
            </p>
            <div className="grid grid-cols-2 gap-6 pt-4">
              <div>
                <div className="font-mono text-xs font-semibold uppercase text-que-primary">Payments & Deposits</div>
                <div className="mt-1 text-xs text-ink-muted">Accept booking fees and secure payments via Stripe during reservation.</div>
              </div>
              <div>
                <div className="font-mono text-xs font-semibold uppercase text-que-primary">Bi-Directional Sync</div>
                <div className="mt-1 text-xs text-ink-muted">Automatically align your personal Google and Outlook calendars.</div>
              </div>
            </div>
          </div>

          <div className="col-span-12 lg:col-span-7">
            <div className="grid grid-cols-3 gap-4">
              {[
                "Google Calendar", "Outlook", "Stripe",
                "WhatsApp", "Zoom", "Slack",
                "Mailchimp", "Zapier", "Apple Calendar",
              ].map((n) => (
                <div key={n} className="flex aspect-square flex-col items-center justify-center gap-2 rounded-lg border border-hairline bg-surface-1 p-4 transition-colors hover:border-que-primary/40">
                  <div className="flex h-10 w-10 items-center justify-center rounded-md bg-que-primary/10 font-mono text-sm font-bold text-que-primary">
                    {n.charAt(0)}
                  </div>
                  <div className="text-center font-mono text-[10px] uppercase tracking-wider text-ink-muted">{n}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------- TESTIMONIALS ------------------------- */
function Testimonials() {
  const items = [
    { q: "QUE has completely transformed how we handle discovery calls. The automation is flawless.", n: "Sarah Jenkins", r: "CEO at ScaleUp", i: "SJ" },
    { q: "Finally, a scheduling tool that feels like a premium product rather than a utility.", n: "Marcus Thorne", r: "Founding Partner, Thorne & Co", i: "MT" },
    { q: "Reduced our no-show rate by 45% in the first month. The investment paid for itself in a week.", n: "Elena Rodriguez", r: "Operations Lead, Pulse Design", i: "ER" },
  ];
  return (
    <section className={`${sectionPad} overflow-hidden border-t border-hairline bg-canvas`}>
      <div className={container}>
        <div className="mb-16 flex flex-col items-end justify-between gap-8 md:flex-row">
          <div className="max-w-xl">
            <h2 className={`${h2} mb-4`}>
              Trusted by teams who value<br />
              <span className={headlineSerifGradient}>precision.</span>
            </h2>
            <p className={sub}>Join hundreds of service-based businesses scaling with clarity.</p>
          </div>
          <Quote className="hidden h-12 w-12 text-que-primary/10 md:block" />
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {items.map((t) => (
            <div key={t.n} className="group rounded-lg border border-hairline bg-surface-1 p-8 transition-all duration-300 hover:border-que-primary/30">
              <div className="mb-6">
                <div className="mb-4 flex gap-1">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-2.5 w-2.5 rounded-full bg-que-primary/20" />
                  ))}
                </div>
                <p className="text-sm italic leading-relaxed text-ink">"{t.q}"</p>
              </div>
              <div className="flex items-center gap-3 border-t border-hairline pt-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-md border border-que-primary/20 bg-que-primary/10 font-mono text-xs font-bold text-que-primary">
                  {t.i}
                </div>
                <div>
                  <div className="text-xs font-semibold text-ink">{t.n}</div>
                  <div className="font-mono text-[9px] font-semibold uppercase tracking-wider text-ink-subtle">{t.r}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- PRICING ---------------------------- */
function Pricing() {
  const standard = ["Unlimited Appointments", "Google/Outlook Sync", "Email Reminders", "Continuous Calendar Sync", "Standard Support"];
  const business = ["Everything in Pro", "Ultra-fast Booking Speed", "Instant Client Notifications", "Guaranteed Reliability", "24/7 Priority Support"];
  return (
    <section id="pricing" className={`${sectionPad} border-t border-hairline bg-canvas`}>
      <div className={`${container} mb-16 text-center`}>
        <h2 className={`${h2} mb-6`}>
          Simple, <span className={headlineSerifGradient}>transparent</span> pricing.
        </h2>
        <p className={`${sub} mx-auto max-w-2xl`}>
          Everything you need to scale your booking operations. No hidden fees, no complex tiers.
        </p>
      </div>

      <div className={`${container} mb-16`}>
        <div className="mx-auto grid max-w-5xl items-stretch gap-8 md:grid-cols-2">
          <PriceCard tier="Professional" desc="Perfect for independent teams and operations." price="$29" features={standard} primary={false} />
          <PriceCard tier="Business" desc="For teams requiring high-performance queue processing." price="$79" features={business} primary />
        </div>
      </div>

      <div className={container}>
        <div className="mx-auto max-w-5xl rounded-lg border border-hairline bg-surface-2 p-6 md:p-8">
          <div className="mb-6 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 animate-pulse text-que-primary" />
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-ink">Built for your Peace of Mind</span>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              { Icon: Database, t: "Complete Data Privacy", d: "Your customer database is fully protected and never shared." },
              { Icon: Clock, t: "Always On, Always Reliable", d: "Continuous uptime so clients can book any time, 365 days a year." },
              { Icon: Lock, t: "Encrypted End-to-End", d: "Bank-grade encryption protects every booking and payment." },
            ].map(({ Icon, t, d }) => (
              <div key={t} className="flex gap-3">
                <Icon className="mt-0.5 h-5 w-5 flex-shrink-0 text-que-primary" />
                <div>
                  <div className="text-xs font-semibold text-ink">{t}</div>
                  <div className="mt-1 text-[11px] leading-relaxed text-ink-muted">{d}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function PriceCard({ tier, desc, price, features, primary }: {
  tier: string; desc: string; price: string; features: string[]; primary: boolean;
}) {
  return (
    <div className={`relative flex flex-col justify-between overflow-hidden rounded-lg bg-surface-1 p-8 md:p-12 ${primary ? "border-2 border-que-primary" : "border border-hairline"}`}>
      {primary && (
        <div className="absolute right-4 top-4 rounded bg-que-primary px-2.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-white">
          Recommended
        </div>
      )}
      <div>
        <h3 className="mb-2 font-display text-2xl font-semibold text-ink">{tier}</h3>
        <p className="mb-8 text-sm text-ink-muted">{desc}</p>
        <div className="mb-8 flex items-baseline gap-2">
          <span className="font-display text-5xl font-semibold text-ink">{price}</span>
          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">/ month</span>
        </div>
        <ul className="mb-12 space-y-4">
          {features.map((f) => (
            <li key={f} className="flex items-center gap-3 text-sm text-ink-muted">
              <div className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full ${primary ? "bg-que-primary" : "bg-que-primary/10"}`}>
                <Check className={`h-3 w-3 ${primary ? "text-white" : "text-que-primary"}`} />
              </div>
              {f}
            </li>
          ))}
        </ul>
      </div>
      <Link to="/auth" className={`${primary ? btnPrimary : btnSecondary} w-full py-3`}>
        {primary ? <>Get Business Tier <ArrowRight className="h-4 w-4" /></> : "Start 14-Day Trial"}
      </Link>
    </div>
  );
}

/* ------------------------------ FAQ ------------------------------- */
function Faq() {
  const faqs = [
    { q: "How long does setup take?", a: "You can be up and running in less than 5 minutes. Connect your calendar, set your hours, and share your link." },
    { q: "Can I use QUE for my entire team?", a: "Yes. Our Business plan supports multi-team management with consolidated billing and team-wide availability rules." },
    { q: "Does it integrate with Google Calendar?", a: "Yes, native two-way sync with Google Calendar, Outlook, and iCal ensures zero double-bookings." },
    { q: "Can I customize the booking page?", a: "Yes. Add your brand colors, logo, and custom fields to match your business identity perfectly." },
  ];
  return (
    <section id="faqs" className={`${sectionPad} border-t border-hairline bg-canvas`}>
      <div className={`${container} grid gap-12 lg:grid-cols-12`}>
        <div className="space-y-6 lg:col-span-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-md border border-que-primary/20 bg-que-primary/10 text-que-primary">
            <HelpCircle className="h-5 w-5" />
          </div>
          <h2 className={h2}>
            Questions?<br />
            We've got <span className={headlineSerifGradient}>answers.</span>
          </h2>
          <p className={sub}>Can't find what you're looking for? Reach out to our support team and we'll get you sorted.</p>
        </div>
        <div className="space-y-4 lg:col-span-7">
          {faqs.map((f) => (
            <div key={f.q} className="rounded-lg border border-hairline bg-surface-1 p-6">
              <h4 className="mb-2 text-sm font-semibold tracking-tight text-ink">{f.q}</h4>
              <p className="text-xs leading-relaxed text-ink-muted">{f.a}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ CTA ------------------------------- */
function Cta() {
  return (
    <section className={`${sectionPad} border-t border-hairline bg-ink text-canvas`}>
      <div className={`${container} text-center`}>
        <h2 className="font-display text-4xl font-semibold leading-[1.1] tracking-[-0.02em] text-canvas md:text-5xl lg:text-[56px]">
          Ready for a <span className="italic text-que-primary">smarter</span> calendar?
        </h2>
        <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-canvas/70">
          Spin up your branded booking page and start taking appointments in minutes.
        </p>
        <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <Link to="/auth" className="inline-flex items-center justify-center gap-2 rounded-md bg-canvas px-5 py-3 text-sm font-medium text-ink transition-all hover:bg-que-primary hover:text-white active:scale-[0.98]">
            Start Free Trial <ArrowRight className="h-4 w-4" />
          </Link>
          <a href="#pricing" className="inline-flex items-center justify-center gap-2 rounded-md border border-canvas/20 px-5 py-3 text-sm font-medium text-canvas transition-all hover:bg-canvas/10">
            View pricing
          </a>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------- FOOTER ------------------------------ */
function Footer() {
  return (
    <footer className="border-t border-hairline bg-surface-1 py-12">
      <div className={`${container} grid grid-cols-2 gap-8 md:grid-cols-4`}>
        <div className="col-span-2 md:col-span-1">
          <div className="mb-3 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink font-bold text-canvas">Q</div>
            <span className="font-display text-xl font-semibold tracking-tight text-ink">QUE</span>
          </div>
          <p className="text-xs leading-relaxed text-ink-muted">
            Scheduling clarity for modern, service-based businesses.
          </p>
        </div>
        {[
          { h: "Product", l: ["Features", "Pricing", "Integrations", "Changelog"] },
          { h: "Company", l: ["About", "Blog", "Careers", "Contact"] },
          { h: "Legal", l: ["Privacy", "Terms", "Security", "DPA"] },
        ].map((col) => (
          <div key={col.h}>
            <div className="mb-4 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-subtle">{col.h}</div>
            <ul className="space-y-2">
              {col.l.map((x) => (
                <li key={x}>
                  <a href="#" className="text-xs text-ink-muted transition-colors hover:text-ink">{x}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className={`${container} mt-10 flex flex-col items-center justify-between gap-4 border-t border-hairline pt-6 text-xs text-ink-subtle md:flex-row`}>
        <div>© {new Date().getFullYear()} QUE. All rights reserved.</div>
        <div className="font-mono uppercase tracking-wider">Built for service businesses</div>
      </div>
    </footer>
  );
}
