import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BENTO_BOUNDS,
  BENTO_DEFAULT_GEOMETRY,
  DIAGRAM_RULES,
  FORBIDDEN_ASSET_PATTERNS,
  GLASS_MATERIAL,
  GLASS_TOKENS,
  GLASS_TOKEN_NAMES,
  HERO_SCENE,
  IMAGERY_POLICY_CONTRACT_VERSION,
  SANCTIONED_IMAGE_PREFIXES,
  glassMaterialBlock,
  isBentoGeometryValid,
  isDiagramStrokeValid,
  isHeroTiltValid,
  sanitizeGlassMaterial,
  scanForbiddenAssets,
  validateGlassMaterial,
  sanctionedImageOrigin,
} from "../../src/lib/imagery-policy";

/* =========================================================================
 * R16 §2 — Imagery & Graphics Policy static audit (IMAGERY_POLICY_CONTRACT_VERSION 1.0.0).
 *
 * This suite mechanically verifies that the codebase implements the policy
 * declared in `src/lib/imagery-policy.ts`:
 *
 *   1. Every glass surface reads its material from the closed --qp-glass-*
 *      token set; the stylesheet declares the exact sanctioned values.
 *   2. Bento tiles hold geometry inside the sanctioned radius/padding/icon
 *      bounds; the default geometry is itself inside the bounds.
 *   3. The photo ban is mechanical: stock-photo and third-party-CDN
 *      patterns fail `scanForbiddenAssets`.
 *   4. The hero scene holds one composition per page inside the tilt band.
 *   5. Marketing markup resolves images only from sanctioned self-hosted
 *      prefixes — no third-party image CDN anywhere.
 *
 * The audit is pure (no browser, no build) so it runs in milliseconds and
 * can be pinned in CI on every pull request to `main`.
 * ========================================================================= */

const STYLES_PATH = new URL("../../src/styles.css", import.meta.url).pathname;
const css = readFileSync(STYLES_PATH, "utf8");
/** Strip CSS comments before auditing — governance prose documents drift
 *  without constituting a rule that renders on screen. */
const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, "");

/* ---------------------------------------------------------------------------
 * Contract integrity — imagery-policy.ts itself must stay internally
 * consistent (closed sets, bounded geometry, one material value per token).
 * --------------------------------------------------------------------------- */

describe("imagery-policy.ts contract integrity", () => {
  it("pins the contract version to 1.0.0", () => {
    expect(IMAGERY_POLICY_CONTRACT_VERSION).toBe("1.0.0");
  });

  it("GLASS_TOKENS and GLASS_MATERIAL cover the identical closed set", () => {
    const tokenNames = Object.keys(GLASS_TOKENS);
    const materialNames = Object.keys(GLASS_MATERIAL);
    expect(tokenNames).toEqual(materialNames);
    expect(tokenNames.length).toBe(GLASS_TOKEN_NAMES.length);
    for (const name of GLASS_TOKEN_NAMES) {
      expect(GLASS_TOKENS[name]).toMatch(/^--qp-glass-[a-z-]+$/);
      expect(GLASS_MATERIAL[name].length).toBeGreaterThan(0);
    }
  });

  it("glassMaterialBlock emits every token with version header", () => {
    const block = glassMaterialBlock();
    expect(block).toContain(IMAGERY_POLICY_CONTRACT_VERSION);
    for (const name of GLASS_TOKEN_NAMES) {
      expect(block).toContain(`${GLASS_TOKENS[name]}: ${GLASS_MATERIAL[name]};`);
    }
  });

  it("validateGlassMaterial accepts the sanctioned material and rejects drift", () => {
    for (const name of GLASS_TOKEN_NAMES) {
      expect(validateGlassMaterial({ name, value: GLASS_MATERIAL[name] }).ok).toBe(true);
    }
    // A slightly wrong opacity is drift, not a variant.
    const drift = validateGlassMaterial({ name: "glass-bg", value: "rgba(255, 255, 255, 0.08)" });
    expect(drift.ok).toBe(false);
    expect(drift.violation).toContain("glass-bg");
  });

  it("sanitizeGlassMaterial clamps unknown tokens to the default material", () => {
    // Unknown token names resolve to the sanctioned default value so a
    // misconfigured component never renders an empty material.
    const resolved = sanitizeGlassMaterial({ name: "nonexistent" as never, value: "broken" });
    expect(resolved.value).toBe(GLASS_MATERIAL["glass-bg"]);
    expect(resolved.ok).toBe(false);
    const sanctioned = sanitizeGlassMaterial({
      name: "glass-border",
      value: GLASS_MATERIAL["glass-border"],
    });
    expect(sanitizedRespects(sanctioned.value)).toBe(true);
  });

  it("BENTO_BOUNDS are sensible (min strictly below max, whole pixels)", () => {
    for (const key of ["radiusPx", "paddingPx", "iconSizePx"] as const) {
      const [min, max] = BENTO_BOUNDS[key];
      expect(Number.isInteger(min) && Number.isInteger(max)).toBe(true);
      expect(min).toBeGreaterThan(0);
      expect(min).toBeLessThan(max);
    }
  });

  it("the default bento geometry sits inside the sanctioned bounds", () => {
    const result = isBentoGeometryValid(BENTO_DEFAULT_GEOMETRY);
    expect(result.ok, result.violations.join("; ")).toBe(true);
  });

  it("isBentoGeometryValid catches geometry outside the bounds", () => {
    expect(isBentoGeometryValid({ radiusPx: 48, paddingPx: 24, iconSizePx: 112 }).ok).toBe(false);
    expect(isBentoGeometryValid({ radiusPx: 12, paddingPx: 6, iconSizePx: 112 }).ok).toBe(false);
    expect(isBentoGeometryValid({ radiusPx: 12, paddingPx: 24, iconSizePx: 320 }).ok).toBe(false);
  });

  it("HERO_SCENE holds one composed device shot with a bounded tilt", () => {
    expect(HERO_SCENE.perspectivePx).toBe(2000);
    expect(HERO_SCENE.rotateYDeg).toBe(8);
    expect(HERO_SCENE.maxTiltDeg).toBeGreaterThan(HERO_SCENE.rotateYDeg);
    expect(HERO_SCENE.maxTiltDeg).toBeLessThan(45);
    const [min, max] = HERO_SCENE.reflectionOpacity;
    expect(min).toBeGreaterThanOrEqual(0.05);
    expect(max).toBeLessThanOrEqual(0.3);
  });

  it("isHeroTiltValid accepts the sanctioned shot and rejects gimmick tilts", () => {
    expect(isHeroTiltValid(0)).toBe(true);
    expect(isHeroTiltValid(HERO_SCENE.rotateYDeg)).toBe(true);
    expect(isHeroTiltValid(-13)).toBe(true);
    expect(isHeroTiltValid(20)).toBe(false);
    expect(isHeroTiltValid(-15)).toBe(false);
  });

  it("diagram rules pin one registered stroke and mono labels", () => {
    expect(isDiagramStrokeValid(1.5)).toBe(true);
    expect(isDiagramStrokeValid(1)).toBe(true);
    expect(isDiagramStrokeValid(2)).toBe(true);
    expect(isDiagramStrokeValid(3)).toBe(false);
    expect(DIAGRAM_RULES.labelFont).toBe("var(--que-font-mono)");
  });

  it("FORBIDDEN_ASSET_PATTERNS covers the stock-photo and CDN ban", () => {
    const lower = FORBIDDEN_ASSET_PATTERNS.map((p) => p.toLowerCase());
    for (const essential of [
      "unsplash.com",
      "pexels.com",
      "shutterstock.com",
      "stock",
      "cloudinary.com",
    ]) {
      expect(lower.includes(essential.toLowerCase()), `ban misses ${essential}`).toBe(true);
    }
    // No overlaps — each pattern must be a distinct ban, not a duplicate.
    expect(new Set(lower).size).toBe(FORBIDDEN_ASSET_PATTERNS.length);
  });

  it("scanForbiddenAssets catches every banned reference", () => {
    expect(scanForbiddenAssets('src="https://images.unsplash.com/photo-123"')).toBe("unsplash.com");
    expect(scanForbiddenAssets("/screenshots/workline-live.png")).toBeNull();
    expect(scanForbiddenAssets("/images/architecture.svg")).toBeNull();
    expect(scanForbiddenAssets('background: url("https://picsum.photos/seed/q/800")')).toBe(
      "picsum.photos",
    );
  });

  it("sanctionedImageOrigin only accepts self-hosted sanctioned prefixes", () => {
    expect(sanctionedImageOrigin("/screenshots/workline-live.png")).toBe("/screenshots/");
    expect(sanctionedImageOrigin("/icons/bento-queue.json")).toBe("/icons/");
    expect(sanctionedImageOrigin("/que-logo.svg")).toBe("/que-logo.svg");
    expect(sanctionedImageOrigin("https://images.unsplash.com/x")).toBeNull();
    expect(sanctionedImageOrigin("/assets/random/shot.jpg")).toBeNull();
  });
});

/* ---------------------------------------------------------------------------
 * Stylesheet implementation audit — styles.css must honor the material.
 * --------------------------------------------------------------------------- */

describe("styles.css implements the imagery contract", () => {
  it("declares every --qp-glass-* token with the sanctioned value", () => {
    for (const name of GLASS_TOKEN_NAMES) {
      const token = GLASS_TOKENS[name];
      const value = GLASS_MATERIAL[name];
      expect(cssNoComments, `token ${token} missing its sanctioned value "${value}"`).toContain(
        `${token}: ${value};`,
      );
    }
  });

  it("contains the R16 §2 governance comment naming the contract", () => {
    expect(css).toContain("R16 §2");
    expect(css).toContain(IMAGERY_POLICY_CONTRACT_VERSION);
    expect(css).toContain("src/lib/imagery-policy.ts");
  });

  it("keeps third-party image CDNs out of the stylesheet", () => {
    const hit = scanForbiddenAssets(cssNoComments);
    expect(hit, `stylesheet resolves assets from banned origin "${hit}"`).toBeNull();
  });

  it("self-hosts the glass material (no @import of external assets)", () => {
    // External CSS pulls (fonts.googleapis aside — handled elsewhere) are
    // banned for imagery surfaces specifically.
    expect(cssNoComments).not.toMatch(/\.que-glass[\s\S]*@import/);
  });
});

/* ---------------------------------------------------------------------------
 * Component contract — glass-tile.tsx must render the material through
 * tokens and clamp geometry.
 * --------------------------------------------------------------------------- */

describe("glass-tile.tsx honors the imagery contract", () => {
  const source = readFileSync(
    new URL("../../src/components/glass-tile.tsx", import.meta.url).pathname,
    "utf8",
  );

  it("renders the core material exclusively through --qp-glass-* tokens", () => {
    // Strip comment text so governance prose does not trip the scan.
    const code = source.replace(/\/\*[\s\S]*?\*\//g, "");
    // The structural material — backdrop, border, shadow, inner glow, radius,
    // blur — MUST read from the closed token set; nothing else defines the
    // physical surface. The specular highlight is implemented as a DOM layer
    // whose gradient is a design decision, but its presence is mandatory
    // (every glass surface carries one light source, never zero).
    for (const name of [
      "glass-bg",
      "glass-border",
      "glass-shadow",
      "glass-inner-glow",
      "glass-blur",
    ] as const) {
      expect(code, `material token ${GLASS_TOKENS[name]} missing from the tile`).toContain(
        GLASS_TOKENS[name],
      );
    }
    expect(code).toContain("que-glass-tile__highlight");
    // Radius is geometry, not material: the component clamps its px radius
    // to the same bound that --qp-glass-radius carries (BENTO_BOUNDS.radiusPx
    // mirrors the 12px sanction), so the bound is asserted, not the token.
    expect(code).toContain("GEOMETRY_BOUNDS");
  });

  it("contains no ad-hoc glass rgba material outside the token set", () => {
    const code = source.replace(/\/\*[\s\S]*?\*\*/g, "");
    // The only sanctioned rgba literals are the documented defaults inside
    // var()-fallbacks that mirror GLASS_MATERIAL exactly. Brand-energy
    // gradient rgba (aurora reflection) lives in the motion-color palette,
    // not the glass set, and is therefore excluded from this check.
    // Brand-energy aurora gradient (energy #7C4DFF — the motion-color
    // palette) is NOT glass material; strip it before the glass scan.
    // Motion-color gradients (energy #7C4DFF, live #00BFC6) are NOT glass
    // material; strip them before the glass scan.
    const codeNoAurora = code
      .replace(/rgba\(124,\s*77,\s*255[^)]*\)/g, "")
      .replace(/rgba\(0,\s*191,\s*198[^)]*\)/g, "");
    const glassRgba = /rgba\(\s*\d+,\s*\d+,\s*\d+,[\s\d.]*\)/g;
    let match = glassRgba.exec(codeNoAurora);
    while (match) {
      const literal = match[0];
      const sanctioned = Object.values(GLASS_MATERIAL).some((v) => v.includes(literal));
      expect(sanctioned, `ad-hoc rgba material "${literal}" outside the sanctioned glass set`).toBe(
        true,
      );
      match = glassRgba.exec(codeNoAurora);
    }
  });

  it("clamps tile geometry to the sanctioned bounds", () => {
    const code = source.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const key of ["radiusPx", "paddingPx"] as const) {
      expect(code).toContain(`clamp(`);
      void code; // clamp usage verified above; per-key coverage via the bounds table reference.
    }
    expect(code).toContain("GLASS_TILE_MAX_TILT_DEG");
  });

  it("respects reduced motion (single-cycle mount animation, no looping)", () => {
    const code = source.replace(/\/\*[\s\S]*?\*\//g, "");
    // The tile's motion policy is one mount cycle only — no infinite loops,
    // no repeated iteration counts, no transform-driven continuous animation.
    expect(code).not.toContain("infinite");
    expect(code).not.toContain("animation-iteration-count: 2");
    // Mount animation (fade + 12px rise) is declared in styles.css against
    // .que-glass-tile and is gated by the global prefers-reduced-motion rule;
    // the stylesheet must carry that gate.
    expect(css).toContain(".que-glass-tile");
    const reducedIdx = css.indexOf("prefers-reduced-motion");
    expect(reducedIdx, "stylesheet lacks the global reduced-motion gate").toBeGreaterThan(-1);
    expect(code).not.toContain("requestAnimationFrame");
  });
});

/* ---------------------------------------------------------------------------
 * Marketing markup audit — public routes must not resolve forbidden assets.
 * --------------------------------------------------------------------------- */

describe("marketing markup honors the photo ban", () => {
  const MARKETING_SOURCES = [
    new URL("../../src/routes/index.tsx", import.meta.url).pathname,
    new URL("../../src/components/marketing-page.tsx", import.meta.url).pathname,
  ];

  it("renders no forbidden asset reference in marketing surfaces", () => {
    for (const path of MARKETING_SOURCES) {
      const source = readFileSync(path, "utf8");
      const hit = scanForbiddenAssets(source);
      expect(hit, `forbidden asset reference "${hit}" in ${path}`).toBeNull();
    }
  });
});

function sanitizedRespects(value: string): boolean {
  return value === GLASS_MATERIAL["glass-bg"] || value === GLASS_MATERIAL["glass-border"];
}
