with open("src/routes/pricing.module.css", "w") as f:
    f.write("/* Pricing page specific styles using Tailwind */\n")

with open("src/routes/pricing.tsx", "w") as f:
    new_pricing_code = """import { createFileRoute } from "@tanstack/react-router";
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

        {/* CONTENT_ANCHOR */}
      </main>
      <QueSiteFooter />
    </div>
  );
}
"""
    f.write(new_pricing_code)

print("pricing.tsx recreated with Shell and Hero.")
