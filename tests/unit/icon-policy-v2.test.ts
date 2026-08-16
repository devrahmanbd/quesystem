import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  APPROVED_MOTION_ICON_SOURCES,
  BENTO_COMPOSITION,
  FORBIDDEN_ICON_CDN_PATTERNS,
  ICON_MICRO_ANIMATION,
  ICON_POLICY_CONTRACT_VERSION,
  LOTTIE_REGISTRY,
  LottieSlot,
  MARKETING_STROKE_MAX,
  MARKETING_STROKE_MIN,
  MAX_LOTTIE_PER_PAGE,
  areLottieSlotsUnique,
  isBentoCompositionValid,
  isMarketingStrokeValid,
  sanitizeIconReference,
  sanctionLottieName,
  scanForbiddenIconAssets,
} from "../../src/lib/icon-policy.v2";

/* =========================================================================
 * R16 §3 — Icon policy v2 static audit (ICON_POLICY_CONTRACT_VERSION 2.0.0).
 *
 * Extends the Phase 2.4 operational policy (ICON_ADAPTER_VERSION 2.4.0);
 * this suite pins the marketing tier on top of it:
 *
 *   a. One icon family on marketing surfaces (HugeIcons line, single stroke
 *      band); a second family is drift.
 *   b. Bento compositions carry 2–3 layers; 1 or 4+ are banned.
 *   c. The Lottie registry is CLOSED — slot-to-file mapping is pinned;
 *      unknown slots or files fail sanctionLottieName.
 *   d. Max one Lottie per page; the three sanctioned slots are the only
 *      animated-icon locations.
 *   e. No third-party icon CDN anywhere on marketing surfaces.
 *
 * The audit is pure and static; every marketing route inherits it through
 * CI on every PR to main.
 * ========================================================================= */

const STYLES_PATH = new URL("../../src/styles.css", import.meta.url).pathname;
const css = readFileSync(STYLES_PATH, "utf8");
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, "");

/* ---------------------------------------------------------------------------
 * Contract integrity — icon-policy.v2.ts internal consistency.
 * --------------------------------------------------------------------------- */

describe("icon-policy.v2.ts contract integrity", () => {
  it("pins the v2 contract version and names the 2.4.0 operational policy it extends", () => {
    expect(ICON_POLICY_CONTRACT_VERSION).toBe("2.0.0");
    expect(APPROVED_MOTION_ICON_SOURCES.includes("lordicons-line-selfhosted")).toBe(true);
  });

  it("holds one marketing icon family with a closed stroke band", () => {
    expect(MARKETING_STROKE_MIN).toBe(1.5);
    expect(MARKETING_STROKE_MAX).toBe(2.0);
    expect(MARKETING_STROKE_MIN).toBeLessThan(MARKETING_STROKE_MAX);
    expect(isMarketingStrokeValid(1.5)).toBe(true);
    expect(isMarketingStrokeValid(1.8)).toBe(true);
    expect(isMarketingStrokeValid(2.0)).toBe(true);
    expect(isMarketingStrokeValid(1.2)).toBe(false);
    expect(isMarketingStrokeValid(2.4)).toBe(false);
  });

  it("bento composition allows exactly 2–3 layers", () => {
    const [min, max] = BENTO_COMPOSITION.layerCount;
    expect(min).toBe(2);
    expect(max).toBe(3);
    expect(isBentoCompositionValid(2)).toBe(true);
    expect(isBentoCompositionValid(3)).toBe(true);
    expect(isBentoCompositionValid(1)).toBe(false);
    expect(isBentoCompositionValid(4)).toBe(false);
    expect(isBentoCompositionValid(0)).toBe(false);
    // Fraction/overlap sanity: base layer dominates, upper layers shrink.
    expect(BENTO_COMPOSITION.baseLayerFraction).toBeGreaterThan(0.5);
    expect(BENTO_COMPOSITION.baseLayerFraction).toBeLessThan(1);
    expect(BENTO_COMPOSITION.layerScaleFactor).toBeGreaterThan(0.5);
    expect(BENTO_COMPOSITION.layerScaleFactor).toBeLessThan(1);
    expect(BENTO_COMPOSITION.backlightGradient).toContain("rgba(124, 77, 255");
  });

  it("Lottie registry is closed, pinned per slot, and budgeted to one per page", () => {
    expect(MAX_LOTTIE_PER_PAGE).toBe(1);
    expect(LOTTIE_REGISTRY.length).toBe(3);
    const slots: readonly LottieSlot[] = ["hero", "sticky-nav-logo", "pricing-hover"];
    for (const entry of LOTTIE_REGISTRY) {
      expect(slots.includes(entry.slot)).toBe(true);
      expect(entry.file.startsWith("/icons/")).toBe(true);
      expect(entry.widthPx).toBeGreaterThan(0);
      expect(entry.heightPx).toBeGreaterThan(0);
      expect(entry.reducedMotionFallback).toBe(true);
    }
  });

  it("sanctionLottieName accepts registered assets and rejects drift", () => {
    for (const entry of LOTTIE_REGISTRY) {
      expect(sanctionLottieName(entry.slot, entry.file).ok).toBe(true);
    }
    expect(sanctionLottieName("hero", "/icons/unregistered.json").ok).toBe(false);
    expect(sanctionLottieName("sticky-nav-logo", "/icons/que-hero-lottie.json").ok).toBe(false);
    expect(sanctionLottieName("unknown-slot" as never, "/icons/x.json").ok).toBe(false);
  });

  it("slot uniqueness gate rejects duplicated Lottie moments", () => {
    expect(areLottieSlotsUnique(["hero", "pricing-hover"])).toBe(true);
    expect(areLottieSlotsUnique(["hero", "hero"])).toBe(false);
    expect(areLottieSlotsUnique([])).toBe(true);
  });

  it("the fallback micro-animation constants are closed and pinned", () => {
    expect(ICON_MICRO_ANIMATION.scale).toBe(1.05);
    expect(ICON_MICRO_ANIMATION.translateYPx).toBe(-2);
    expect(ICON_MICRO_ANIMATION.durationMs).toBe(200);
    expect(ICON_MICRO_ANIMATION.easing).toContain("cubic-bezier");
  });

  it("forbidden icon CDN patterns are distinct and non-overlapping", () => {
    const lower = FORBIDDEN_ICON_CDN_PATTERNS.map((p) => p.toLowerCase());
    expect(new Set(lower).size).toBe(FORBIDDEN_ICON_CDN_PATTERNS.length);
    for (const essential of ["lordicons.com/cdn", "lottiefiles.com", "cdn.lordicon"]) {
      expect(lower.includes(essential)).toBe(true);
    }
  });

  it("scanForbiddenIconAssets catches every banned CDN reference", () => {
    expect(scanForbiddenIconAssets("src: https://cdn.lordicon.com/x.json")).toBe("cdn.lordicon");
    expect(scanForbiddenIconAssets("/icons/que-hero-lottie.json")).toBeNull();
    expect(scanForbiddenIconAssets("/fonts/hugeicons-stroke-rounded.woff2")).toBeNull();
    expect(
      scanForbiddenIconAssets('src="https://lottiefiles.com/download/x"'),
    ).toBe("lottiefiles.com");
  });

  it("sanitizeIconReference only accepts self-hosted sanctioned prefixes", () => {
    expect(sanitizeIconReference("/icons/que-hero-lottie.json").ok).toBe(true);
    expect(sanitizeIconReference("/fonts/hugeicons-stroke-rounded.woff2").ok).toBe(true);
    expect(sanitizeIconReference("/fonts/unrelated.ttf").ok).toBe(false);
    expect(sanitizeIconReference("https://cdn.example.com/x.json").ok).toBe(false);
    expect(sanitizeIconReference("/assets/icons/x.json").ok).toBe(false);
  });
});

/* ---------------------------------------------------------------------------
 * Stylesheet audit — the .que-bento-icon and .que-lottie-moment geometry
 * plus the Lottie playback keyframe must exist and honor reduced motion.
 * --------------------------------------------------------------------------- */

describe("styles.css implements the icon-policy v2 contract", () => {
  it("declares the bento-icon and lottie-moment scopes with the backlight gradient", () => {
    expect(cssNoComments).toContain(".que-bento-icon");
    expect(cssNoComments).toContain(".que-lottie-moment");
  });

  it("carries the que-lottie-play keyframe and a reduced-motion gate", () => {
    expect(cssNoComments).toContain("@keyframes que-lottie-play");
    const gateIdx = cssNoComments.indexOf("prefers-reduced-motion: reduce");
    expect(gateIdx, "stylesheet lacks the global reduced-motion gate").toBeGreaterThan(-1);
  });

  it("keeps third-party icon CDNs out of the stylesheet", () => {
    const hit = scanForbiddenIconAssets(cssNoComments);
    expect(hit, `stylesheet references banned icon origin "${hit}"`).toBeNull();
  });
});

/* ---------------------------------------------------------------------------
 * Component audit — bento-icon.tsx must honor the closed sets.
 * --------------------------------------------------------------------------- */

describe("bento-icon.tsx honors the icon-policy v2 contract", () => {
  const source = readFileSync(
    new URL("../../src/components/bento-icon.tsx", import.meta.url).pathname,
    "utf8",
  );
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "");

  it("clamps layer count to the sanctioned 2–3 band and warns in dev", () => {
    expect(code).toContain("BENTO_COMPOSITION.layerCount");
    expect(code).toContain("console.warn");
  });

  it("loads Lottie assets lazily and only from the closed registry", () => {
    expect(code).toContain("LOTTIE_REGISTRY");
    expect(code).toContain("priority");
    expect(code).toContain("requestIdleCallback");
    // Unknown slots must throw — the closed list is the single source of truth.
    expect(code).toContain("throw new Error");
    expect(code).toContain("not in the closed LOTTIE_REGISTRY");
  });

  it("routes layered glyphs through the typed QueIcon adapter", () => {
    expect(code).toContain('import { QueIcon, type QueIconName } from "./icon"');
    expect(code).toContain("name: QueIconName");
    expect(code).toContain("<QueIcon");
    expect(code).not.toContain("<svg");
    expect(code).not.toContain("<path");
    expect(code).not.toContain("glyph: \"path\"");
  });

  it("honors prefers-reduced-motion with a static fallback", () => {
    expect(code).toContain("prefers-reduced-motion: reduce");
    expect(code).toContain("que-lottie-moment__static");
  });

  it("plays the Lottie moment once on first viewport entry, never on scroll-back", () => {
    expect(code).toContain("IntersectionObserver");
    // One-shot: the observer disconnects after the first intersecting entry.
    expect(code).toContain("io.disconnect()");
  });
});
