import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: publicMetaFor("/features", {
      keywords: keywordsFor("/features"),
      title: "Features — Floor Management, Calendar & Deposits — QUE",
      description:
        "Everything your business needs to eliminate no-shows, stop double-bookings, and automate client intake, deposits, and SMS reminders in one unified floor view.",
    }),
  }),
  component: FeaturesPage,
});

function FeaturesPage() {
  return (
    <div className="min-h-[100dvh] bg-[#FFFFFF] font-body text-[#374151] selection:bg-[#1877F2]/20 selection:text-[#0A0A0A]">
      <PublicSiteNav />
      <main id="que-main-content">
        {/* Hero */}
        <section className="pt-32 pb-16 lg:pt-40 lg:pb-24 border-b border-[#E5E7EB] bg-[#F9FAFB]">
          <div className="section-container text-center">
            <motion.h1
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="font-display text-[40px] md:text-[64px] font-bold text-[#0A0A0A] mb-6 text-balance leading-[1.1] tracking-[-0.02em] max-w-4xl mx-auto"
            >
              Everything your appointment floor needs
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="text-[16px] md:text-[18px] text-[#374151] max-w-2xl mx-auto mb-10 text-pretty leading-relaxed"
            >
              A unified toolkit to manage schedules, collect payments, and automate client
              communications without jumping between apps.
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="flex justify-center gap-4"
            >
              <Link to="/auth" search={{ mode: "signup" }} className="btn-primary">
                Start Free Trial
              </Link>
            </motion.div>
          </div>
        </section>

        {/* Categories */}
        <section className="section-padding">
          <div className="section-container">
            {/* Booking */}
            <div className="mb-24">
              <div className="flex items-center gap-4 mb-8">
                <div className="h-px bg-[#E5E7EB] flex-1" />
                <h2 className="font-display text-title-lg font-bold text-[#0A0A0A] uppercase tracking-wider">
                  Booking & Scheduling
                </h2>
                <div className="h-px bg-[#E5E7EB] flex-1" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="card-base">
                  <h3 className="font-bold text-title-md text-[#0A0A0A] mb-2">Real-Time Sync</h3>
                  <p className="text-[#374151] mb-6">
                    Two-way sync with Google Calendar, Outlook, and Apple Calendar to prevent
                    double-bookings.
                  </p>
                  <div className="h-32 bg-[#F9FAFB] rounded-[8px] border border-[#E5E7EB] flex items-center justify-center p-4">
                    <div className="flex gap-2 w-full">
                      <div className="bg-white border border-[#E5E7EB] h-16 flex-1 rounded shadow-sm" />
                      <div className="bg-[#1877F2]/10 border border-[#1877F2]/20 h-20 flex-1 rounded shadow-sm" />
                      <div className="bg-white border border-[#E5E7EB] h-12 flex-1 rounded shadow-sm" />
                    </div>
                  </div>
                </div>
                <div className="card-base">
                  <h3 className="font-bold text-title-md text-[#0A0A0A] mb-2">Buffer Times</h3>
                  <p className="text-[#374151] mb-6">
                    Automatically add padding before or after appointments for setup and cleanup.
                  </p>
                  <div className="h-32 bg-[#F9FAFB] rounded-[8px] border border-[#E5E7EB] flex items-center justify-center p-4">
                    <div className="w-full h-12 flex bg-white rounded border border-[#E5E7EB] shadow-sm overflow-hidden">
                      <div className="w-1/4 h-full bg-[#FFE4E8]" />
                      <div className="w-1/2 h-full bg-[#1877F2]/10 flex items-center justify-center">
                        <span className="text-xs font-bold text-[#1877F2]">60 min</span>
                      </div>
                      <div className="w-1/4 h-full bg-[#FFE4E8]" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Payments */}
            <div className="mb-24">
              <div className="flex items-center gap-4 mb-8">
                <div className="h-px bg-[#E5E7EB] flex-1" />
                <h2 className="font-display text-title-lg font-bold text-[#0A0A0A] uppercase tracking-wider">
                  Payments
                </h2>
                <div className="h-px bg-[#E5E7EB] flex-1" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                <div className="card-base text-center">
                  <div className="w-12 h-12 mx-auto bg-[#FFF5F6] rounded-full flex items-center justify-center mb-4 text-[#E11D48]">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      ></path>
                    </svg>
                  </div>
                  <h3 className="font-bold text-title-md text-[#0A0A0A] mb-2">Upfront Deposits</h3>
                  <p className="text-[#374151]">
                    Require a flat fee or percentage deposit to secure an appointment slot.
                  </p>
                </div>
                <div className="card-base text-center">
                  <div className="w-12 h-12 mx-auto bg-[#F9FAFB] rounded-full flex items-center justify-center mb-4 text-[#1877F2]">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"
                      ></path>
                    </svg>
                  </div>
                  <h3 className="font-bold text-title-md text-[#0A0A0A] mb-2">Card on File</h3>
                  <p className="text-[#374151]">
                    Securely capture card details via Stripe for easy checkout and cancellation
                    fees.
                  </p>
                </div>
                <div className="card-base text-center">
                  <div className="w-12 h-12 mx-auto bg-[#F9FAFB] rounded-full flex items-center justify-center mb-4 text-[#1877F2]">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
                      ></path>
                    </svg>
                  </div>
                  <h3 className="font-bold text-title-md text-[#0A0A0A] mb-2">Invoicing</h3>
                  <p className="text-[#374151]">
                    Send professional invoices with payment links directly from the dashboard.
                  </p>
                </div>
              </div>
            </div>

            {/* Content */}
            <div>
              <div className="flex items-center gap-4 mb-8">
                <div className="h-px bg-[#E5E7EB] flex-1" />
                <h2 className="font-display text-title-lg font-bold text-[#0A0A0A] uppercase tracking-wider">
                  Content & SEO
                </h2>
                <div className="h-px bg-[#E5E7EB] flex-1" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="card-base">
                  <h3 className="font-bold text-title-md text-[#0A0A0A] mb-2">
                    Custom Page Builder
                  </h3>
                  <p className="text-[#374151] mb-6">
                    Build beautiful, branded booking pages and landing pages without writing code.
                    Fully responsive out of the box.
                  </p>
                </div>
                <div className="card-base">
                  <h3 className="font-bold text-title-md text-[#0A0A0A] mb-2">Built-in CMS</h3>
                  <p className="text-[#374151] mb-6">
                    Publish blog posts, service menus, and staff profiles that automatically
                    generate the right SEO tags for Google.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Integrations Grid */}
        <section className="section-padding bg-[#F9FAFB] border-y border-[#E5E7EB]">
          <div className="section-container text-center">
            <h2 className="font-display text-display-md font-bold text-[#0A0A0A] mb-4">
              Plays well with others
            </h2>
            <p className="text-[#374151] max-w-xl mx-auto mb-12">
              Connect QUE to the tools you already use.
            </p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto">
              {["Stripe", "Google Calendar", "Outlook", "Zoom", "Google Meet", "Google Meet"].map(
                (name) => (
                  <div
                    key={name}
                    className="bg-white border border-[#E5E7EB] rounded-[12px] p-6 flex flex-col items-center justify-center gap-3 shadow-sm hover:shadow-md transition-shadow"
                  >
                    <div className="w-10 h-10 bg-[#F3F4F6] rounded-full flex items-center justify-center text-[#6B7280] font-bold text-xl">
                      {name[0]}
                    </div>
                    <span className="font-bold text-sm text-[#0A0A0A]">{name}</span>
                  </div>
                ),
              )}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="section-padding bg-white">
          <div className="section-container text-center">
            <h2 className="font-display text-display-md font-bold text-[#0A0A0A] mb-6">
              Start building with QUE
            </h2>
            <div className="flex justify-center gap-4">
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
