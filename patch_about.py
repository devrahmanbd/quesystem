with open("src/routes/about.module.css", "w") as f:
    f.write("/* About page specific styles using Tailwind */\n")

with open("src/routes/about.tsx", "w") as f:
    new_about_code = """import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: publicMetaFor("/about", {
        keywords: keywordsFor("/about"),
      title: "About — QUE by QUBICKLE",
      description: "We build calm tools for service businesses that care about craft.",
    }),
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <div className="min-h-[100dvh] bg-[#FFFFFF] font-body text-[#374151] selection:bg-[#1877F2]/20 selection:text-[#0A0A0A]">
      <PublicSiteNav />
      <main id="que-main-content" className="que-marketing-page">
        {/* Hero */}
        <section className="pt-32 pb-16 lg:pt-40 lg:pb-24 border-b border-[#E5E7EB] bg-[#F9FAFB]">
          <div className="section-container text-center">
            <h1 className="font-display text-display-md lg:text-display-lg font-bold text-[#0A0A0A] mb-6 animate-in fade-in slide-in-from-bottom-8 duration-500 text-balance max-w-4xl mx-auto">
              We build calm tools for businesses that care about craft
            </h1>
            <p className="text-body-md text-[#374151] max-w-2xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-500 delay-100 text-pretty">
              QUE is a product of Qubickle, Inc. We believe software should stay out of your way so you can focus on delivering great service.
            </p>
          </div>
        </section>

        {/* CONTENT_ANCHOR */}
      </main>
      <QueSiteFooter />
    </div>
  );
}
"""
    f.write(new_about_code)

print("about.tsx recreated with Shell and Hero.")
