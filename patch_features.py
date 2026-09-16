with open("src/routes/features.module.css", "w") as f:
    f.write("/* Features page specific styles using Tailwind */\n")

with open("src/routes/features.tsx", "w") as f:
    new_features_code = """import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: publicMetaFor("/features", {
        keywords: keywordsFor("/features"),
      title: "Features — Floor Management, Calendar & Deposits — QUE",
      description: "Everything your business needs to eliminate no-shows, stop double-bookings, and automate client intake, deposits, and SMS reminders in one unified floor view.",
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
            <h1 className="font-display text-display-md lg:text-display-lg font-bold text-[#0A0A0A] mb-6 animate-in fade-in slide-in-from-bottom-8 duration-500 text-balance max-w-4xl mx-auto">
              Everything your appointment floor needs
            </h1>
            <p className="text-body-md text-[#374151] max-w-2xl mx-auto mb-10 animate-in fade-in slide-in-from-bottom-8 duration-500 delay-100 text-pretty">
              A unified toolkit to manage schedules, collect payments, and automate client communications without jumping between apps.
            </p>
            <div className="flex justify-center gap-4 animate-in fade-in slide-in-from-bottom-8 duration-500 delay-200">
              <Link to="/auth" search={{ mode: "signup" }} className="btn-primary">
                Start Free Trial
              </Link>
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
    f.write(new_features_code)

print("features.tsx recreated with Shell and Hero.")
