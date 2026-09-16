with open("src/routes/why-que.module.css", "w") as f:
    f.write("/* Why QUE page specific styles using Tailwind */\n")

with open("src/routes/why-que.tsx", "w") as f:
    new_why_code = """import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";

export const Route = createFileRoute("/why-que")({
  head: () => ({
    meta: publicMetaFor("/why-que", {
        keywords: keywordsFor("/why-que"),
      title: "Why QUE — Stop Losing Hours to Scheduling Chaos",
      description: "The cost of fragmented calendars: no-shows, double-booked rooms, and endless phone tag. Discover how unified floor management transforms your bottom line.",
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
            <h1 className="font-display text-display-md lg:text-display-lg font-bold text-[#0A0A0A] mb-6 animate-in fade-in slide-in-from-bottom-8 duration-500 text-balance max-w-4xl mx-auto">
              Why teams switch to QUE
            </h1>
            <p className="text-body-md text-[#374151] max-w-2xl mx-auto mb-10 animate-in fade-in slide-in-from-bottom-8 duration-500 delay-100 text-pretty">
              Generic booking links aren't enough when you're managing a physical location, staff schedules, and complex treatments.
            </p>
            <div className="flex justify-center gap-4 animate-in fade-in slide-in-from-bottom-8 duration-500 delay-200">
              <Link to="/auth" search={{ mode: "signup" }} className="btn-primary">
                Switch in under 10 minutes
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
    f.write(new_why_code)

print("why-que.tsx recreated with Shell and Hero.")
