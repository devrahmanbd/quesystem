with open("src/routes/blog.module.css", "w") as f:
    f.write("/* Blog page specific styles using Tailwind */\n")

with open("src/routes/blog.tsx", "w") as f:
    new_blog_code = """import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/blog")({
  head: () => ({
    meta: publicMetaFor("/blog", {
        keywords: keywordsFor("/blog"),
      title: "Insights for appointment businesses — QUE",
      description: "Guides, updates, and strategies for growing your salon, clinic, or studio.",
    }),
  }),
  component: BlogIndexPage,
});

function BlogIndexPage() {
  return (
    <div className="min-h-[100dvh] bg-[#F9FAFB] font-body text-[#374151] selection:bg-[#1877F2]/20 selection:text-[#0A0A0A]">
      <PublicSiteNav />
      <main id="que-main-content">
        {/* Hero */}
        <section className="pt-32 pb-16 lg:pt-40 lg:pb-24 text-center">
          <div className="section-container">
            <h1 className="font-display text-display-md lg:text-display-lg font-bold text-[#0A0A0A] mb-6 animate-in fade-in slide-in-from-bottom-8 duration-500 text-balance max-w-4xl mx-auto">
              Insights for appointment businesses
            </h1>
            <p className="text-body-md text-[#374151] max-w-2xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-500 delay-100 text-pretty">
              Guides, product updates, and strategies for growing your salon, clinic, or studio.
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
    f.write(new_blog_code)

print("blog.tsx recreated with Shell and Hero.")
