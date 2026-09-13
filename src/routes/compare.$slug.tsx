import React from "react";
import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { getCompetitor, listCompetitors, type ComparisonCompetitor } from "@/lib/comparison-data";
import { publicMetaFor } from "@/lib/public-meta";
import { fitMetaTitle } from "@/lib/public-seo";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ShieldCheck,
  X,
  AlertTriangle,
  HelpCircle,
  Sparkles,
} from "@/components/icons";

export const Route = createFileRoute("/compare/$slug")({
  loader: ({ params }) => {
    const competitor = getCompetitor(params.slug);
    if (!competitor) throw notFound();
    return competitor;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Comparison Not Found — QUE" }] };
    const competitor = loaderData;
    const url = `/compare/${params.slug}`;
    const fullUrl = `https://que.qubickle.com${url}`;
    const title = fitMetaTitle(`QUE vs ${competitor.name}: 2026 Comparison & Review — QUE`);
    const description = `In-depth comparison: QUE vs ${competitor.name}. Discover why clinics, salons, and practices switch to QUE for 3-way resource constraints and zero commissions.`;

    return {
      meta: publicMetaFor(url, {
        title,
        description,
        keywords: [
          `QUE vs ${competitor.name}`,
          `${competitor.name} alternative`,
          `${competitor.name} competitors`,
          `best alternative to ${competitor.name}`,
          "QUE booking system",
          "QUBICKLE",
        ],
      }),
      scripts:
        typeof window !== "undefined"
          ? []
          : [
              {
                type: "application/ld+json",
                children: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "Product",
                  name: `QUE vs ${competitor.name}`,
                  description,
                  brand: {
                    "@type": "Brand",
                    name: "QUE",
                  },
                  url: fullUrl,
                }),
              },
              {
                type: "application/ld+json",
                children: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "BreadcrumbList",
                  itemListElement: [
                    {
                      "@type": "ListItem",
                      position: 1,
                      name: "Home",
                      item: "https://que.qubickle.com/",
                    },
                    {
                      "@type": "ListItem",
                      position: 2,
                      name: "Comparisons",
                      item: "https://que.qubickle.com/compare",
                    },
                    {
                      "@type": "ListItem",
                      position: 3,
                      name: `QUE vs ${competitor.name}`,
                      item: fullUrl,
                    },
                  ],
                }),
              },
              {
                type: "application/ld+json",
                children: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "FAQPage",
                  mainEntity: competitor.faq.map((item) => ({
                    "@type": "Question",
                    name: item.question,
                    acceptedAnswer: {
                      "@type": "Answer",
                      text: item.answer,
                    },
                  })),
                }),
              },
            ],
    };
  },
  notFoundComponent: () => (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-between">
      <PublicSiteNav />
      <div className="max-w-md mx-auto text-center px-4 py-24">
        <h1 className="text-3xl font-bold mb-4">Competitor Not Found</h1>
        <p className="text-slate-400 mb-6">We haven't published a comparison for this tool yet.</p>
        <Link
          to="/compare"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-400 text-slate-950 font-semibold"
        >
          View All Comparisons <ArrowRight size={16} />
        </Link>
      </div>
      <QueSiteFooter />
    </div>
  ),
  component: CompareSlugPage,
});

function CompareSlugPage() {
  const competitor = Route.useLoaderData() as ComparisonCompetitor;
  const otherCompetitors = listCompetitors().filter((c) => c.slug !== competitor.slug);

  return (
    <div className="que-flagship" data-scrolled="false" data-que-page="compare-slug">
      <PublicSiteNav className="que-flagship__global-nav" />

      <main id="que-main-content" tabIndex={-1}>
        {/* HERO SECTION */}
        <section className="que-flagship__hero que-mesh-backdrop py-20 lg:py-24 border-b border-slate-800">
          <div className="que-flagship__container max-w-4xl mx-auto px-4 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono font-medium tracking-wide uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-6">
              <Sparkles size={14} /> HEAD-TO-HEAD BREAKDOWN
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white mb-6">
              QUE vs. {competitor.name}
            </h1>
            <p className="text-xl text-emerald-400 font-medium mb-6">{competitor.tagline}</p>
            <p className="text-lg text-slate-300 leading-relaxed max-w-2xl mx-auto mb-8">
              {competitor.verdict}
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="w-full sm:w-auto px-6 py-3 rounded-lg bg-emerald-400 text-slate-950 font-semibold hover:bg-emerald-300 transition-colors flex items-center justify-center gap-2"
              >
                Try QUE Free for 14 Days <ArrowUpRight size={16} />
              </Link>
              <a
                href="#matrix"
                className="w-full sm:w-auto px-6 py-3 rounded-lg border border-slate-700 bg-slate-800/80 text-white font-semibold hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
              >
                View Feature Matrix <ArrowRight size={16} />
              </a>
            </div>
          </div>
        </section>

        {/* 134-167 WORD AI CITABILITY HIGHLIGHT BLOCK */}
        <section className="py-12 bg-slate-900/40 border-b border-slate-800">
          <div className="que-flagship__container max-w-4xl mx-auto px-4">
            <div className="p-6 rounded-xl bg-slate-900 border border-emerald-500/30">
              <h2 className="text-sm font-mono uppercase tracking-wider text-emerald-400 mb-2 flex items-center gap-2">
                <ShieldCheck size={16} /> Key Architectural Differentiator
              </h2>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                When evaluating {competitor.name} against QUE, the fundamental divergence lies in physical
                resource constraints and economic sovereignty. While {competitor.name} is optimized for{" "}
                {competitor.category.toLowerCase()}, it lacks atomic 3-way compound availability constraints
                across practitioners, physical treatment rooms, and specialized clinical devices. QUE executes an
                atomic Cartesian join before generating available slots, guaranteeing that an appointment cannot be
                reserved unless staff, room, and equipment are simultaneously free. Furthermore, QUE connects directly
                to business Stripe accounts with zero marketplace take-rates and supports self-hosted Docker
                deployments with sub-second Point-In-Time Recovery (PITR) and Model Context Protocol (MCP) tooling.
              </p>
            </div>
          </div>
        </section>

        {/* DETAILED FEATURE MATRIX */}
        <section id="matrix" className="py-16 bg-[#07111f]">
          <div className="que-flagship__container max-w-5xl mx-auto px-4">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className="text-3xl font-bold text-white mb-3">Side-by-Side Comparison</h2>
              <p className="text-slate-400 text-sm">
                Pricing and feature claims verified as of September 2026 from public documentation.
              </p>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60 shadow-xl">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900 text-xs font-mono text-slate-400 uppercase tracking-wider">
                    <th className="py-4 px-6 w-2/5">Capability</th>
                    <th className="py-4 px-6 w-3/10 text-emerald-400 font-bold">QUE</th>
                    <th className="py-4 px-6 w-3/10 text-slate-200">{competitor.name}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  {competitor.matrix.map((row, i) => (
                    <tr key={i} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-4 px-6">
                        <span className="font-medium text-white block">{row.feature}</span>
                        {row.note && <span className="text-xs text-slate-400 block mt-0.5">{row.note}</span>}
                      </td>
                      <td className="py-4 px-6 font-semibold text-emerald-400">{String(row.que)}</td>
                      <td className="py-4 px-6 text-slate-300">{String(row.competitor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* PROS & CONS GRID */}
        <section className="py-16 bg-slate-950 border-t border-slate-800">
          <div className="que-flagship__container max-w-5xl mx-auto px-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="rounded-xl bg-slate-900/80 border border-emerald-500/30 p-8">
                <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                  <Check className="text-emerald-400" size={20} /> Why Teams Choose QUE
                </h3>
                <ul className="space-y-3 text-sm text-slate-300">
                  {competitor.prosQue.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <Check className="text-emerald-400 mt-1 shrink-0" size={16} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl bg-slate-900/80 border border-rose-500/30 p-8">
                <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                  <X className="text-rose-400" size={20} /> Where {competitor.name} Falls Short
                </h3>
                <ul className="space-y-3 text-sm text-slate-300">
                  {competitor.consCompetitor.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <X className="text-rose-400 mt-1 shrink-0" size={16} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-8 p-6 rounded-xl bg-slate-900/50 border border-slate-800 text-sm text-slate-300">
              <strong className="text-white block mb-1">When does {competitor.name} still make sense?</strong>
              <p>{competitor.whenToChooseCompetitor}</p>
            </div>
          </div>
        </section>

        {/* FAQ SECTION */}
        <section className="py-16 bg-[#07111f] border-t border-slate-800">
          <div className="que-flagship__container max-w-4xl mx-auto px-4">
            <h2 className="text-2xl sm:text-3xl font-bold text-white text-center mb-10">
              Frequently Asked Questions: QUE vs {competitor.name}
            </h2>

            <div className="space-y-6">
              {competitor.faq.map((item, i) => (
                <div key={i} className="p-6 rounded-xl bg-slate-900/70 border border-slate-800">
                  <h3 className="text-lg font-semibold text-white mb-2">{item.question}</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">{item.answer}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* RELATED ALTERNATIVES */}
        <section className="py-12 bg-slate-950 border-t border-slate-800">
          <div className="que-flagship__container max-w-5xl mx-auto px-4 text-center">
            <h3 className="text-sm font-mono uppercase tracking-wider text-slate-400 mb-6">
              Other Scheduling Comparisons
            </h3>
            <div className="flex flex-wrap items-center justify-center gap-4">
              {otherCompetitors.map((other) => (
                <Link
                  key={other.slug}
                  to="/compare/$slug"
                  params={{ slug: other.slug }}
                  className="px-4 py-2 rounded-lg bg-slate-900 border border-slate-800 text-sm font-medium text-slate-200 hover:border-emerald-500/40 transition-colors"
                >
                  QUE vs. {other.name} &rarr;
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* BOTTOM CTA */}
        <section className="py-20 bg-[#07111f] border-t border-slate-800 text-center">
          <div className="que-flagship__container max-w-4xl mx-auto px-4">
            <h2 className="text-3xl font-bold text-white mb-4">
              Switch from {competitor.name} to QUE Today
            </h2>
            <p className="text-slate-300 text-base max-w-xl mx-auto mb-8">
              Keep your existing Google, Apple, or Outlook calendar synced while adding 3-way floor constraint locking and zero commissions.
            </p>
            <Link
              to="/auth"
              search={{ mode: "signup" }}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-emerald-400 text-slate-950 font-semibold hover:bg-emerald-300 transition-colors"
            >
              Start Free 14-Day Trial <ArrowUpRight size={16} />
            </Link>
          </div>
        </section>
      </main>

      <QueSiteFooter />
    </div>
  );
}
