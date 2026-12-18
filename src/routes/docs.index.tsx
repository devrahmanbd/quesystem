import { createFileRoute } from "@tanstack/react-router";
import marketingCss from "../styles/marketing-v3.css?url";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { keywordsFor } from "@/lib/seo-keywords";

const DOCS_ORIGIN = "https://que.qubickle.com";

export const Route = createFileRoute("/docs/")({
  head: () => {
    const keywords = keywordsFor("/docs").join(", ");
    return {
      meta: [
        { title: "QUE Documentation — Setup, APIs and guides" },
        {
          name: "description",
          content:
            "Set up your QUE tenant, embed the booker, wire webhooks, and call the public API.",
        },
        ...(keywords ? [{ name: "keywords", content: keywords }] : []),
      ],
      links: [
        { rel: "stylesheet", href: marketingCss },
        { rel: "canonical", href: `${DOCS_ORIGIN}/docs` },
      ],
    };
  },
  component: DocsHomeRoute,
});

function DocsHomeRoute() {
  return (
    <div className="min-h-[100dvh] bg-[#FFFFFF] font-body text-[#46566B] selection:bg-[#35522E]/20 selection:text-[#0A1728]">
      <PublicSiteNav />
      <main id="que-main-content" className="pt-16">
        {/* Hero */}
        <section className="pt-24 pb-16 border-b border-[#DDD8C8] bg-[#F7F5EF]">
          <div className="section-container mx-auto max-w-3xl px-6 text-center">
            <h1 className="font-display text-display-md lg:text-display-lg font-bold text-[#0A1728] mb-6 animate-in fade-in slide-in-from-bottom-8 duration-500 text-balance">
              Documentation
            </h1>
            <p className="text-body-md text-[#46566B] mb-10 animate-in fade-in slide-in-from-bottom-8 duration-500 delay-100 text-pretty">
              Everything you need to set up your floor, embed the booker, and build custom workflows
              with the QUE API.
            </p>
            <div className="relative max-w-xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-500 delay-200">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#7A8699]" />
              <input
                type="text"
                aria-label="Search docs"
                placeholder="Search docs..."
                className="w-full pl-12 pr-4 h-[56px] rounded-[12px] border border-[#DDD8C8] bg-white text-[#0A1728] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#35522E]"
              />
            </div>
          </div>
        </section>

        {/* Main Content Area */}
        <section className="section-padding">
          <div className="section-container flex flex-col lg:flex-row gap-12">
            {/* Sidebar Navigation */}
            <aside className="lg:w-1/4 hidden lg:block border-r border-[#DDD8C8] pr-8">
              <nav className="sticky top-24 space-y-8">
                <div>
                  <h3 className="font-bold text-[#0A1728] mb-3 text-sm uppercase tracking-wider">
                    Getting Started
                  </h3>
                  <ul className="space-y-2">
                    <li>
                      <Link to="/docs" className="text-[#35522E] font-bold text-sm block py-1">
                        Quickstart
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/docs"
                        className="text-[#46566B] hover:text-[#0A1728] transition-colors text-sm block py-1"
                      >
                        Core Concepts
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/docs"
                        className="text-[#46566B] hover:text-[#0A1728] transition-colors text-sm block py-1"
                      >
                        Architecture
                      </Link>
                    </li>
                  </ul>
                </div>
                <div>
                  <h3 className="font-bold text-[#0A1728] mb-3 text-sm uppercase tracking-wider">
                    Guides
                  </h3>
                  <ul className="space-y-2">
                    <li>
                      <Link
                        to="/docs"
                        className="text-[#46566B] hover:text-[#0A1728] transition-colors text-sm block py-1"
                      >
                        Setting up Services
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/docs"
                        className="text-[#46566B] hover:text-[#0A1728] transition-colors text-sm block py-1"
                      >
                        Managing Staff
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/docs"
                        className="text-[#46566B] hover:text-[#0A1728] transition-colors text-sm block py-1"
                      >
                        Payments & Deposits
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/docs"
                        className="text-[#46566B] hover:text-[#0A1728] transition-colors text-sm block py-1"
                      >
                        Using the Builder
                      </Link>
                    </li>
                  </ul>
                </div>
                <div>
                  <h3 className="font-bold text-[#0A1728] mb-3 text-sm uppercase tracking-wider">
                    Developers
                  </h3>
                  <ul className="space-y-2">
                    <li>
                      <Link
                        to="/docs"
                        className="text-[#46566B] hover:text-[#0A1728] transition-colors text-sm block py-1"
                      >
                        API Reference
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/docs"
                        className="text-[#46566B] hover:text-[#0A1728] transition-colors text-sm block py-1"
                      >
                        Webhooks
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/docs"
                        className="text-[#46566B] hover:text-[#0A1728] transition-colors text-sm block py-1"
                      >
                        Embed Widget
                      </Link>
                    </li>
                  </ul>
                </div>
              </nav>
            </aside>

            {/* Content Body */}
            <div className="lg:w-3/4">
              {/* Quick Links */}
              <div className="mb-16">
                <h2 className="font-display text-title-lg font-bold text-[#0A1728] mb-6">
                  Popular Articles
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Link
                    to="/docs"
                    className="p-4 rounded-[8px] border border-[#DDD8C8] bg-white hover:border-[#35522E] transition-colors group"
                  >
                    <h3 className="font-bold text-[#0A1728] mb-1 group-hover:text-[#35522E]">
                      Embed the booking widget →
                    </h3>
                    <p className="text-sm text-[#46566B]">
                      Add QUE to your existing WordPress or Webflow site.
                    </p>
                  </Link>
                  <Link
                    to="/docs"
                    className="p-4 rounded-[8px] border border-[#DDD8C8] bg-white hover:border-[#35522E] transition-colors group"
                  >
                    <h3 className="font-bold text-[#0A1728] mb-1 group-hover:text-[#35522E]">
                      Configure Stripe payments →
                    </h3>
                    <p className="text-sm text-[#46566B]">
                      Set up upfront deposits and card-on-file capturing.
                    </p>
                  </Link>
                  <Link
                    to="/docs"
                    className="p-4 rounded-[8px] border border-[#DDD8C8] bg-white hover:border-[#35522E] transition-colors group"
                  >
                    <h3 className="font-bold text-[#0A1728] mb-1 group-hover:text-[#35522E]">
                      Multi-location setup →
                    </h3>
                    <p className="text-sm text-[#46566B]">
                      Best practices for configuring multiple storefronts.
                    </p>
                  </Link>
                  <Link
                    to="/docs"
                    className="p-4 rounded-[8px] border border-[#DDD8C8] bg-white hover:border-[#35522E] transition-colors group"
                  >
                    <h3 className="font-bold text-[#0A1728] mb-1 group-hover:text-[#35522E]">
                      Role-based access control →
                    </h3>
                    <p className="text-sm text-[#46566B]">
                      Understanding owner, staff, and read-only permissions.
                    </p>
                  </Link>
                </div>
              </div>

              {/* Category Cards */}
              <div>
                <h2 className="font-display text-title-lg font-bold text-[#0A1728] mb-6">
                  Browse by Category
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="card-base">
                    <div className="w-10 h-10 bg-[#F7F5EF] border border-[#DDD8C8] rounded-[8px] flex items-center justify-center mb-4 text-[#35522E]">
                      <svg
                        className="w-5 h-5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M13 10V3L4 14h7v7l9-11h-7z"
                        />
                      </svg>
                    </div>
                    <h3 className="font-bold text-[#0A1728] mb-2">Getting Started</h3>
                    <p className="text-[#46566B] text-sm mb-4">
                      Core concepts and initial setup guides for new workspaces.
                    </p>
                    <Link to="/docs" className="text-sm font-bold text-[#35522E] hover:underline">
                      View 12 articles →
                    </Link>
                  </div>
                  <div className="card-base">
                    <div className="w-10 h-10 bg-[#F7F5EF] border border-[#DDD8C8] rounded-[8px] flex items-center justify-center mb-4 text-[#35522E]">
                      <svg
                        className="w-5 h-5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                        />
                      </svg>
                    </div>
                    <h3 className="font-bold text-[#0A1728] mb-2">Calendar & Sync</h3>
                    <p className="text-[#46566B] text-sm mb-4">
                      Managing the floor view, Google Calendar sync, and conflicts.
                    </p>
                    <Link to="/docs" className="text-sm font-bold text-[#35522E] hover:underline">
                      View 8 articles →
                    </Link>
                  </div>
                  <div className="card-base">
                    <div className="w-10 h-10 bg-[#F7F5EF] border border-[#DDD8C8] rounded-[8px] flex items-center justify-center mb-4 text-[#35522E]">
                      <svg
                        className="w-5 h-5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"
                        />
                      </svg>
                    </div>
                    <h3 className="font-bold text-[#0A1728] mb-2">Payments & Billing</h3>
                    <p className="text-[#46566B] text-sm mb-4">
                      Configuring Stripe, upfront deposits, and cancellation policies.
                    </p>
                    <Link to="/docs" className="text-sm font-bold text-[#35522E] hover:underline">
                      View 15 articles →
                    </Link>
                  </div>
                  <div className="card-base">
                    <div className="w-10 h-10 bg-[#F7F5EF] border border-[#DDD8C8] rounded-[8px] flex items-center justify-center mb-4 text-[#35522E]">
                      <svg
                        className="w-5 h-5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
                        />
                      </svg>
                    </div>
                    <h3 className="font-bold text-[#0A1728] mb-2">API Reference</h3>
                    <p className="text-[#46566B] text-sm mb-4">
                      Endpoints, authentication, and webhook event payloads.
                    </p>
                    <Link to="/docs" className="text-sm font-bold text-[#35522E] hover:underline">
                      View API Docs →
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}
