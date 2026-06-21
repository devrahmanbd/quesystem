import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  Calendar,
  ArrowRight,
  Check,
  Clock,
  Users,
  Zap,
  MessageCircle,
  CreditCard,
  Shield,
  Sparkles,
  BarChart3,
  Globe,
  ChevronDown,
} from "lucide-react";
import { SiteNav } from "@/components/site-nav";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "QUBICKLE — The Unified Business Ecosystem" },
      {
        name: "description",
        content:
          "QUE: A premium, unified collection of features designed to eliminate operational friction and scale your service-based business.",
      },
      { property: "og:title", content: "QUBICKLE — The Unified Business Ecosystem" },
      {
        property: "og:description",
        content:
          "Smart calendar routing, automated WhatsApp alerts, custom branding, and analytics for service-based businesses.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground antialiased">
      <SiteNav />
      <main>
        <Hero />
        <TrustStrip />
        <Problem />
        <Features />
        <Workflow />
        <Integrations />
        <Testimonials />
        <Faq />
        <Pricing />
        <Cta />
      </main>
      <Footer />
    </div>
  );
}

/* ----------------------------- HERO ----------------------------- */

function Hero() {
  const days = [
    { id: "Mon", date: "18" },
    { id: "Tue", date: "19" },
    { id: "Wed", date: "20" },
    { id: "Thu", date: "21" },
    { id: "Fri", date: "22" },
  ];
  const slotsByDay: Record<string, { time: string; status: "available" | "booked" }[]> = {
    Mon: [
      { time: "09:00 AM", status: "available" },
      { time: "11:00 AM", status: "booked" },
      { time: "02:30 PM", status: "available" },
    ],
    Tue: [
      { time: "10:00 AM", status: "available" },
      { time: "01:30 PM", status: "available" },
      { time: "04:00 PM", status: "booked" },
    ],
    Wed: [
      { time: "09:30 AM", status: "booked" },
      { time: "12:00 PM", status: "available" },
      { time: "03:00 PM", status: "available" },
    ],
    Thu: [
      { time: "11:30 AM", status: "available" },
      { time: "02:00 PM", status: "available" },
      { time: "05:00 PM", status: "booked" },
    ],
    Fri: [
      { time: "09:00 AM", status: "available" },
      { time: "10:30 AM", status: "available" },
      { time: "01:00 PM", status: "available" },
    ],
  };

  const [selectedDay, setSelectedDay] = useState("Wed");
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "processing" | "success">("idle");

  const slots = slotsByDay[selectedDay];

  const allocate = () => {
    if (!selectedSlot) return;
    setStatus("processing");
    setTimeout(() => setStatus("success"), 900);
  };

  return (
    <section className="relative overflow-hidden pt-32 pb-24 md:pt-40">
      <div className="container-editorial">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div className="space-y-8">
            <div className="inline-flex items-center gap-2 rounded-md border border-signature-coral/20 bg-signature-coral/10 px-3 py-1 text-xs font-semibold text-signature-coral">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-signature-coral opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-signature-coral" />
              </span>
              Campaign Launch 2026
            </div>
            <h1 className="font-display text-5xl leading-[1.02] tracking-tight md:text-6xl lg:text-7xl">
              Scheduling clarity for{" "}
              <span className="italic text-signature-coral">modern business.</span>
            </h1>
            <p className="max-w-lg text-lg text-muted-foreground">
              QUE orchestrates your bookings, client payments, and automated reminders in one
              beautiful place. A unified workspace built for busy service professionals.
            </p>
            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-5 py-3 text-sm font-medium text-primary-foreground transition hover:opacity-90"
              >
                Start Free Trial <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#features"
                className="inline-flex items-center justify-center gap-2 rounded-md border border-border bg-card px-5 py-3 text-sm font-medium text-foreground hover:bg-accent"
              >
                Watch How It Works
              </a>
            </div>
          </div>

          {/* Interactive scheduler mockup */}
          <div className="relative">
            <div className="relative z-10 mx-auto max-w-md overflow-hidden rounded-xl border border-border bg-card p-6 shadow-2xl md:max-w-none md:p-8">
              <div className="mb-6 flex items-center justify-between border-b border-border pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-md bg-signature-coral/10">
                    <Calendar className="h-5 w-5 text-signature-coral" />
                  </div>
                  <div>
                    <div className="font-display text-base font-semibold">Client Booking Calendar</div>
                    <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      Smart Booking Live
                    </div>
                  </div>
                </div>
              </div>

              <div className="mb-6">
                <div className="mb-3 font-display text-xs font-semibold text-muted-foreground">
                  Select an Available Day
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {days.map((d) => (
                    <button
                      key={d.id}
                      onClick={() => {
                        setSelectedDay(d.id);
                        setSelectedSlot(null);
                        setStatus("idle");
                      }}
                      className={`rounded-md border px-2 py-3 text-center transition ${
                        selectedDay === d.id
                          ? "border-signature-coral bg-signature-coral/10 text-signature-coral"
                          : "border-border bg-muted/40 text-foreground hover:bg-accent"
                      }`}
                    >
                      <div className="text-[10px] font-semibold uppercase">{d.id}</div>
                      <div className="font-display text-lg">{d.date}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-6">
                <div className="mb-3 font-display text-xs font-semibold text-muted-foreground">
                  Pick a time slot
                </div>
                <div className="space-y-2">
                  {slots.map((s) => {
                    const isSelected = selectedSlot === s.time;
                    const disabled = s.status === "booked";
                    return (
                      <button
                        key={s.time}
                        disabled={disabled}
                        onClick={() => setSelectedSlot(s.time)}
                        className={`flex w-full items-center justify-between rounded-md border px-3 py-2.5 text-sm transition ${
                          disabled
                            ? "cursor-not-allowed border-border bg-muted/40 text-muted-foreground line-through"
                            : isSelected
                              ? "border-signature-coral bg-signature-coral text-white"
                              : "border-border bg-card hover:bg-accent"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Clock className="h-3.5 w-3.5" /> {s.time}
                        </span>
                        <span className="text-[10px] font-mono uppercase">
                          {disabled ? "Booked" : isSelected ? "Selected" : "Open"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                onClick={allocate}
                disabled={!selectedSlot || status !== "idle"}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-primary py-3 text-sm font-medium text-primary-foreground transition disabled:opacity-50"
              >
                {status === "success" ? (
                  <>
                    <Check className="h-4 w-4" /> Booking confirmed
                  </>
                ) : status === "processing" ? (
                  "Allocating slot…"
                ) : (
                  <>
                    Confirm appointment <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
            <div className="absolute -inset-8 -z-10 rounded-3xl bg-gradient-to-tr from-signature-coral/10 via-transparent to-primary/10 blur-2xl" />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- TRUST STRIP ----------------------------- */

function TrustStrip() {
  const brands = ["Acme Studio", "Northwind", "Lumen Clinic", "Atlas Spa", "Beacon Salon", "Forge & Co"];
  return (
    <section className="border-y border-border bg-muted/40 py-12">
      <div className="container-editorial">
        <p className="mb-6 text-center text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          Trusted by 4,000+ service businesses worldwide
        </p>
        <div className="flex flex-wrap items-center justify-center gap-x-12 gap-y-4 text-base font-display text-muted-foreground">
          {brands.map((b) => (
            <span key={b} className="opacity-70 hover:opacity-100 transition">
              {b}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- PROBLEM ----------------------------- */

function Problem() {
  const items = [
    {
      icon: Clock,
      title: "Lost hours to manual scheduling",
      body: "Phone tag, double-bookings, and spreadsheets eat into billable time every single day.",
    },
    {
      icon: MessageCircle,
      title: "No-shows from forgotten appointments",
      body: "Without automated reminders, even your best clients ghost the booking.",
    },
    {
      icon: CreditCard,
      title: "Payments that fall through the cracks",
      body: "Chasing invoices after the fact kills cashflow — and the client relationship.",
    },
  ];
  return (
    <section className="py-24">
      <div className="container-editorial">
        <div className="mx-auto mb-16 max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
            The problem
          </p>
          <h2 className="mt-4 font-display text-4xl md:text-5xl">
            Operations friction is the silent tax on every service business.
          </h2>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {items.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-xl border border-border bg-card p-8">
              <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-md bg-signature-coral/10 text-signature-coral">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="font-display text-xl">{title}</h3>
              <p className="mt-3 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- FEATURES ----------------------------- */

function Features() {
  const features = [
    {
      icon: Calendar,
      title: "Smart calendar routing",
      body: "Auto-assign bookings to the right staff member by service, location, and load.",
    },
    {
      icon: MessageCircle,
      title: "WhatsApp & SMS alerts",
      body: "Reminders, confirmations, and rebookings — sent on the channels your clients use.",
    },
    {
      icon: Sparkles,
      title: "Custom branded profile",
      body: "An editorial public page at /u/your-slug with services, staff, gallery, and booking.",
    },
    {
      icon: BarChart3,
      title: "Analytics that matter",
      body: "Track revenue per service, staff utilisation, and no-show rates from one dashboard.",
    },
    {
      icon: Shield,
      title: "Role-based dashboards",
      body: "Owner, staff, and super-admin views with row-level security baked in.",
    },
    {
      icon: Globe,
      title: "Multi-tenant by design",
      body: "Custom slugs, subdomains, and your own domain — each tenant fully isolated.",
    },
  ];
  return (
    <section id="features" className="border-t border-border py-24">
      <div className="container-editorial">
        <div className="mx-auto mb-16 max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
            Features
          </p>
          <h2 className="mt-4 font-display text-4xl md:text-5xl">
            A bento ecosystem for service operations.
          </h2>
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, body }) => (
            <div key={title} className="group rounded-xl border border-border bg-card p-8 transition hover:border-signature-coral/40">
              <Icon className="mb-4 h-6 w-6 text-signature-coral" />
              <h3 className="font-display text-xl">{title}</h3>
              <p className="mt-3 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- WORKFLOW ----------------------------- */

function Workflow() {
  const steps = [
    {
      n: "01",
      title: "Claim your slug",
      body: "Sign up, pick a unique handle, and your public booking page is live.",
    },
    {
      n: "02",
      title: "Add services & staff",
      body: "Define what you offer, who delivers it, and your availability windows.",
    },
    {
      n: "03",
      title: "Share & get booked",
      body: "Drop your link in bios, posts, and DMs. Clients book in seconds.",
    },
    {
      n: "04",
      title: "Get paid & follow up",
      body: "Collect deposits, send reminders, and turn one-offs into regulars.",
    },
  ];
  return (
    <section className="bg-muted/30 py-24">
      <div className="container-editorial">
        <div className="mx-auto mb-16 max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
            Workflow
          </p>
          <h2 className="mt-4 font-display text-4xl md:text-5xl">From sign-up to first booking in minutes.</h2>
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {steps.map((s) => (
            <div key={s.n} className="rounded-xl border border-border bg-card p-8">
              <div className="font-mono text-xs font-semibold tracking-wider text-signature-coral">{s.n}</div>
              <h3 className="mt-3 font-display text-xl">{s.title}</h3>
              <p className="mt-3 text-sm text-muted-foreground">{s.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- INTEGRATIONS ----------------------------- */

function Integrations() {
  const tags = [
    "Google Calendar",
    "WhatsApp Business",
    "Stripe",
    "Zoom",
    "Twilio",
    "Mailgun",
    "Slack",
    "Zapier",
    "Webhooks",
  ];
  return (
    <section className="py-24">
      <div className="container-editorial">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
            Integrations
          </p>
          <h2 className="mt-4 font-display text-4xl md:text-5xl">Plug into the tools you already trust.</h2>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {tags.map((t) => (
            <span
              key={t}
              className="rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground"
            >
              {t}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- TESTIMONIALS ----------------------------- */

function Testimonials() {
  const items = [
    {
      quote:
        "We cut no-shows by 60% in the first month. The reminder flow alone paid for the year.",
      who: "Maya R., Studio Owner",
    },
    {
      quote: "Finally a booking tool that doesn't look like a 2012 SaaS dashboard. Our brand feels intact.",
      who: "Daniel K., Clinic Director",
    },
    {
      quote: "Onboarded a 12-person salon in a single afternoon. The role system is exactly right.",
      who: "Priya S., Operations Lead",
    },
  ];
  return (
    <section className="border-t border-border bg-muted/30 py-24">
      <div className="container-editorial">
        <div className="mx-auto mb-16 max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
            What customers say
          </p>
          <h2 className="mt-4 font-display text-4xl md:text-5xl">Loved by operators who hate operations.</h2>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {items.map((t) => (
            <figure key={t.who} className="rounded-xl border border-border bg-card p-8">
              <blockquote className="font-display text-lg leading-snug">"{t.quote}"</blockquote>
              <figcaption className="mt-6 text-xs font-semibold uppercase tracking-[0.15em] text-muted-foreground">
                {t.who}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- FAQ ----------------------------- */

function Faq() {
  const faqs = [
    {
      q: "Do I need a credit card to start?",
      a: "No. You can claim your slug and publish your public page for free.",
    },
    {
      q: "Can I use my own domain?",
      a: "Yes — both subdomains and full custom domains are supported on paid plans.",
    },
    {
      q: "How does staff billing work?",
      a: "Plans are priced by active staff seats. You can add or remove seats anytime.",
    },
    {
      q: "Is my data exportable?",
      a: "Always. Bookings, clients, and revenue reports export to CSV in one click.",
    },
  ];
  return (
    <section className="py-24">
      <div className="container-editorial max-w-3xl">
        <div className="mb-12 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">FAQ</p>
          <h2 className="mt-4 font-display text-4xl md:text-5xl">Questions, answered.</h2>
        </div>
        <div className="divide-y divide-border rounded-xl border border-border bg-card">
          {faqs.map((f) => (
            <details key={f.q} className="group p-6">
              <summary className="flex cursor-pointer list-none items-center justify-between font-display text-lg">
                {f.q}
                <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-sm text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- PRICING ----------------------------- */

function Pricing() {
  const plans = [
    {
      name: "Starter",
      price: "$0",
      period: "/forever",
      tagline: "For solo operators getting started.",
      features: ["1 staff seat", "Public profile", "Unlimited bookings", "Email reminders"],
      cta: "Start free",
      featured: false,
    },
    {
      name: "Studio",
      price: "$29",
      period: "/mo",
      tagline: "For teams that need automation.",
      features: ["Up to 10 staff", "WhatsApp reminders", "Custom domain", "Payments & deposits", "Analytics"],
      cta: "Start trial",
      featured: true,
    },
    {
      name: "Scale",
      price: "Custom",
      period: "",
      tagline: "For multi-location and franchises.",
      features: ["Unlimited staff", "SSO + roles", "Priority support", "SLA + dedicated CSM"],
      cta: "Talk to sales",
      featured: false,
    },
  ];
  return (
    <section id="pricing" className="border-t border-border py-24">
      <div className="container-editorial">
        <div className="mx-auto mb-16 max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">Pricing</p>
          <h2 className="mt-4 font-display text-4xl md:text-5xl">Simple, seat-based pricing.</h2>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {plans.map((p) => (
            <div
              key={p.name}
              className={`rounded-xl border p-8 ${
                p.featured
                  ? "border-signature-coral bg-card shadow-xl shadow-signature-coral/10"
                  : "border-border bg-card"
              }`}
            >
              <h3 className="font-display text-2xl">{p.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{p.tagline}</p>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="font-display text-5xl">{p.price}</span>
                <span className="text-sm text-muted-foreground">{p.period}</span>
              </div>
              <ul className="mt-6 space-y-2 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-signature-coral" /> {f}
                  </li>
                ))}
              </ul>
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className={`mt-8 inline-flex w-full items-center justify-center rounded-md px-5 py-3 text-sm font-medium transition ${
                  p.featured
                    ? "bg-signature-coral text-white hover:opacity-90"
                    : "bg-primary text-primary-foreground hover:opacity-90"
                }`}
              >
                {p.cta}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- CTA ----------------------------- */

function Cta() {
  return (
    <section className="bg-signature-coral text-white">
      <div className="container-editorial py-24">
        <div className="grid items-center gap-8 md:grid-cols-[1fr_auto]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/80">Get started</p>
            <h2 className="mt-4 max-w-2xl font-display text-4xl md:text-5xl">
              Your profile, on your terms.
            </h2>
            <p className="mt-3 max-w-xl text-white/90">
              Claim a slug, publish your services, and share your link the same day.
            </p>
          </div>
          <Link
            to="/auth"
            search={{ mode: "signup" }}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-white px-6 py-3 text-sm font-medium text-signature-coral hover:bg-white/90"
          >
            Create free account <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- FOOTER ----------------------------- */

function Footer() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="container-editorial py-16">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary font-bold text-primary-foreground">
                Q
              </div>
              <span className="font-display text-xl">QUE</span>
            </div>
            <p className="mt-4 max-w-sm text-sm text-muted-foreground">
              QUE is the unified business ecosystem for service-based brands. Editorial design,
              serious operations.
            </p>
          </div>
          <div>
            <h4 className="font-display text-sm font-semibold">Product</h4>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li><a href="#features" className="hover:text-foreground">Features</a></li>
              <li><a href="#pricing" className="hover:text-foreground">Pricing</a></li>
              <li><Link to="/auth" search={{ mode: "signup" }} className="hover:text-foreground">Sign up</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-display text-sm font-semibold">Company</h4>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li><a href="#" className="hover:text-foreground">About</a></li>
              <li><a href="#" className="hover:text-foreground">Contact</a></li>
              <li><a href="#" className="hover:text-foreground">Privacy</a></li>
            </ul>
          </div>
        </div>
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-border pt-6 text-xs text-muted-foreground md:flex-row">
          <p>© {new Date().getFullYear()} QUE — built on Lovable.</p>
          <p className="font-mono uppercase tracking-wider">v1.0 · Quietly Editorial</p>
        </div>
      </div>
    </footer>
  );
}
