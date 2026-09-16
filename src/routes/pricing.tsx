import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      ...publicMetaFor("/pricing", {
        keywords: keywordsFor("/pricing"),
        title: "Transparent Pricing for Growing Booking Businesses — QUE",
        description: "Simple, flat monthly rates starting at $29/mo with zero percentage take-rates or per-booking penalties. 14-day free trial on all plans.",
      }),
    ],
  }),
  component: PricingPage,
});

function PricingPage() {
  return (
    <div className="min-h-[100dvh] bg-[#F9FAFB] font-body text-[#374151] selection:bg-[#1877F2]/20 selection:text-[#0A0A0A]">
      <PublicSiteNav />
      <main id="que-main-content">
        {/* Hero */}
        <section className="pt-32 pb-16 lg:pt-40 lg:pb-24">
          <div className="section-container text-center">
            <h1 className="font-display text-display-md lg:text-display-lg font-bold text-[#0A0A0A] mb-6 animate-in fade-in slide-in-from-bottom-8 duration-500 text-balance">
              Simple pricing, no surprises
            </h1>
            <p className="text-body-md text-[#374151] max-w-2xl mx-auto mb-10 animate-in fade-in slide-in-from-bottom-8 duration-500 delay-100 text-pretty">
              Stop paying per-booking fees or getting penalized for growing. We charge a flat monthly rate for your entire floor.
            </p>
            <div className="flex flex-col sm:flex-row justify-center items-center gap-4 animate-in fade-in slide-in-from-bottom-8 duration-500 delay-200">
               <span className="flex items-center gap-2 text-sm text-[#0A0A0A] font-bold"><Check className="w-4 h-4 text-[#10B981]" /> No per-booking fees</span>
               <span className="hidden sm:inline text-[#E5E7EB]">·</span>
               <span className="flex items-center gap-2 text-sm text-[#0A0A0A] font-bold"><Check className="w-4 h-4 text-[#10B981]" /> Cancel anytime</span>
               <span className="hidden sm:inline text-[#E5E7EB]">·</span>
               <span className="flex items-center gap-2 text-sm text-[#0A0A0A] font-bold"><Check className="w-4 h-4 text-[#10B981]" /> 14-day free trial</span>
            </div>
          </div>
        </section>


        {/* Plans */}
        <section className="pb-24">
          <div className="section-container">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Solo Plan */}
              <div className="card-base flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">Solo</h3>
                  <p className="text-[#374151] mb-6 min-h-[48px]">For independent professionals just starting out.</p>
                  <div className="mb-6">
                    <span className="font-data text-display-md font-bold text-[#0A0A0A] tabular-nums">$29</span>
                    <span className="text-[#6B7280]">/mo</span>
                  </div>
                  <Link to="/auth" search={{ mode: "signup" }} className="btn-secondary w-full text-center mb-8">Start Free Trial</Link>
                  <ul className="space-y-4 mb-8">
                    <li className="flex items-start gap-3"><Check className="w-5 h-5 text-[#1877F2] shrink-0 mt-0.5" /><span className="text-[#374151]">1 Calendar Sync</span></li>
                    <li className="flex items-start gap-3"><Check className="w-5 h-5 text-[#1877F2] shrink-0 mt-0.5" /><span className="text-[#374151]">Stripe Payments</span></li>
                    <li className="flex items-start gap-3"><Check className="w-5 h-5 text-[#1877F2] shrink-0 mt-0.5" /><span className="text-[#374151]">Standard Booking Page</span></li>
                  </ul>
                </div>
              </div>

              {/* Floor Plan */}
              <div className="card-calm flex flex-col justify-between relative shadow-md scale-100 md:scale-105 z-10">
                <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                   <span className="badge-calm shadow-sm bg-white">Most Popular</span>
                </div>
                <div>
                  <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">Floor</h3>
                  <p className="text-[#374151] mb-6 min-h-[48px]">For growing teams managing a busy floor.</p>
                  <div className="mb-6">
                    <span className="font-data text-display-md font-bold text-[#0A0A0A] tabular-nums">$79</span>
                    <span className="text-[#6B7280]">/mo</span>
                  </div>
                  <Link to="/auth" search={{ mode: "signup" }} className="btn-primary w-full text-center mb-8">Start Free Trial</Link>
                  <ul className="space-y-4 mb-8">
                    <li className="flex items-start gap-3"><Check className="w-5 h-5 text-[#1877F2] shrink-0 mt-0.5" /><span className="text-[#0A0A0A] font-bold">Everything in Solo, plus:</span></li>
                    <li className="flex items-start gap-3"><Check className="w-5 h-5 text-[#1877F2] shrink-0 mt-0.5" /><span className="text-[#374151]">Unlimited Staff Accounts</span></li>
                    <li className="flex items-start gap-3"><Check className="w-5 h-5 text-[#1877F2] shrink-0 mt-0.5" /><span className="text-[#374151]">Automated SMS Reminders</span></li>
                    <li className="flex items-start gap-3"><Check className="w-5 h-5 text-[#1877F2] shrink-0 mt-0.5" /><span className="text-[#374151]">Role-Based Access</span></li>
                    <li className="flex items-start gap-3"><Check className="w-5 h-5 text-[#1877F2] shrink-0 mt-0.5" /><span className="text-[#374151]">Custom Page Builder</span></li>
                  </ul>
                </div>
              </div>

              {/* Multi-Location Plan */}
              <div className="card-base flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-title-lg font-bold text-[#0A0A0A] mb-2">Multi-Location</h3>
                  <p className="text-[#374151] mb-6 min-h-[48px]">For enterprises managing multiple storefronts.</p>
                  <div className="mb-6">
                    <span className="font-data text-display-md font-bold text-[#0A0A0A] tabular-nums">$199</span>
                    <span className="text-[#6B7280]">/mo</span>
                  </div>
                  <Link to="/auth" search={{ mode: "signup" }} className="btn-secondary w-full text-center mb-8">Start Free Trial</Link>
                  <ul className="space-y-4 mb-8">
                    <li className="flex items-start gap-3"><Check className="w-5 h-5 text-[#1877F2] shrink-0 mt-0.5" /><span className="text-[#0A0A0A] font-bold">Everything in Floor, plus:</span></li>
                    <li className="flex items-start gap-3"><Check className="w-5 h-5 text-[#1877F2] shrink-0 mt-0.5" /><span className="text-[#374151]">Multi-Storefront Support</span></li>
                    <li className="flex items-start gap-3"><Check className="w-5 h-5 text-[#1877F2] shrink-0 mt-0.5" /><span className="text-[#374151]">Advanced Analytics</span></li>
                    <li className="flex items-start gap-3"><Check className="w-5 h-5 text-[#1877F2] shrink-0 mt-0.5" /><span className="text-[#374151]">API Access & Webhooks</span></li>
                    <li className="flex items-start gap-3"><Check className="w-5 h-5 text-[#1877F2] shrink-0 mt-0.5" /><span className="text-[#374151]">Priority Support</span></li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Comparison */}
        <section className="section-padding bg-white">
          <div className="section-container">
            <h2 className="font-display text-display-md font-bold text-[#0A0A0A] mb-12 text-center">Compare features</h2>
            <div className="overflow-x-auto pb-8">
              <table className="w-full text-left border-collapse min-w-[800px]">
                <thead>
                  <tr className="border-b border-[#E5E7EB]">
                    <th className="py-4 px-6 font-display text-title-md font-bold text-[#0A0A0A] w-1/3">Feature</th>
                    <th className="py-4 px-6 font-display text-title-md font-bold text-[#0A0A0A] text-center w-1/5">Solo</th>
                    <th className="py-4 px-6 font-display text-title-md font-bold text-[#0A0A0A] text-center w-1/5 bg-[#FFF5F6] rounded-t-[8px]">Floor</th>
                    <th className="py-4 px-6 font-display text-title-md font-bold text-[#0A0A0A] text-center w-1/5">Multi-Location</th>
                  </tr>
                </thead>
                <tbody className="text-body-md text-[#374151]">
                  <tr className="border-b border-[#F3F4F6]">
                    <td className="py-4 px-6">Calendar Sync</td>
                    <td className="py-4 px-6 text-center">1 account</td>
                    <td className="py-4 px-6 text-center bg-[#FFF5F6]">Unlimited</td>
                    <td className="py-4 px-6 text-center">Unlimited</td>
                  </tr>
                  <tr className="border-b border-[#F3F4F6]">
                    <td className="py-4 px-6">Staff Accounts</td>
                    <td className="py-4 px-6 text-center text-[#6B7280]">—</td>
                    <td className="py-4 px-6 text-center bg-[#FFF5F6]">Unlimited</td>
                    <td className="py-4 px-6 text-center">Unlimited</td>
                  </tr>
                  <tr className="border-b border-[#F3F4F6]">
                    <td className="py-4 px-6">Automated SMS</td>
                    <td className="py-4 px-6 text-center text-[#6B7280]">—</td>
                    <td className="py-4 px-6 text-center bg-[#FFF5F6]"><Check className="w-5 h-5 text-[#1877F2] mx-auto" /></td>
                    <td className="py-4 px-6 text-center"><Check className="w-5 h-5 text-[#1877F2] mx-auto" /></td>
                  </tr>
                  <tr className="border-b border-[#F3F4F6]">
                    <td className="py-4 px-6">Custom Builder</td>
                    <td className="py-4 px-6 text-center text-[#6B7280]">—</td>
                    <td className="py-4 px-6 text-center bg-[#FFF5F6]"><Check className="w-5 h-5 text-[#1877F2] mx-auto" /></td>
                    <td className="py-4 px-6 text-center"><Check className="w-5 h-5 text-[#1877F2] mx-auto" /></td>
                  </tr>
                  <tr>
                    <td className="py-4 px-6">API & Webhooks</td>
                    <td className="py-4 px-6 text-center text-[#6B7280]">—</td>
                    <td className="py-4 px-6 text-center bg-[#FFF5F6] text-[#6B7280]">—</td>
                    <td className="py-4 px-6 text-center"><Check className="w-5 h-5 text-[#1877F2] mx-auto" /></td>
                  </tr>
                  <tr>
                    <td className="py-0 px-6"></td>
                    <td className="py-0 px-6"></td>
                    <td className="py-4 bg-[#FFF5F6] rounded-b-[8px]"></td>
                    <td className="py-0 px-6"></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="section-padding bg-[#F9FAFB]">
          <div className="section-container max-w-[800px]">
            <div className="mb-12 text-center">
              <h2 className="font-display text-display-md font-bold text-[#0A0A0A] mb-4">
                Pricing FAQ
              </h2>
            </div>

            <div className="space-y-4">
              {[
                {q: "How does the 14-day free trial work?", a: "You get full access to the Floor plan for 14 days. No credit card required to start. If you choose not to upgrade, your account will be paused until you're ready."},
                {q: "Are there any per-booking or hidden fees?", a: "Absolutely not. QUE charges a flat monthly fee. If you use Stripe for payments, you will pay their standard processing fees directly to them."},
                {q: "Can I cancel my subscription anytime?", a: "Yes, QUE is a month-to-month service. There are no long-term contracts or cancellation fees."},
                {q: "Do you offer refunds?", a: "We don't offer refunds for partial months, but you can cancel anytime to prevent future billing."}
              ].map((faq, i) => (
                <details key={i} className="group border border-[#E5E7EB] bg-white rounded-[8px] overflow-hidden">
                  <summary className="flex justify-between items-center font-bold text-[#0A0A0A] cursor-pointer p-6 list-none hover:bg-[#F9FAFB]">
                    {faq.q}
                    <span className="transition group-open:rotate-180">
                       ↓
                    </span>
                  </summary>
                  <div className="p-6 pt-0 text-[#374151]">
                    {faq.a}
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="section-padding bg-white border-t border-[#E5E7EB]">
          <div className="section-container text-center">
            <h2 className="font-display text-display-md font-bold text-[#0A0A0A] mb-6">
              Start your free trial today
            </h2>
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
