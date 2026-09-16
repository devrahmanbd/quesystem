with open("src/routes/docs.module.css", "w") as f:
    f.write("/* Docs page specific styles using Tailwind */\n")

with open("src/routes/docs.index.tsx", "w") as f:
    new_docs_code = """import { createFileRoute } from "@tanstack/react-router";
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
        { name: "description", content: "Set up your QUE tenant, embed the booker, wire webhooks, and call the public API." },
        ...(keywords ? [{ name: "keywords", content: keywords }] : []),
      ],
      links: [{ rel: "canonical", href: `${DOCS_ORIGIN}/docs` }],
    };
  },
  component: DocsHomeRoute,
});

function DocsHomeRoute() {
  return (
    <div className="min-h-[100dvh] bg-[#FFFFFF] font-body text-[#374151] selection:bg-[#1877F2]/20 selection:text-[#0A0A0A]">
      <PublicSiteNav />
      <main id="que-main-content" className="pt-16">
        {/* Hero */}
        <section className="pt-24 pb-16 border-b border-[#E5E7EB] bg-[#F9FAFB]">
          <div className="section-container text-center max-w-3xl">
            <h1 className="font-display text-display-md lg:text-display-lg font-bold text-[#0A0A0A] mb-6 animate-in fade-in slide-in-from-bottom-8 duration-500 text-balance">
              Documentation
            </h1>
            <p className="text-body-md text-[#374151] mb-10 animate-in fade-in slide-in-from-bottom-8 duration-500 delay-100 text-pretty">
              Everything you need to set up your floor, embed the booker, and build custom workflows with the QUE API.
            </p>
            <div className="relative max-w-xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-500 delay-200">
               <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#9CA3AF]" />
               <input
                 type="text"
                 placeholder="Search docs..."
                 className="w-full pl-12 pr-4 h-[56px] rounded-[12px] border border-[#E5E7EB] bg-white text-[#0A0A0A] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#1877F2]"
               />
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
    f.write(new_docs_code)

print("docs.index.tsx recreated with Shell and Hero.")
