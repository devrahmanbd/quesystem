import React from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { listCompetitors } from "@/lib/comparison-data";
import { publicMetaFor } from "@/lib/public-meta";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ShieldCheck,
  Zap,
  Lock,
  Layers,
  Sparkles,
} from "@/components/icons";

export const Route = createFileRoute("/compare/")({
  head: () => ({
    meta: publicMetaFor("/compare", {
      title: "Compare Scheduling Software & Alternatives — QUE",
      description:
        "Detailed architectural and feature comparisons: QUE vs Calendly, Cal.com, Acuity Scheduling, and Fresha. Discover why clinics and service teams choose QUE.",
      keywords: [
        "calendly alternative",
        "cal com alternative",
        "acuity scheduling alternative",
        "fresha alternative",
        "best appointment scheduling software 2026",
        "QUE vs Calendly",
        "QUE",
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
                "@type": "ItemList",
                name: "Best Appointment Scheduling Alternatives 2026",
                itemListOrder: "https://schema.org/ItemListOrderDescending",
                numberOfItems: 4,
                itemListElement: [
                  {
                    "@type": "ListItem",
                    position: 1,
                    name: "QUE vs Calendly",
                    url: "https://que.qubickle.com/compare/calendly",
                  },
                  {
                    "@type": "ListItem",
                    position: 2,
                    name: "QUE vs Cal.com",
                    url: "https://que.qubickle.com/compare/cal-com",
                  },
                  {
                    "@type": "ListItem",
                    position: 3,
                    name: "QUE vs Acuity Scheduling",
                    url: "https://que.qubickle.com/compare/acuity",
                  },
                  {
                    "@type": "ListItem",
                    position: 4,
                    name: "QUE vs Fresha",
                    url: "https://que.qubickle.com/compare/fresha",
                  },
                ],
              }),
            },
          ],
  }),
  component: CompareIndexPage,
});

function CompareIndexPage() {
  const competitors = listCompetitors();

  return (
    <div className="que-flagship" data-scrolled="false" data-que-page="compare-index">
      <PublicSiteNav className="que-flagship__global-nav" />

      <main id="que-main-content" tabIndex={-1}>
        {/* HERO SECTION */}
        <section className="que-flagship__hero que-mesh-backdrop py-20 lg:py-28">
          <div className="que-flagship__container max-w-5xl mx-auto px-4 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono font-medium tracking-wide uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-6">
              <Sparkles size={14} /> 2026 ARCHITECTURAL BENCHMARKS
            </div>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white mb-6">
              How QUE Compares to <br />
              <span className="text-emerald-400">Legacy Schedulers</span>
            </h1>
            <p className="text-lg sm:text-xl text-slate-300 max-w-3xl mx-auto leading-relaxed mb-10">
              Generic calendar apps book a single person. QUE coordinates the practitioner,
              the treatment room, the clinical equipment, and the deposit in one atomic transaction.
              See how we stack up against Calendly, Cal.com, Acuity, and Fresha.
            </p>
          </div>
        </section>

        {/* COMPARISON CARDS GRID */}
        <section className="py-16 bg-[#07111f] border-t border-slate-800">
          <div className="que-flagship__container max-w-6xl mx-auto px-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {competitors.map((c) => (
                <div
                  key={c.slug}
                  className="rounded-2xl bg-slate-900/80 border border-slate-800 p-8 flex flex-col justify-between hover:border-emerald-500/50 transition-all duration-200"
                >
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-4">
                      <span className="text-xs font-mono font-semibold uppercase tracking-wider text-slate-400">
                        {c.category}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700">
                        Head-to-Head
                      </span>
                    </div>
                    <h2 className="text-2xl font-bold text-white mb-2">QUE vs. {c.name}</h2>
                    <p className="text-sm font-medium text-emerald-400 mb-4">{c.tagline}</p>
                    <p className="text-sm text-slate-300 leading-relaxed mb-6">{c.verdict}</p>

                    <div className="space-y-2 mb-8">
                      {c.prosQue.slice(0, 3).map((pro, idx) => (
                        <div key={idx} className="flex items-start gap-2.5 text-xs text-slate-300">
                          <Check size={14} className="text-emerald-400 mt-0.5 shrink-0" />
                          <span>{pro}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-800/80 flex items-center justify-between">
                    <span className="text-xs text-slate-400">{c.pricingSummary.split(".")[0]}.</span>
                    <Link
                      to="/compare/$slug"
                      params={{ slug: c.slug }}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
                    >
                      Read Comparison <ArrowRight size={14} />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* GLOBAL FEATURE MATRIX TABLE */}
        <section className="py-20 bg-slate-950 border-t border-slate-800">
          <div className="que-flagship__container max-w-6xl mx-auto px-4">
            <div className="text-center max-w-3xl mx-auto mb-16">
              <h2 className="text-3xl font-bold text-white mb-4">
                The 2026 Appointment Scheduling Feature Matrix
              </h2>
              <p className="text-slate-400">
                A technical breakdown across multi-resource constraints, data sovereignty, commission fees, and AI readiness.
              </p>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900/90 text-xs font-mono text-slate-400 uppercase tracking-wider">
                    <th className="py-4 px-6">Capability / Standard</th>
                    <th className="py-4 px-6 text-emerald-400 font-bold">QUE (Qubickle)</th>
                    <th className="py-4 px-6">Calendly</th>
                    <th className="py-4 px-6">Cal.com</th>
                    <th className="py-4 px-6">Fresha</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  <tr>
                    <td className="py-4 px-6 font-medium text-white">3-Way Compound Availability</td>
                    <td className="py-4 px-6 text-emerald-400 font-semibold">✅ Native Atomic Join</td>
                    <td className="py-4 px-6 text-rose-400">❌ Single Person</td>
                    <td className="py-4 px-6 text-amber-400">⚠️ API Hacks</td>
                    <td className="py-4 px-6 text-amber-400">⚠️ Partial</td>
                  </tr>
                  <tr>
                    <td className="py-4 px-6 font-medium text-white">Marketplace Commission Tax</td>
                    <td className="py-4 px-6 text-emerald-400 font-semibold">💰 0% (Flat SaaS)</td>
                    <td className="py-4 px-6 text-emerald-400">0%</td>
                    <td className="py-4 px-6 text-emerald-400">0%</td>
                    <td className="py-4 px-6 text-rose-400 font-semibold">💸 20% on New Clients</td>
                  </tr>
                  <tr>
                    <td className="py-4 px-6 font-medium text-white">Stripe Pre-Authorized Card Holds</td>
                    <td className="py-4 px-6 text-emerald-400 font-semibold">✅ Native Zero-Friction</td>
                    <td className="py-4 px-6 text-amber-400">⚠️ Charge Only</td>
                    <td className="py-4 px-6 text-amber-400">⚠️ Charge Only</td>
                    <td className="py-4 px-6 text-amber-400">⚠️ Fresha Pay Only</td>
                  </tr>
                  <tr>
                    <td className="py-4 px-6 font-medium text-white">Model Context Protocol (MCP)</td>
                    <td className="py-4 px-6 text-emerald-400 font-semibold">✅ Native Built-in</td>
                    <td className="py-4 px-6 text-rose-400">❌ None</td>
                    <td className="py-4 px-6 text-amber-400">⚠️ Webhooks Only</td>
                    <td className="py-4 px-6 text-rose-400">❌ None</td>
                  </tr>
                  <tr>
                    <td className="py-4 px-6 font-medium text-white">Self-Hosted Blue-Green Docker</td>
                    <td className="py-4 px-6 text-emerald-400 font-semibold">✅ Supported</td>
                    <td className="py-4 px-6 text-rose-400">❌ Closed SaaS</td>
                    <td className="py-4 px-6 text-emerald-400">✅ Supported</td>
                    <td className="py-4 px-6 text-rose-400">❌ Closed SaaS</td>
                  </tr>
                  <tr>
                    <td className="py-4 px-6 font-medium text-white">Sub-300KB SSR Visual CMS</td>
                    <td className="py-4 px-6 text-emerald-400 font-semibold">✅ Built-in Governed</td>
                    <td className="py-4 px-6 text-rose-400">❌ None</td>
                    <td className="py-4 px-6 text-rose-400">❌ None</td>
                    <td className="py-4 px-6 text-rose-400">❌ Directory Only</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* CALL TO ACTION */}
        <section className="py-20 bg-[#07111f] border-t border-slate-800 text-center">
          <div className="que-flagship__container max-w-4xl mx-auto px-4">
            <h2 className="text-3xl sm:text-4xl font-bold text-white mb-6">
              Ready to Upgrade Your Floor Operations?
            </h2>
            <p className="text-slate-300 text-lg mb-8 max-w-2xl mx-auto">
              Start your 14-day free trial today. Migrate from your legacy scheduler in under 45 minutes with full calendar sync.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="w-full sm:w-auto px-6 py-3 rounded-lg bg-emerald-400 text-slate-950 font-semibold hover:bg-emerald-300 transition-colors flex items-center justify-center gap-2"
              >
                Start Free 14-Day Trial <ArrowUpRight size={16} />
              </Link>
              <Link
                to="/why-que"
                className="w-full sm:w-auto px-6 py-3 rounded-lg border border-slate-700 bg-slate-800/80 text-white font-semibold hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
              >
                Read Why QUE <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <QueSiteFooter />
    </div>
  );
}
