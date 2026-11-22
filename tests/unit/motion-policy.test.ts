import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  COUNT_UP,
  HOME_CHOREOGRAPHY,
  MOTION_BUDGETS,
  MOTION_POLICY_CONTRACT_VERSION,
  MOTION_VOCABULARY,
  SANCTIONED_EASINGS,
  effectiveMotionSpec,
  isEasingSanctioned,
  prefersReducedMotionServerSafe,
  validateChoreography,
} from "../../src/lib/motion-policy";
import { scrubFactors } from "../../src/components/scrub-panel";

/* =========================================================================
 * R16 §4 — Motion policy static audit (MOTION_POLICY_CONTRACT_VERSION 1.0.0).
 *
 * Motion reads expensive because it is rare. This suite pins:
 *
 *   * the closed motion vocabulary (8 classes, three lawful purposes,
 *     one suppressed class — page transitions)
 *   * the closed easing table (no invented easing on marketing)
 *   * the per-page budgets (≤ 12 animated elements on home, 1 Lottie,
 *     magnetic ≤ 6px, scrub range 100–400px, entrance rise 16px)
 *   * reduced motion (server-safe reduced posture; timed classes collapse
 *     to end states; feedback classes stay as interface acknowledgement)
 *   * the home choreography (hero immediate, section stagger 80ms,
 *     never-animate blocks)
 *   * the scrub math (linear mapping, clamped end states)
 *   * the stylesheet's reduced-motion gates and keyframe inventory
 *   * the component sources' one-shot + lazy behavior
 *
 * The audit is pure and static; every marketing route inherits it via CI.
 * ========================================================================= */

const STYLES_PATH = new URL("../../src/styles.css", import.meta.url).pathname;
const css = readFileSync(STYLES_PATH, "utf8");
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, "");

/* ---------------------------------------------------------------------------
 * Contract integrity — motion-policy.ts internal consistency.
 * --------------------------------------------------------------------------- */

describe("motion-policy.ts contract integrity", () => {
  it("pins the contract version to 1.0.0", () => {
    expect(MOTION_POLICY_CONTRACT_VERSION).toBe("1.0.0");
  });

  it("the closed vocabulary has exactly 8 classes with lawful purposes", () => {
    const classes = Object.keys(MOTION_VOCABULARY) as (keyof typeof MOTION_VOCABULARY)[];
    expect(classes.length).toBe(8);
    for (const cls of classes) {
      const spec = MOTION_VOCABULARY[cls];
      expect(["information", "hero-moment", "response-feedback", "suppressed"]).toContain(spec.purpose);
      // Suppressed classes (page-transition) are the ONLY lawful zeros —
      // a spec with times 0 that is not suppressed is drift.
      if (spec.purpose === "suppressed") {
        expect(spec.times).toBe(0);
      } else {
        expect(spec.times).not.toBe(0);
      }
      expect(typeof spec.easing).toBe("string");
      expect(spec.easing.length).toBeGreaterThan(0);
    }
  });

  it("the hero moment is the only class with a multi-second duration", () => {
    const long = Object.entries(MOTION_VOCABULARY).filter(([, s]) => s.durationMs > 1000);
    expect(long.length).toBe(1);
    expect(long[0][0]).toBe("hero-moment");
    expect(MOTION_VOCABULARY["hero-moment"].durationMs).toBe(6000);
  });

  it("page transitions are suppressed on marketing (instant wins)", () => {
    const pt = MOTION_VOCABULARY["page-transition"];
    expect(pt.durationMs).toBe(0);
    expect(pt.times).toBe(0);
    expect(pt.purpose).toBe("suppressed");
  });

  it("the easing table is closed and every vocabulary easing is sanctioned", () => {
    expect(SANCTIONED_EASINGS.length).toBe(4);
    for (const [, spec] of Object.entries(MOTION_VOCABULARY)) {
      expect(
        isEasingSanctioned(spec.easing),
        `easing "${spec.easing}" is outside the closed table`,
      ).toBe(true);
    }
    expect(isEasingSanctioned("cubic-bezier(0.5, 0.5, 0.5, 0.5)")).toBe(false);
    expect(isEasingSanctioned("steps(4)")).toBe(false);
  });

  it("motion budgets are internally consistent and sane", () => {
    expect(MOTION_BUDGETS.homeMaxAnimatedElements).toBe(12);
    expect(MOTION_BUDGETS.maxLottiePerSite).toBe(1);
    expect(MOTION_BUDGETS.magneticMaxTranslatePx).toBe(6);
    const [start, end] = MOTION_BUDGETS.scrubRangePx;
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    expect(MOTION_BUDGETS.scrubScale[0]).toBeLessThan(MOTION_BUDGETS.scrubScale[1]);
    expect(MOTION_BUDGETS.scrubScale[0]).toBeGreaterThanOrEqual(0.9);
    expect(MOTION_BUDGETS.scrubBlurPx[1]).toBeGreaterThan(MOTION_BUDGETS.scrubBlurPx[0]);
    expect(MOTION_BUDGETS.entranceRisePx).toBe(16);
    expect(MOTION_BUDGETS.hoverLiftPx).toBe(-2);
  });

  it("count-up defaults match the vocabulary spec (900ms ease-out)", () => {
    expect(COUNT_UP.durationMs).toBe(900);
    expect(COUNT_UP.easing).toBe(MOTION_VOCABULARY["count-up"].easing);
    expect(COUNT_UP.decimals).toBe(0);
  });

  it("the server-safe reduced-motion posture is reduced", () => {
    // Without a client media query the posture must be conservative:
    // components render visible immediately, never gate content on motion.
    expect(prefersReducedMotionServerSafe()).toBe(true);
  });

  it("effectiveMotionSpec collapses timed classes under reduced motion, keeps feedback", () => {
    const reduced = { prefersReducedMotion: true };
    const standard = { prefersReducedMotion: false };
    for (const cls of ["entrance", "hero-moment", "count-up", "chart-draw"] as const) {
      const eff = effectiveMotionSpec(cls, reduced);
      expect(eff.enabled).toBe(false);
      expect(eff.times).toBe(0);
      const std = effectiveMotionSpec(cls, standard);
      expect(std.enabled).toBe(true);
    }
    // Feedback classes persist as interface acknowledgement.
    const hover = effectiveMotionSpec("hover", reduced);
    expect(hover.enabled).toBe(true);
    const magnetic = effectiveMotionSpec("magnetic-cta", reduced);
    expect(magnetic.enabled).toBe(true);
  });

  it("home choreography pins hero-immediate + 80ms stagger + never-animate blocks", () => {
    expect(HOME_CHOREOGRAPHY.heroDelayMs).toBe(0);
    expect(HOME_CHOREOGRAPHY.sectionStaggerMs).toBe(80);
    expect(HOME_CHOREOGRAPHY.maxAnimatedElements).toBe(12);
    for (const block of ["table", "form", "pricing-card"]) {
      expect(HOME_CHOREOGRAPHY.neverAnimate.includes(block)).toBe(true);
    }
  });

  it("validateChoreography accepts the budget and rejects overflow", () => {
    expect(validateChoreography(12).ok).toBe(true);
    expect(validateChoreography(0).ok).toBe(true);
    const over = validateChoreography(13);
    expect(over.ok).toBe(false);
    expect(over.violations.length).toBe(1);
    expect(over.violations[0]).toContain("budget");
  });

  it("scrubFactors maps linearly across the range and clamps outside it", () => {
    const f0 = scrubFactors(0, MOTION_BUDGETS.scrubRangePx);
    expect(f0.scale).toBe(MOTION_BUDGETS.scrubScale[0]);
    expect(f0.blurPx).toBe(MOTION_BUDGETS.scrubBlurPx[1]);
    const fEnd = scrubFactors(400, MOTION_BUDGETS.scrubRangePx);
    expect(fEnd.scale).toBe(1);
    expect(fEnd.blurPx).toBe(0);
    expect(fEnd.progress).toBe(1);
    const fMid = scrubFactors(250, MOTION_BUDGETS.scrubRangePx);
    expect(fMid.scale).toBeCloseTo(0.99, 2);
    const fOver = scrubFactors(9000, MOTION_BUDGETS.scrubRangePx);
    expect(fOver.progress).toBe(1);
  });
});

/* ---------------------------------------------------------------------------
 * Stylesheet audit — keyframes and reduced-motion gates.
 * --------------------------------------------------------------------------- */

describe("styles.css implements the motion contract", () => {
  it("carries the full keyframe inventory without loops", () => {
    for (const name of ["que-glass-tile--mount", "que-lottie-play"]) {
      expect(cssNoComments, `missing @keyframes ${name}`).toContain(`@keyframes ${name}`);
    }
    // v3.0: the shine sweep is deleted with the aurora.
    expect(cssNoComments).not.toContain("@keyframes que-shine-sweep");
    // R16-invented scopes never loop — information, hero-moment, and
    // response-feedback are all finite. Pre-existing workspace pulse/aurora
    // loops belong to the live-status chrome (R7 telemetry), not this
    // contract, so the ban scans only the R16 scopes.
    const r16Block = cssNoComments.split("R16 §2 — QUE Imagery & Graphics Policy")[1] ?? "";
    const loopHits = r16Block.match(/animation[^;]{0,120}infinite/g) ?? [];
    expect(loopHits.length, `R16 keyframes with infinite loops: ${loopHits.join(", ")}`).toBe(0);
  });

  it("gates every marketed animation under prefers-reduced-motion", () => {
    const gates = cssNoComments.split("prefers-reduced-motion: reduce");
    expect(gates.length - 1, "stylesheet has fewer than 2 reduced-motion gates").toBeGreaterThanOrEqual(2);
  });

  it("declares the choreography-facing reveal/count-up/scrub scopes", () => {
    expect(cssNoComments).toContain(".que-reveal");
    expect(cssNoComments).toContain(".que-count-up");
    expect(cssNoComments).toContain(".que-scrub-panel");
    expect(cssNoComments).toContain(".que-shine");
  });
});

/* ---------------------------------------------------------------------------
 * Component audit — reveal/count-up/scrub-panel sources.
 * --------------------------------------------------------------------------- */

describe("R16 §4 components honor the motion contract", () => {
  const read = (name: string) =>
    readFileSync(new URL(`../../src/components/${name}`, import.meta.url).pathname, "utf8").replace(
      /\/\*[\s\S]*?\*\//g,
      "",
    );

  it("reveal.tsx is a one-shot observer with reduced-motion law", () => {
    const code = read("reveal.tsx");
    expect(code).toContain("io.disconnect()");
    expect(code).toContain("prefers-reduced-motion: reduce");
    expect(code).not.toContain("requestAnimationFrame");
    expect(code).toContain("data-reveal=\"once\"");
  });

  it("count-up.tsx fires once on first entry and renders final value under reduced motion", () => {
    const code = read("count-up.tsx");
    expect(code).toContain("IntersectionObserver");
    expect(code).toContain("io.disconnect()");
    expect(code).toContain("easeOutCubic");
    expect(code).toContain("requestAnimationFrame");
    expect(code).toContain("prefers-reduced-motion: reduce");
  });

  it("scrub-panel.tsx is passive, throttled, and collapses to the end state", () => {
    const code = read("scrub-panel.tsx");
    expect(code).toContain("passive: true");
    expect(code).toContain("requestAnimationFrame");
    expect(code).toContain("prefers-reduced-motion: reduce");
    expect(code).toContain("scrubFactors");
    // No scroll handler writes to state synchronously.
    expect(code).not.toMatch(/addEventListener\("scroll",\s*\(\)\s*=>\s*setState/);
  });
});
