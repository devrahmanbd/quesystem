import { createFileRoute } from "@tanstack/react-router";
import * as React from "react";
import { motion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { TenantHomeInline, WildcardUnknown } from "@/components/tenant-host-render";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import {
  buildOrganizationJsonLd,
  buildProductJsonLd,
  buildFaqJsonLd,
  resolveCanonicalBase,
} from "@/lib/public-seo";

export const Route = createFileRoute("/")({
  head: () => {
    // Generate JSON-LD SSR-only
    let structuredData: Record<string, unknown>[] = [];
    if (typeof window === "undefined") {
      try {
        const canonicalUrl = resolveCanonicalBase().url;
        structuredData = [
          buildOrganizationJsonLd(canonicalUrl),
          buildProductJsonLd(canonicalUrl),
          buildFaqJsonLd(canonicalUrl),
        ];
      } catch (e) {
        // Fallback if no canonical
      }
    }

    return {
      meta: publicMetaFor("/", {
        keywords: keywordsFor("/"),
        title: "QUE — The Operating Layer for Appointment Businesses",
        description:
          "Stop no-shows. Fill every treatment room. The unified floor management and booking platform for studios, salons, and clinics.",
      }),
      scripts: structuredData.map((data, index) => ({
        type: "application/ld+json",
        children: JSON.stringify(data),
        key: `json-ld-${index}`,
      })),
    };
  },
  component: HomeRoute,
});

function HomeRoute() {
  const host = typeof window !== "undefined" ? window.location.host : "";
  const isPlatform =
    host.includes("que.qubickle.com") || host.includes("localhost:") || host.includes("127.0.0.1:");

  if (!isPlatform) {
    return <TenantHomeInline />;
  }

  return (
    <div className="min-h-[100dvh] bg-[#FFFFFF] font-body text-[#374151] selection:bg-[#1877F2]/20 selection:text-[#0A0A0A]">
      <PublicSiteNav />
      <main id="que-main-content">
        {/* Hero Section */}
        <section className="section-padding section-container pt-32 lg:pt-40">
          <div className="grid grid-cols-1 items-center gap-16 lg:grid-cols-2">
            <div className="flex flex-col space-y-8 animate-in fade-in slide-in-from-bottom-8 duration-500 fill-mode-both">
              <div className="space-y-6">
                <h1 className="font-display text-display-md lg:text-display-lg font-bold leading-tight text-[#0A0A0A] text-balance">
                  Stop no-shows. Fill every treatment room.
                </h1>
                <p className="text-body-md text-[#374151] text-pretty max-w-xl leading-relaxed">
                  The unified floor management and booking platform for studios, salons, and clinics
                  that care about their craft.
                </p>
              </div>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <Link to="/auth" search={{ mode: "signup" }} className="btn-primary">
                  Start Free Trial
                </Link>
                <Link to="/contact" className="btn-secondary">
                  View Demo
                </Link>
              </div>
            </div>

            {/* Hero Visual - Split layout right side */}
            <div className="relative aspect-square lg:aspect-[4/3] w-full overflow-hidden rounded-[12px] border border-[#E5E7EB] bg-[#F9FAFB] shadow-sm animate-in fade-in slide-in-from-bottom-8 duration-500 delay-100 fill-mode-both">
              <div className="absolute inset-0 flex items-center justify-center p-8">
                {/* Mockup representation */}
                <div className="w-full max-w-md space-y-4 rounded-[12px] bg-white p-6 shadow-md border border-[#E5E7EB]">
                  <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-4">
                    <div className="h-4 w-24 rounded bg-[#E5E7EB]" />
                    <div className="badge-calm">2 New</div>
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 rounded-lg bg-[#F9FAFB] p-3">
                      <div className="h-10 w-10 rounded-full bg-[#1877F2]/10" />
                      <div>
                        <div className="h-3 w-32 rounded bg-[#0A0A0A] mb-1" />
                        <div className="h-3 w-20 rounded bg-[#6B7280]" />
                      </div>
                    </div>
                    <div className="flex items-center gap-3 rounded-lg bg-[#F9FAFB] p-3">
                      <div className="h-10 w-10 rounded-full bg-[#1877F2]/10" />
                      <div>
                        <div className="h-3 w-24 rounded bg-[#0A0A0A] mb-1" />
                        <div className="h-3 w-16 rounded bg-[#6B7280]" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Social Proof Bar */}
        <section className="border-y border-[#E5E7EB] bg-[#F9FAFB] py-12">
          <div className="section-container">
            <p className="mb-8 text-center text-sm font-semibold uppercase tracking-wider text-[#6B7280]">
              Trusted by leading appointment businesses
            </p>
            <div className="flex flex-wrap items-center justify-center gap-12 opacity-70 grayscale transition-all duration-300 hover:grayscale-0">
              {/* Dummy Logos */}
              <div className="h-8 w-24 bg-[#E5E7EB] rounded" />
              <div className="h-8 w-32 bg-[#E5E7EB] rounded" />
              <div className="h-8 w-20 bg-[#E5E7EB] rounded" />
              <div className="h-8 w-28 bg-[#E5E7EB] rounded" />
            </div>
          </div>
        </section>

        {/* Problem Statement */}
        <section className="section-padding bg-white">
          <div className="section-container">
            <div className="mx-auto max-w-2xl text-center mb-16">
              <h2 className="font-display text-display-md font-bold text-[#0A0A0A] text-balance">
                Stop no-shows. Fill every treatment room.
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="card-calm text-center">
                <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-sm text-[#E11D48]">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </div>
                <h3 className="font-body text-title-md font-bold text-[#0A0A0A] mb-3">
                  Missed Appointments
                </h3>
                <p className="text-body-md text-[#374151]">
                  No-shows cost you thousands. We collect deposits and send automated reminders to
                  guarantee attendance.
                </p>
              </div>
              <div className="card-base text-center">
                <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-full bg-[#F9FAFB] shadow-sm text-[#1877F2]">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                </div>
                <h3 className="font-body text-title-md font-bold text-[#0A0A0A] mb-3">
                  Double Bookings
                </h3>
                <p className="text-body-md text-[#374151]">
                  Say goodbye to calendar conflicts. Real-time sync ensures your floor is perfectly
                  scheduled.
                </p>
              </div>
              <div className="card-base text-center">
                <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-full bg-[#F9FAFB] shadow-sm text-[#1877F2]">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
                    />
                  </svg>
                </div>
                <h3 className="font-body text-title-md font-bold text-[#0A0A0A] mb-3">
                  Admin Chaos
                </h3>
                <p className="text-body-md text-[#374151]">
                  Stop playing phone tag. Let clients self-book 24/7 while you focus on delivering
                  great service.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="section-padding bg-[#F9FAFB]">
          <div className="section-container">
            <div className="mx-auto max-w-2xl text-center mb-16">
              <h2 className="font-display text-display-md font-bold text-[#0A0A0A] text-balance">
                From setup to fully booked in minutes
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="relative">
                <div className="mb-6 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#1877F2] text-white font-bold text-lg">
                  1
                </div>
                <h3 className="font-body text-title-md font-bold text-[#0A0A0A] mb-3">
                  Setup Services
                </h3>
                <p className="text-body-md text-[#374151]">
                  Define your treatments, staff schedules, and deposit rules in our page builder.
                </p>
                <div className="hidden md:block absolute top-5 left-14 right-4 h-[2px] bg-[#E5E7EB]" />
              </div>
              <div className="relative">
                <div className="mb-6 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#1877F2] text-white font-bold text-lg">
                  2
                </div>
                <h3 className="font-body text-title-md font-bold text-[#0A0A0A] mb-3">
                  Sync Calendars
                </h3>
                <p className="text-body-md text-[#374151]">
                  Connect Google or Outlook. We automatically block out busy time across all staff.
                </p>
                <div className="hidden md:block absolute top-5 left-14 right-4 h-[2px] bg-[#E5E7EB]" />
              </div>
              <div className="relative">
                <div className="mb-6 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#1877F2] text-white font-bold text-lg">
                  3
                </div>
                <h3 className="font-body text-title-md font-bold text-[#0A0A0A] mb-3">
                  Grow Revenue
                </h3>
                <p className="text-body-md text-[#374151]">
                  Embed your booking page and watch your calendar fill up with committed clients.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Features Grid */}
        <section className="section-padding bg-white">
          <div className="section-container">
            <div className="mb-16">
              <h2 className="font-display text-display-md font-bold text-[#0A0A0A] text-balance mb-4">
                Everything your floor needs
              </h2>
              <p className="text-body-md text-[#374151] max-w-2xl">
                A complete toolkit to manage schedules, payments, and client communications without
                jumping between five different apps.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* Large Feature */}
              <div className="md:col-span-8 rounded-[12px] bg-[#F9FAFB] border border-[#E5E7EB] p-8 overflow-hidden relative min-h-[400px]">
                <div className="relative z-10 w-full md:w-1/2 mb-8">
                  <div className="badge-neutral mb-4">Unified Calendar</div>
                  <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">
                    See your entire floor at a glance
                  </h3>
                  <p className="text-[#374151]">
                    Color-coded statuses, drag-and-drop rescheduling, and instant gap-filling. Your
                    front desk will love it.
                  </p>
                </div>
                {/* Mock screenshot */}
                <div className="absolute right-[-10%] bottom-[-10%] w-[70%] h-[80%] bg-white rounded-tl-[12px] shadow-lg border border-[#E5E7EB] p-4 flex flex-col gap-2 opacity-90">
                  <div className="flex gap-2 mb-2">
                    <div className="w-1/4 h-8 bg-[#F9FAFB] rounded" />
                    <div className="w-3/4 h-8 bg-[#F9FAFB] rounded" />
                  </div>
                  <div className="flex-1 bg-[#1877F2]/10 rounded border-l-4 border-[#1877F2] p-2">
                    <div className="w-20 h-3 bg-[#0A0A0A] rounded mb-2" />
                    <div className="w-16 h-2 bg-[#6B7280] rounded" />
                  </div>
                  <div className="flex-1 bg-white rounded border border-[#E5E7EB] p-2 opacity-50" />
                </div>
              </div>

              {/* Smaller Feature 1 */}
              <div className="md:col-span-4 rounded-[12px] bg-[#FFF5F6] border border-[#FFE4E8] p-8 flex flex-col justify-between">
                <div>
                  <div className="badge-calm mb-4">Payments</div>
                  <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">
                    Upfront Deposits
                  </h3>
                  <p className="text-[#374151]">
                    Require card on file or partial deposits to secure high-value time slots.
                  </p>
                </div>
                <div className="mt-8 bg-white p-4 rounded-[8px] shadow-sm border border-[#FFE4E8]">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-[#0A0A0A]">$50.00</span>
                    <span className="text-xs text-[#6B7280]">Deposit Required</span>
                  </div>
                </div>
              </div>

              {/* Smaller Feature 2 */}
              <div className="md:col-span-4 rounded-[12px] bg-white border border-[#E5E7EB] p-8">
                <div className="badge-neutral mb-4">Automations</div>
                <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">
                  Smart Reminders
                </h3>
                <p className="text-[#374151] mb-6">
                  SMS and email sequences that reduce no-shows by up to 80%.
                </p>
                <div className="space-y-2">
                  <div className="h-8 bg-[#F9FAFB] rounded flex items-center px-3">
                    <div className="h-2 w-24 bg-[#1877F2] rounded" />
                  </div>
                  <div className="h-8 bg-[#F9FAFB] rounded flex items-center px-3 opacity-70">
                    <div className="h-2 w-32 bg-[#10B981] rounded" />
                  </div>
                </div>
              </div>

              {/* Smaller Feature 3 */}
              <div className="md:col-span-4 rounded-[12px] bg-white border border-[#E5E7EB] p-8">
                <div className="badge-neutral mb-4">Builder</div>
                <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">
                  Custom Pages
                </h3>
                <p className="text-[#374151]">
                  Build beautiful, on-brand booking pages without writing code.
                </p>
              </div>

              {/* Smaller Feature 4 */}
              <div className="md:col-span-4 rounded-[12px] bg-white border border-[#E5E7EB] p-8">
                <div className="badge-neutral mb-4">Staff</div>
                <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">
                  Role Permissions
                </h3>
                <p className="text-[#374151]">
                  Control who sees what. Keep financial data private to owners.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Roles */}
        <section className="section-padding bg-[#0A0A0A] text-white">
          <div className="section-container">
            <div className="mb-16 md:text-center mx-auto max-w-2xl">
              <h2 className="font-display text-display-md font-bold text-white mb-4">
                One platform. Three perfect views.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-[#171717] rounded-[12px] p-8 border border-white/10">
                <h3 className="font-display text-title-lg font-bold text-white mb-4">For Owners</h3>
                <ul className="space-y-4">
                  <li className="flex items-start gap-3">
                    <span className="text-[#1877F2] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Complete floor visibility</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-[#1877F2] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Revenue and payout tracking</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-[#1877F2] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Staff schedule controls</span>
                  </li>
                </ul>
              </div>
              <div className="bg-[#171717] rounded-[12px] p-8 border border-white/10">
                <h3 className="font-display text-title-lg font-bold text-white mb-4">For Staff</h3>
                <ul className="space-y-4">
                  <li className="flex items-start gap-3">
                    <span className="text-[#10B981] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Personal calendar view</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-[#10B981] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Client intake notes</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-[#10B981] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Block personal time</span>
                  </li>
                </ul>
              </div>
              <div className="bg-[#171717] rounded-[12px] p-8 border border-white/10">
                <h3 className="font-display text-title-lg font-bold text-white mb-4">
                  For Clients
                </h3>
                <ul className="space-y-4">
                  <li className="flex items-start gap-3">
                    <span className="text-[#E11D48] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Easy self-booking</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-[#E11D48] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Secure payment portal</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="text-[#E11D48] font-bold">✓</span>
                    <span className="text-[#9CA3AF]">Automated SMS reminders</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Teaser */}
        <section className="section-padding bg-[#F9FAFB]">
          <div className="section-container">
            <div className="mx-auto max-w-2xl text-center mb-16">
              <h2 className="font-display text-display-md font-bold text-[#0A0A0A] text-balance mb-4">
                Simple, predictable pricing
              </h2>
              <p className="text-body-md text-[#374151]">
                No per-booking fees. No hidden limits. Just one flat monthly rate for your entire
                team.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="card-base flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">Solo</h3>
                  <p className="text-[#374151] mb-6 min-h-[48px]">
                    For independent professionals just starting out.
                  </p>
                  <div className="mb-6">
                    <span className="font-data text-3xl font-bold text-[#0A0A0A]">$29</span>
                    <span className="text-[#6B7280]">/mo</span>
                  </div>
                </div>
                <Link to="/pricing" className="btn-secondary w-full text-center">
                  See Plan
                </Link>
              </div>
              <div className="card-calm flex flex-col justify-between relative shadow-md scale-100 md:scale-105 z-10">
                <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                  <span className="badge-calm shadow-sm bg-white">Most Popular</span>
                </div>
                <div>
                  <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">
                    Floor
                  </h3>
                  <p className="text-[#374151] mb-6 min-h-[48px]">
                    For growing teams managing a busy floor.
                  </p>
                  <div className="mb-6">
                    <span className="font-data text-3xl font-bold text-[#0A0A0A]">$79</span>
                    <span className="text-[#6B7280]">/mo</span>
                  </div>
                </div>
                <Link to="/pricing" className="btn-primary w-full text-center">
                  See Plan
                </Link>
              </div>
              <div className="card-base flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">
                    Multi-Location
                  </h3>
                  <p className="text-[#374151] mb-6 min-h-[48px]">
                    For enterprises managing multiple storefronts.
                  </p>
                  <div className="mb-6">
                    <span className="font-data text-3xl font-bold text-[#0A0A0A]">$199</span>
                    <span className="text-[#6B7280]">/mo</span>
                  </div>
                </div>
                <Link to="/pricing" className="btn-secondary w-full text-center">
                  See Plan
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Testimonials */}
        <section className="section-padding bg-white">
          <div className="section-container">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="p-8 rounded-[12px] bg-[#F9FAFB] border border-[#E5E7EB]">
                <div className="flex gap-1 mb-4 text-[#F59E0B]">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <span key={i}>★</span>
                  ))}
                </div>
                <p className="text-[#374151] mb-6 text-lg">
                  "We stopped playing phone tag entirely. The automation handles 90% of our
                  scheduling flow now."
                </p>
                <div>
                  <p className="font-bold text-[#0A0A0A]">Sarah J.</p>
                  <p className="text-sm text-[#6B7280]">Owner, Glow Medspa</p>
                </div>
              </div>
              <div className="p-8 rounded-[12px] bg-[#FFF5F6] border border-[#FFE4E8]">
                <div className="flex gap-1 mb-4 text-[#F59E0B]">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <span key={i}>★</span>
                  ))}
                </div>
                <p className="text-[#374151] mb-6 text-lg">
                  "The ability to collect deposits upfront practically eliminated our no-shows
                  overnight."
                </p>
                <div>
                  <p className="font-bold text-[#0A0A0A]">Michael T.</p>
                  <p className="text-sm text-[#6B7280]">Director, Elite Salons</p>
                </div>
              </div>
              <div className="p-8 rounded-[12px] bg-[#F9FAFB] border border-[#E5E7EB]">
                <div className="flex gap-1 mb-4 text-[#F59E0B]">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <span key={i}>★</span>
                  ))}
                </div>
                <p className="text-[#374151] mb-6 text-lg">
                  "Moving from Acuity to QUE was seamless. Our booking page looks professional and
                  on-brand."
                </p>
                <div>
                  <p className="font-bold text-[#0A0A0A]">Elena R.</p>
                  <p className="text-sm text-[#6B7280]">Independent Specialist</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="section-padding bg-[#F9FAFB]">
          <div className="section-container max-w-[800px]">
            <div className="mb-12 text-center">
              <h2 className="font-display text-display-md font-bold text-[#0A0A0A] mb-4">
                Straight Answers
              </h2>
            </div>

            <div className="space-y-4">
              {[
                {
                  q: "Can I migrate my existing appointments?",
                  a: "Yes. Our support team can assist you in importing appointments and client records from Calendly, Acuity, and others.",
                },
                {
                  q: "Are there per-booking fees?",
                  a: "No. You pay a flat monthly rate. The only additional costs are standard Stripe processing fees if you collect payments.",
                },
                {
                  q: "Can my staff have their own logins?",
                  a: "Yes. All plans except Solo include staff accounts with granular role-based permissions.",
                },
              ].map((faq, i) => (
                <details
                  key={i}
                  className="group border border-[#E5E7EB] bg-white rounded-[8px] overflow-hidden"
                >
                  <summary className="flex justify-between items-center font-bold text-[#0A0A0A] cursor-pointer p-6 list-none hover:bg-[#F9FAFB]">
                    {faq.q}
                    <span className="transition group-open:rotate-180">↓</span>
                  </summary>
                  <div className="p-6 pt-0 text-[#374151]">{faq.a}</div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="section-padding bg-[#FFF5F6] border-y border-[#FFE4E8]">
          <div className="section-container text-center">
            <h2 className="font-display text-display-md font-bold text-[#0A0A0A] mb-6">
              Ready to take back your time?
            </h2>
            <p className="text-[#374151] mb-8 text-lg max-w-xl mx-auto">
              Join the hundreds of appointment businesses that have simplified their floor with QUE.
            </p>
            <div className="flex flex-col sm:flex-row justify-center items-center gap-4">
              <Link to="/auth" search={{ mode: "signup" }} className="btn-primary">
                Start 14-Day Free Trial
              </Link>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}
