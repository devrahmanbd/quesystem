import os

# Create index.module.css
with open("src/routes/index.module.css", "w") as f:
    f.write("/* Home page specific styles using Tailwind */\n")

# Recreate index.tsx with Shell and Hero
new_file_content = """import { createFileRoute } from "@tanstack/react-router";
import * as React from "react";
import { Link } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { TenantHomeInline, WildcardUnknown } from "@/components/tenant-host-render";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import {
  buildOrganizationJsonLd,
  buildProductJsonLd,
  buildFaqJsonLd,
  resolveCanonicalBase,
} from "@/lib/public-seo";

export const Route = createFileRoute("/")({
  head: () => {
    // Generate JSON-LD SSR-only
    let structuredData: any[] = [];
    if (typeof window === "undefined") {
      try {
        const canonicalUrl = resolveCanonicalBase().url;
        structuredData = [
          buildOrganizationJsonLd(canonicalUrl),
          buildProductJsonLd(canonicalUrl),
          buildFaqJsonLd(canonicalUrl)
        ];
      } catch (e) {
        // Fallback if no canonical
      }
    }

    return {
      meta: publicMetaFor("/", {
        keywords: keywordsFor("/"),
        title: "QUE — The Operating Layer for Appointment Businesses",
        description: "Stop no-shows. Fill every treatment room. The unified floor management and booking platform for studios, salons, and clinics.",
      }),
      scripts: structuredData.map((data, index) => ({
        type: "application/ld+json",
        children: JSON.stringify(data),
        key: `json-ld-${index}`,
      })),
    };
  },
  component: HomeRoute,
});

function HomeRoute() {
  const host = typeof window !== "undefined" ? window.location.host : "";
  const isPlatform =
    host.includes("que.qubickle.com") ||
    host.includes("localhost:") ||
    host.includes("127.0.0.1:");

  if (!isPlatform) {
    return <TenantHomeInline />;
  }

  return (
    <div className="min-h-[100dvh] bg-[#FFFFFF] font-body text-[#374151] selection:bg-[#1877F2]/20 selection:text-[#0A0A0A]">
      <PublicSiteNav />
      <main id="que-main-content">
        {/* Hero Section */}
        <section className="section-padding section-container pt-32 lg:pt-40">
          <div className="grid grid-cols-1 items-center gap-16 lg:grid-cols-2">
            <div className="flex flex-col space-y-8 animate-in fade-in slide-in-from-bottom-8 duration-500 fill-mode-both">
              <div className="space-y-6">
                <h1 className="font-display text-display-md lg:text-display-lg font-bold leading-tight text-[#0A0A0A] text-balance">
                  Stop no-shows. Fill every treatment room.
                </h1>
                <p className="text-body-md text-[#374151] text-pretty max-w-xl leading-relaxed">
                  The unified floor management and booking platform for studios, salons, and clinics that care about their craft.
                </p>
              </div>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <Link to="/auth" search={{ mode: "signup" }} className="btn-primary">
                  Start Free Trial
                </Link>
                <Link to="/contact" className="btn-secondary">
                  View Demo
                </Link>
              </div>
            </div>

            {/* Hero Visual - Split layout right side */}
            <div className="relative aspect-square lg:aspect-[4/3] w-full overflow-hidden rounded-[12px] border border-[#E5E7EB] bg-[#F9FAFB] shadow-sm animate-in fade-in slide-in-from-bottom-8 duration-500 delay-100 fill-mode-both">
              <div className="absolute inset-0 flex items-center justify-center p-8">
                {/* Mockup representation */}
                <div className="w-full max-w-md space-y-4 rounded-[12px] bg-white p-6 shadow-md border border-[#E5E7EB]">
                  <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-4">
                    <div className="h-4 w-24 rounded bg-[#E5E7EB]" />
                    <div className="badge-calm">2 New</div>
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 rounded-lg bg-[#F9FAFB] p-3">
                      <div className="h-10 w-10 rounded-full bg-[#1877F2]/10" />
                      <div>
                        <div className="h-3 w-32 rounded bg-[#0A0A0A] mb-1" />
                        <div className="h-3 w-20 rounded bg-[#6B7280]" />
                      </div>
                    </div>
                    <div className="flex items-center gap-3 rounded-lg bg-[#F9FAFB] p-3">
                      <div className="h-10 w-10 rounded-full bg-[#1877F2]/10" />
                      <div>
                        <div className="h-3 w-24 rounded bg-[#0A0A0A] mb-1" />
                        <div className="h-3 w-16 rounded bg-[#6B7280]" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CONTENT_ANCHOR_1 */}
        {/* CONTENT_ANCHOR_2 */}

      </main>
      <QueSiteFooter />
    </div>
  );
}
"""

with open("src/routes/index.tsx", "w") as f:
    f.write(new_file_content)

print("index.tsx recreated with Shell and Hero.")
