import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";

export const Route = createFileRoute("/why-que")({
  head: () => ({
    meta: publicMetaFor("/why-que", {
      keywords: keywordsFor("/why-que"),
      title: "Why QUE — Stop Losing Hours to Scheduling Chaos",
      description:
        "The cost of fragmented calendars: no-shows, double-booked rooms, and endless phone tag. Discover how unified floor management transforms your bottom line.",
    }),
  }),
  component: WhyQuePage,
});

function WhyQuePage() {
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
              Why teams switch to QUE
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="text-[16px] md:text-[18px] text-[#374151] max-w-2xl mx-auto mb-10 text-pretty leading-relaxed"
            >
              Generic booking links aren't enough when you're managing a physical location, staff
              schedules, and complex treatments.
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="flex justify-center gap-4"
            >
              <Link to="/auth" search={{ mode: "signup" }} className="btn-primary">
                Switch in under 10 minutes
              </Link>
            </motion.div>
          </div>
        </section>

        {/* Comparison Table */}
        <section className="section-padding bg-white">
          <div className="section-container">
            <h2 className="font-display text-display-md font-bold text-[#0A0A0A] mb-12 text-center">
              QUE vs The Rest
            </h2>
            <div className="overflow-x-auto pb-8">
              <table className="w-full text-left border-collapse min-w-[800px]">
                <thead>
                  <tr className="border-b border-[#E5E7EB]">
                    <th className="py-4 px-6 font-display text-title-md font-bold text-[#0A0A0A] w-1/3">
                      Capability
                    </th>
                    <th className="py-4 px-6 font-display text-title-md font-bold text-[#0A0A0A] text-center w-1/5 bg-[#F9FAFB] rounded-t-[8px]">
                      QUE
                    </th>
                    <th className="py-4 px-6 font-display text-title-md font-bold text-[#0A0A0A] text-center w-1/5">
                      Calendly
                    </th>
                    <th className="py-4 px-6 font-display text-title-md font-bold text-[#0A0A0A] text-center w-1/5">
                      Acuity
                    </th>
                  </tr>
                </thead>
                <tbody className="text-body-md text-[#374151]">
                  <tr className="border-b border-[#F3F4F6]">
                    <td className="py-4 px-6">Unified Floor View</td>
                    <td className="py-4 px-6 text-center bg-[#F9FAFB] font-bold text-[#10B981]">
                      Native
                    </td>
                    <td className="py-4 px-6 text-center text-[#6B7280]">Workaround</td>
                    <td className="py-4 px-6 text-center text-[#6B7280]">Basic</td>
                  </tr>
                  <tr className="border-b border-[#F3F4F6]">
                    <td className="py-4 px-6">Deposit Collection</td>
                    <td className="py-4 px-6 text-center bg-[#F9FAFB] font-bold text-[#10B981]">
                      Yes
                    </td>
                    <td className="py-4 px-6 text-center text-[#6B7280]">Via Stripe only</td>
                    <td className="py-4 px-6 text-center font-bold text-[#10B981]">Yes</td>
                  </tr>
                  <tr className="border-b border-[#F3F4F6]">
                    <td className="py-4 px-6">Custom Page Builder</td>
                    <td className="py-4 px-6 text-center bg-[#F9FAFB] font-bold text-[#10B981]">
                      Native
                    </td>
                    <td className="py-4 px-6 text-center text-[#E11D48]">No</td>
                    <td className="py-4 px-6 text-center text-[#E11D48]">No</td>
                  </tr>
                  <tr className="border-b border-[#F3F4F6]">
                    <td className="py-4 px-6">Role-Based Access</td>
                    <td className="py-4 px-6 text-center bg-[#F9FAFB] font-bold text-[#10B981]">
                      Granular
                    </td>
                    <td className="py-4 px-6 text-center text-[#6B7280]">Teams only</td>
                    <td className="py-4 px-6 text-center text-[#6B7280]">Basic</td>
                  </tr>
                  <tr>
                    <td className="py-0 px-6"></td>
                    <td className="py-4 bg-[#F9FAFB] rounded-b-[8px]"></td>
                    <td className="py-0 px-6"></td>
                    <td className="py-0 px-6"></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Deep Dives */}
        <section className="section-padding bg-[#F9FAFB]">
          <div className="section-container space-y-24">
            {/* Deep Dive 1 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <div className="order-2 lg:order-1 relative h-[300px] md:h-[400px] w-full rounded-[12px] bg-white border border-[#E5E7EB] shadow-sm flex items-center justify-center p-8">
                <div className="w-full max-w-sm rounded-[8px] border border-[#E5E7EB] shadow-md p-6 bg-white space-y-4">
                  <div className="flex justify-between items-center">
                    <div className="h-4 w-32 bg-[#0A0A0A] rounded" />
                    <div className="badge-calm text-xs">Required</div>
                  </div>
                  <div className="h-10 bg-[#F9FAFB] rounded border border-[#E5E7EB] flex items-center px-3">
                    <div className="h-3 w-40 bg-[#6B7280] rounded" />
                  </div>
                  <div className="h-10 bg-[#1877F2] rounded flex items-center justify-center">
                    <div className="h-3 w-32 bg-white rounded" />
                  </div>
                </div>
              </div>
              <div className="order-1 lg:order-2">
                <h2 className="font-display text-title-lg lg:text-display-md font-bold text-[#0A0A0A] mb-4">
                  End no-shows with upfront deposits
                </h2>
                <p className="text-body-md text-[#374151] mb-6">
                  Stop losing revenue to empty chairs. QUE makes it easy to require a flat fee or
                  percentage deposit at the time of booking, drastically reducing your no-show rate.
                </p>
                <ul className="space-y-3">
                  <li className="flex gap-2 text-[#374151]">
                    <span className="text-[#10B981] font-bold">✓</span> Secure payments via Stripe
                  </li>
                  <li className="flex gap-2 text-[#374151]">
                    <span className="text-[#10B981] font-bold">✓</span> Automatic refunds on
                    cancellation (optional)
                  </li>
                  <li className="flex gap-2 text-[#374151]">
                    <span className="text-[#10B981] font-bold">✓</span> Keep a card on file for
                    no-show fees
                  </li>
                </ul>
              </div>
            </div>

            {/* Deep Dive 2 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <div>
                <h2 className="font-display text-title-lg lg:text-display-md font-bold text-[#0A0A0A] mb-4">
                  Manage multiple locations from one login
                </h2>
                <p className="text-body-md text-[#374151] mb-6">
                  Running more than one storefront shouldn't mean logging into multiple accounts.
                  See your entire operation, compare performance, and manage staff schedules from a
                  single dashboard.
                </p>
                <ul className="space-y-3">
                  <li className="flex gap-2 text-[#374151]">
                    <span className="text-[#10B981] font-bold">✓</span> Centralized reporting
                  </li>
                  <li className="flex gap-2 text-[#374151]">
                    <span className="text-[#10B981] font-bold">✓</span> Staff floating across
                    locations
                  </li>
                  <li className="flex gap-2 text-[#374151]">
                    <span className="text-[#10B981] font-bold">✓</span> Unified customer database
                  </li>
                </ul>
              </div>
              <div className="relative h-[300px] md:h-[400px] w-full rounded-[12px] bg-white border border-[#E5E7EB] shadow-sm flex flex-col p-6">
                <div className="flex gap-2 mb-4 border-b border-[#E5E7EB] pb-2">
                  <div className="px-3 py-1 bg-[#F9FAFB] rounded text-xs font-bold text-[#0A0A0A]">
                    Downtown
                  </div>
                  <div className="px-3 py-1 bg-white border border-[#E5E7EB] rounded text-xs text-[#6B7280]">
                    Westside
                  </div>
                </div>
                <div className="flex-1 bg-[#F9FAFB] rounded flex flex-col gap-2 p-4">
                  <div className="h-8 bg-white rounded shadow-sm border border-[#E5E7EB]" />
                  <div className="h-8 bg-white rounded shadow-sm border border-[#E5E7EB]" />
                  <div className="h-8 bg-white rounded shadow-sm border border-[#E5E7EB]" />
                </div>
              </div>
            </div>

            {/* Deep Dive 3 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <div className="order-2 lg:order-1 relative h-[300px] md:h-[400px] w-full rounded-[12px] bg-white border border-[#E5E7EB] shadow-sm flex p-6">
                <div className="w-1/3 border-r border-[#E5E7EB] pr-4 flex flex-col gap-2">
                  <div className="h-6 w-full bg-[#1877F2]/10 rounded" />
                  <div className="h-6 w-full bg-[#F9FAFB] rounded" />
                  <div className="h-6 w-full bg-[#F9FAFB] rounded" />
                </div>
                <div className="w-2/3 pl-4 flex flex-col gap-4">
                  <div className="h-32 bg-[#F9FAFB] rounded border border-[#E5E7EB] flex items-center justify-center">
                    <span className="text-xs text-[#6B7280]">Drag & Drop Blocks</span>
                  </div>
                  <div className="h-8 bg-[#1877F2] rounded w-32" />
                </div>
              </div>
              <div className="order-1 lg:order-2">
                <h2 className="font-display text-title-lg lg:text-display-md font-bold text-[#0A0A0A] mb-4">
                  A booking page that actually looks like your brand
                </h2>
                <p className="text-body-md text-[#374151] mb-6">
                  Stop sending clients to generic third-party links. Use our built-in page builder
                  to create a booking experience that matches your website's aesthetic perfectly.
                </p>
                <ul className="space-y-3">
                  <li className="flex gap-2 text-[#374151]">
                    <span className="text-[#10B981] font-bold">✓</span> Custom colors and fonts
                  </li>
                  <li className="flex gap-2 text-[#374151]">
                    <span className="text-[#10B981] font-bold">✓</span> Zero coding required
                  </li>
                  <li className="flex gap-2 text-[#374151]">
                    <span className="text-[#10B981] font-bold">✓</span> Host on your own custom
                    domain
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}
