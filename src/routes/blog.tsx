import { publicMetaFor } from "@/lib/public-meta";
import marketingCss from "../styles/marketing-v3.css?url";
import { keywordsFor } from "@/lib/seo-keywords";
import { createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/blog")({
  head: () => ({
    links: [{ rel: "stylesheet", href: marketingCss }],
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
    <div className="min-h-[100dvh] bg-[#F7F5EF] font-body text-[#46566B] selection:bg-[#35522E]/20 selection:text-[#0A1728]">
      <PublicSiteNav />
      <main id="que-main-content">
        {/* Hero */}
        <section className="pt-32 pb-16 lg:pt-40 lg:pb-24 text-center">
          <div className="section-container">
            <h1 className="font-display text-display-md lg:text-display-lg font-bold text-[#0A1728] mb-6 animate-in fade-in slide-in-from-bottom-8 duration-500 text-balance max-w-4xl mx-auto">
              Insights for appointment businesses
            </h1>
            <p className="text-body-md text-[#46566B] max-w-2xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-500 delay-100 text-pretty">
              Guides, product updates, and strategies for growing your salon, clinic, or studio.
            </p>
          </div>
        </section>

        {/* Categories */}
        <section className="pb-8">
          <div className="section-container flex flex-wrap justify-center gap-2">
            <span className="px-4 py-2 bg-[#0A1728] text-white rounded-full text-sm font-bold cursor-default">
              All Posts
            </span>
            <span className="px-4 py-2 bg-white border border-[#DDD8C8] text-[#46566B] hover:bg-[#F7F5EF] hover:text-[#0A1728] rounded-full text-sm font-bold transition-colors cursor-pointer">
              Product Updates
            </span>
            <span className="px-4 py-2 bg-white border border-[#DDD8C8] text-[#46566B] hover:bg-[#F7F5EF] hover:text-[#0A1728] rounded-full text-sm font-bold transition-colors cursor-pointer">
              Industry Guides
            </span>
            <span className="px-4 py-2 bg-white border border-[#DDD8C8] text-[#46566B] hover:bg-[#F7F5EF] hover:text-[#0A1728] rounded-full text-sm font-bold transition-colors cursor-pointer">
              Growth
            </span>
          </div>
        </section>

        {/* Featured Post */}
        <section className="pb-16">
          <div className="section-container">
            <div className="group relative rounded-[16px] overflow-hidden bg-white border border-[#DDD8C8] shadow-sm flex flex-col md:flex-row min-h-[400px] transition-transform hover:-translate-y-1 hover:shadow-md cursor-pointer">
              <div className="md:w-1/2 bg-[#EFECE2] relative overflow-hidden h-64 md:h-auto">
                {/* Placeholder Image */}
                <div className="absolute inset-0 bg-gradient-to-br from-[#35522E]/10 to-[#35522E]/10" />
                <div className="absolute inset-0 flex items-center justify-center text-[#7A8699]">
                  <svg
                    className="w-16 h-16 opacity-50"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.5"
                      d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                </div>
              </div>
              <div className="md:w-1/2 p-8 md:p-12 flex flex-col justify-center">
                <div className="flex items-center gap-3 mb-4">
                  <span className="text-xs font-bold text-[#35522E] uppercase tracking-wider">
                    Product Update
                  </span>
                  <span className="text-xs text-[#46566B]">Sep 14, 2024</span>
                </div>
                <h2 className="font-display text-display-md font-bold text-[#0A1728] mb-4 group-hover:text-[#35522E] transition-colors leading-tight">
                  Introducing the unified floor calendar
                </h2>
                <p className="text-body-md text-[#46566B] mb-6 line-clamp-3">
                  Today we're releasing the biggest update to QUE yet. A completely rewritten
                  calendar view that gives owners instant visibility across multiple locations,
                  staff schedules, and incoming bookings.
                </p>
                <div className="mt-auto">
                  <span className="text-sm font-bold text-[#0A1728]">Read article →</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Post Grid */}
        <section className="pb-24">
          <div className="section-container">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {[
                { title: "How to reduce no-shows by 80%", cat: "Guide", date: "Sep 02, 2024" },
                {
                  title: "The hidden costs of fragmented software",
                  cat: "Industry",
                  date: "Aug 28, 2024",
                },
                { title: "Custom domains are now available", cat: "Product", date: "Aug 15, 2024" },
                {
                  title: "Building a brand that attracts premium clients",
                  cat: "Growth",
                  date: "Aug 04, 2024",
                },
                {
                  title: "Managing staff schedules across locations",
                  cat: "Guide",
                  date: "Jul 22, 2024",
                },
                {
                  title: "New Stripe integration for upfront deposits",
                  cat: "Product",
                  date: "Jul 10, 2024",
                },
              ].map((post, i) => (
                <div
                  key={i}
                  className="group flex flex-col rounded-[12px] overflow-hidden bg-white border border-[#DDD8C8] shadow-sm transition-transform hover:-translate-y-1 hover:shadow-md cursor-pointer"
                >
                  <div className="h-48 bg-[#EFECE2] relative overflow-hidden">
                    <div className="absolute inset-0 bg-gradient-to-br from-[#F7F5EF] to-[#DDD8C8]" />
                  </div>
                  <div className="p-6 flex flex-col flex-1">
                    <div className="flex justify-between items-center mb-3">
                      <span className="text-xs font-bold text-[#35522E] uppercase tracking-wider">
                        {post.cat}
                      </span>
                      <span className="text-xs text-[#46566B]">{post.date}</span>
                    </div>
                    <h3 className="font-display text-title-md font-bold text-[#0A1728] mb-3 group-hover:text-[#35522E] transition-colors leading-tight">
                      {post.title}
                    </h3>
                    <div className="mt-auto pt-4">
                      <span className="text-sm font-bold text-[#0A1728]">Read →</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Newsletter CTA */}
        <section className="section-padding bg-white border-t border-[#DDD8C8]">
          <div className="section-container text-center max-w-3xl">
            <h2 className="font-display text-display-md font-bold text-[#0A1728] mb-4">
              Get weekly insights
            </h2>
            <p className="text-body-md text-[#46566B] mb-8">
              Join 5,000+ owners receiving our best strategies for growing appointment businesses.
              No spam, ever.
            </p>
            <form
              className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto"
              onSubmit={(e) => e.preventDefault()}
            >
              <input
                type="email"
                aria-label="Email address"
                placeholder="Enter your email"
                className="flex-1 rounded-[8px] border border-[#DDD8C8] px-4 h-[48px] focus:outline-none focus:ring-2 focus:ring-[#35522E]"
                required
              />
              <button type="submit" className="btn-primary shrink-0">
                Subscribe
              </button>
            </form>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}
