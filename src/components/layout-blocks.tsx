/**
 * R16 §6 — Layout skeleton library.
 *
 * Seven blocks compose every marketing page from the closed grammar in
 * `src/lib/layout-policy.ts`. Every block reads its material from the
 * R16 token set (glass material via --qp-glass-*, aurora hues only as
 * sanctioned by motion-colors.ts), honors the motion budgets
 * (motion-policy.ts), and uses the closed grid utilities
 * (que-grid / que-hairline-divider / que-eye-spacing).
 *
 * These are the composition primitives — mature, prop-typed,
 * accessibility-aware, reduced-motion-safe. Route-level pages (home,
 * pricing, features, …) assemble them in grammar order in §7's
 * marketing-page composition pass.
 */

import { useEffect, useRef, useState } from "react";
import { GlassTile } from "./glass-tile";
import { Reveal } from "./reveal";
import { CountUp } from "./count-up";
import type { Stat, CompareRow, Faq } from "@/lib/marketing-content";
import { SKELETON_PROPORTIONS } from "@/lib/layout-policy";

/**
 * Stat values in content files carry suffixes (%, +, k, M…) — the count-up
 * contract requires a numeric target, so the suffix is parsed out and
 * re-emitted by CountUp's `suffix` prop. Non-numeric stat values fall back
 * to 0 so the band never renders NaN.
 */
function parseStatTarget(value: string): { target: number; suffix: string } {
  const digits = value.match(/^[\s0-9.]+/);
  const target = digits ? parseFloat(digits[0].trim()) : 0;
  const suffix = value.slice(digits?.[0].length ?? 0).trim();
  return Number.isFinite(target) ? { target, suffix } : { target: 0, suffix: value };
}

/* =========================================================================
 * Nav glass hook — translucent glass after 40px scroll (pinned budget).
 * ========================================================================= */

/**
 * Scroll-glass state for the sticky nav. Returns true once the page has
 * scrolled past the pinned threshold, gated by reduced motion (no glass
 * transition under reduced motion — nav is content, not decoration).
 */
export function useNavGlass(scrollPx: number = SKELETON_PROPORTIONS.navGlassScrollPx): boolean {
  const [glassy, setGlassy] = useState(false);
  const reduced = useRef(false);
  if (typeof window !== "undefined" && window.matchMedia) {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onScroll = () => {
      setGlassy(reduced.current ? false : window.scrollY >= scrollPx);
    };
    onScroll();
    const passive = { passive: true } as AddEventListenerOptions;
    window.addEventListener("scroll", onScroll, passive);
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => {
      reduced.current = mq.matches;
      if (reduced.current) setGlassy(false);
    };
    mq.addEventListener("change", onMotion);
    return () => {
      window.removeEventListener("scroll", onScroll);
      mq.removeEventListener("change", onMotion);
    };
  }, [scrollPx]);
  return glassy;
}

/* =========================================================================
 * FeatureBento — asymmetric grid, 2×2 anchor tile + 1×1 tiles.
 * ========================================================================= */

export type BentoFeature = {
  slug: string;
  icon?: React.ReactNode;
  heading: string;
  body: string;
  /** anchor = the single 2×2 large tile; max one per bento. */
  anchor?: boolean;
  action?: { label: string; href: string };
};

/**
 * The feature bento block. The first tile marked `anchor: true` renders as
 * the 2×2 anchor (or the first tile by default, so the grid never lacks a
 * visual anchor). Every tile is a GlassTile, so the material, tilt, and
 * reduced-motion rules flow from imagery-policy.ts.
 */
export function FeatureBento({ features }: { features: BentoFeature[] }) {
  if (features.length === 0) return null;
  const hasAnchor = features.some((f) => f.anchor);
  return (
    <div className="que-grid" role="list" aria-label="Feature grid">
      {features.map((feature, i) => {
        const isAnchor = feature.anchor ?? (i === 0 && !hasAnchor);
        return (
          <div
            key={feature.slug}
            className={`que-bento-tile ${isAnchor ? "que-bento-tile--anchor" : ""}`}
            role="listitem"
          >
            <GlassTile tiltDeg={isAnchor ? 0 : 1.5}>
              <div className="que-bento-icon-slot">{feature.icon}</div>
              <h3 className="que-bento-heading">{feature.heading}</h3>
              <p className="que-bento-body">{feature.body}</p>
              {feature.action && (
                <a href={feature.action.href} className="que-bento-action">
                  {feature.action.label}
                </a>
              )}
            </GlassTile>
          </div>
        );
      })}
    </div>
  );
}

/* =========================================================================
 * ZigZag — alternating deep-dive sections with 80px eye spacing.
 * ========================================================================= */

export type ZigZagBlock = {
  slug: string;
  heading: string;
  body: string;
  visual: React.ReactNode;
  /** Odd blocks tilt left, even blocks tilt right — the alternation is the
   *  point; overriding destroys the rhythm. */
  tiltDirection?: "left" | "right";
};

/**
 * The zig-zag deep dive. Image and copy alternate sides; the image side's
 * perspective tilt flips every block so the reader's eye travels in a
 * deliberate Z (law 5: familiar Z-pattern, one unexpected device per page).
 */
export function ZigZag({ blocks }: { blocks: ZigZagBlock[] }) {
  return (
    <div className="que-eye-spacing">
      {blocks.map((block, i) => {
        const direction = block.tiltDirection ?? (i % 2 === 0 ? "right" : "left");
        return (
          <div key={block.slug} className="que-zigzag-block">
            <Reveal>
              <section
                className={`que-zigzag-section que-zigzag--${direction}`}
                aria-label={block.heading}
              >
                <div className="que-zigzag-copy">
                  <h2>{block.heading}</h2>
                  <p>{block.body}</p>
                </div>
                <div className="que-zigzag-visual">{block.visual}</div>
              </section>
            </Reveal>
          </div>
        );
      })}
    </div>
  );
}

/* =========================================================================
 * CompareTable — dark card, mono headers, coral QUE column, hairlines.
 * ========================================================================= */

/**
 * The comparison table. Column headers are JetBrains Mono (pinned by the
 * copy contract), the QUE column carries coral check states, the legacy
 * column renders in muted text — and the whole block is a GlassTile, so
 * the material stays in the closed set.
 */
export function CompareTable({
  rows,
  columns,
}: {
  rows: CompareRow[];
  columns?: { need: string; legacy: string; que: string };
}) {
  if (rows.length === 0) return null;
  const headers = columns ?? { need: "Your need", legacy: "Legacy tooling", que: "QUE" };
  return (
    <div className="que-compare-wrap" role="region" aria-label="Platform comparison">
      <table
        className="que-compare-table"
        aria-label={`${headers.que} compared with ${headers.legacy}`}
      >
        <thead>
          <tr>
            <th scope="col">{headers.need}</th>
            <th scope="col" className="que-compare-head--legacy">
              {headers.legacy}
            </th>
            <th scope="col" className="que-compare-head--que">
              {headers.que}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={`${row.need}-${i}`}>
              <td>{row.need}</td>
              <td className="que-compare-cell--legacy">{row.legacy}</td>
              <td className="que-compare-cell--que">{row.que}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* =========================================================================
 * StatBand — count-up numbers on hairline-divided columns.
 * ========================================================================= */

/**
 * The stats band. Three (or more) count-up numbers on hairline-divided
 * columns — the numbers animate with the count-up contract (one shot,
 * reduced-motion final value) and live aqua is only permitted on
 * real-time stat contexts (hue placement law).
 */
export function StatBand({ stats }: { stats: Stat[] }) {
  if (stats.length < SKELETON_PROPORTIONS.statsMinColumns) return null;
  return (
    <div className="que-stat-band" role="group" aria-label="Platform statistics">
      {stats.map((stat, i) => (
        <div key={`${stat.label}-${i}`} className="que-hairline-divider" style={{ flex: 1 }}>
          <div className="que-stat-number">
            <CountUp
              target={parseStatTarget(stat.value).target}
              suffix={parseStatTarget(stat.value).suffix}
            />
          </div>
          <div className="que-stat-label">{stat.label}</div>
          {stat.note && <div className="que-stat-note">{stat.note}</div>}
        </div>
      ))}
    </div>
  );
}

/* =========================================================================
 * TestimonialWall — evidence-gated quotes (R3.2 contract honored here).
 * ========================================================================= */

/**
 * The testimonial wall. Only evidence-gated quotes may render — every
 * quote must carry a `source` traceable to a seeded demo capture.
 * Fabricated social proof is banned by the public-narrative audit and
 * this component enforces the same rule at render time.
 */
export type EvidenceQuote = Faq & { attribution: string; source: string };

export function TestimonialWall({ quotes }: { quotes: EvidenceQuote[] }) {
  const gated = quotes.filter((q) => q.source && q.attribution);
  if (gated.length === 0) {
    return (
      <p className="que-testimonial-empty" role="status">
        No evidence-gated testimonials yet — quotes appear only when a seeded-demo capture backs
        them.
      </p>
    );
  }
  return (
    <div className="que-testimonial-wall" role="list" aria-label="Customer evidence">
      {gated.map((q, i) => (
        <blockquote key={`${q.q}-${i}`} className="que-testimonial-card" role="listitem">
          <p className="que-testimonial-text">{q.a}</p>
          <footer className="que-testimonial-attribution">
            <span className="que-testimonial-name">{q.attribution}</span>
            <span className="que-testimonial-source">{q.source}</span>
          </footer>
        </blockquote>
      ))}
    </div>
  );
}

/* =========================================================================
 * FinalCta — the peak-end block: most visually generous CTA on the page.
 * ========================================================================= */

/**
 * The FAQ + final CTA block. The final CTA is the peak-end of the page —
 * the most visually generous section on the whole page, with the aurora
 * wash confined to its sanctioned scope and exactly one primary action
 * button (action blue, consistent).
 */
export function FinalCta({
  heading,
  body,
  primaryLabel,
  primaryHref,
  secondaryLabel,
  secondaryHref,
  faqs,
}: {
  heading: string;
  body: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel?: string;
  secondaryHref?: string;
  faqs?: Faq[];
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  return (
    <section className="que-final-cta" aria-label={heading}>
      {faqs && faqs.length > 0 && (
        <div className="que-faq-list">
          {faqs.map((faq, i) => (
            <div key={`${faq.q}-${i}`} className="que-faq-item">
              <button
                type="button"
                className="que-faq-question"
                aria-expanded={openIndex === i}
                aria-controls={`que-faq-answer-${i}`}
                onClick={() => setOpenIndex(openIndex === i ? null : i)}
              >
                {faq.q}
              </button>
              {openIndex === i && (
                <div id={`que-faq-answer-${i}`} className="que-faq-answer">
                  <p>{faq.a}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="que-final-cta__panel">
        <h2 className="que-final-cta__heading">{heading}</h2>
        <p className="que-final-cta__body">{body}</p>
        <div className="que-final-cta__actions">
          <a href={primaryHref} className="que-final-cta__primary">
            {primaryLabel}
          </a>
          {secondaryLabel && secondaryHref && (
            <a href={secondaryHref} className="que-final-cta__secondary">
              {secondaryLabel}
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

/* =========================================================================
 * PricingCards — three cards, featured 4% taller with glow border.
 * ========================================================================= */

export type PricingCard = {
  name: string;
  price: string;
  period: string;
  blurb: string;
  features: string[];
  featured?: boolean;
  cta: { label: string; href: string };
};

/**
 * The pricing block. Three cards; the featured card renders 4% taller with
 * the energy-glow border (the single sanctioned violet delight moment on
 * the pricing page). Prices render in JetBrains Mono per the copy contract.
 */
export function PricingCards({ cards }: { cards: PricingCard[] }) {
  if (cards.length === 0) return null;
  return (
    <div className="que-pricing-grid" role="list" aria-label="Pricing plans">
      {cards.map((card) => (
        <div
          key={card.name}
          className={`que-pricing-card ${card.featured ? "que-pricing-card--featured" : ""}`}
          style={
            card.featured
              ? {
                  minHeight: `calc(100% * ${1 + SKELETON_PROPORTIONS.pricingFeaturedTallerPct / 100})`,
                }
              : undefined
          }
          role="listitem"
        >
          <div className="que-pricing-name">{card.name}</div>
          <div className="que-pricing-price">
            <span className="que-pricing-amount">{card.price}</span>
            <span className="que-pricing-period">{card.period}</span>
          </div>
          <p className="que-pricing-blurb">{card.blurb}</p>
          <ul className="que-pricing-features">
            {card.features.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <a href={card.cta.href} className="que-pricing-cta">
            {card.cta.label}
          </a>
        </div>
      ))}
    </div>
  );
}
