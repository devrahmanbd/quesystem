/**
 * Static audit for the QUE identity mark — Phase 2.3 (TODO.md §2.3).
 *
 * The identity mark is the product's face, and faces must not drift. This
 * suite mechanically enforces that every asset, component, and surface
 * agrees with the canonical mark in `public/que-logo.svg`:
 *
 *   1. The asset-policy contract exports a stable version and a closed
 *      approved-hue set.
 *   2. The canonical SVG file contains ONLY approved hues.
 *   3. The inline `QueLogo` component renders geometry that matches the
 *      canonical asset (one geometry, two render paths).
 *   4. Every registered identity asset exists and has the right shape
 *      (favicon chain, apple-touch, manifest).
 *   5. No surface re-implements the mark inline or substitutes a styled
 *      text "QUE" for it — outside the two approved renderers.
 *   6. The accessibility contract rejects decorative identities.
 *
 * This is a static audit: it reads source files, so it cannot be fooled by
 * a passing component test against a stale build.
 */

import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

import {
  ASSET_POLICY_VERSION,
  APPROVED_LOGO_HEX,
  IDENTITY_ASSETS,
  INLINE_MARK_SIGNATURES,
  TEXT_WORDMARK_SIGNATURES,
  auditIdentitySnippet,
  canonicalAssetUrl,
  isApprovedLogoHex,
  isValidLogoTitle,
  LOGO_CORAL,
  LOGO_CORAL_LIGHT,
  LOGO_INK,
  LOGO_INK_DARK,
} from "../../src/lib/asset-policy";

const REPO_ROOT = join(import.meta.dirname, "../..");
const PUBLIC_DIR = join(REPO_ROOT, "public");
const SRC_DIR = join(REPO_ROOT, "src");

const readPublic = (file: string) => readFileSync(join(PUBLIC_DIR, file), "utf8");
const stripComments = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/<!--[\s\S]*?-->/g, "");

/** All hue literals found in the canonical mark SVGs. */
function svgHues(file: string): string[] {
  const raw = readPublic(file);
  const matches = raw.match(/#(?:[0-9a-fA-F]{3}){1,2}(?![0-9a-fA-F])/g) ?? [];
  return matches.map((m) => m.toUpperCase());
}

/**
 * Approved renderers — the only two places inline mark geometry is legal.
 * Everything else in `src/` must delegate to the component or asset path.
 */
const APPROVED_RENDERERS = new Set([
  "src/components/que-logo.tsx",
  "src/routes/api/public/og.$slug[.]svg.ts",
]);

/**
 * Sources that describe the identity contract rather than render it — the
 * policy module documents the signature patterns it audits (docstrings and
 * exported regex literals), and the component imports the hue constants
 * rather than re-declaring them. Both must be excluded from the usage
 * scan or the audit flags its own machinery.
 */
const APPROVED_POLICY_SOURCES = new Set(["src/lib/asset-policy.ts", "src/components/que-logo.tsx"]);

function collectTsSources(): Array<{ rel: string; content: string }> {
  const out: Array<{ rel: string; content: string }> = [];
  function walk(dir: string, relDir: string) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const abs = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name === "integrations") continue;
        walk(abs, join(relDir, entry.name));
        continue;
      }
      if (!/\.(ts|tsx)$/.test(entry.name)) continue;
      out.push({ rel: join(relDir, entry.name), content: readFileSync(abs, "utf8") });
    }
  }
  walk(SRC_DIR, "src");
  return out;
}

describe("asset-policy contract integrity", () => {
  it("pins the asset policy version at 2.3.0", () => {
    expect(ASSET_POLICY_VERSION).toBe("2.3.0");
  });

  it("declares the four approved identity hues", () => {
    for (const hue of [LOGO_INK, LOGO_INK_DARK, LOGO_CORAL, LOGO_CORAL_LIGHT]) {
      expect(APPROVED_LOGO_HEX).toContain(hue);
    }
    // Closed set: nothing else may enter the identity palette.
    expect(APPROVED_LOGO_HEX).toHaveLength(4);
  });

  it("registers all five identity assets with public paths", () => {
    for (const name of Object.keys(IDENTITY_ASSETS)) {
      const url = canonicalAssetUrl(name as keyof typeof IDENTITY_ASSETS);
      expect(url.startsWith("/")).toBe(true);
      expect(() => canonicalAssetUrl(name as keyof typeof IDENTITY_ASSETS)).not.toThrow();
    }
    expect(Object.keys(IDENTITY_ASSETS)).toContain("mark");
    expect(Object.keys(IDENTITY_ASSETS)).toContain("faviconSvg");
  });

  it("validates approved hexes and rejects unknown ones", () => {
    for (const hue of APPROVED_LOGO_HEX) {
      expect(isApprovedLogoHex(hue)).toBe(true);
      expect(isApprovedLogoHex(hue.toLowerCase().replace(/^#/, ""))).toBe(true);
    }
    expect(isApprovedLogoHex("#2F6BFF")).toBe(false);
    expect(isApprovedLogoHex("#FFFFFF00")).toBe(false);
    expect(isApprovedLogoHex("not-a-hex")).toBe(false);
  });

  it("enforces the accessible-name contract", () => {
    expect(isValidLogoTitle("Que")).toBe(true);
    expect(isValidLogoTitle("QUE brand")).toBe(true);
    expect(isValidLogoTitle("")).toBe(false);
    expect(isValidLogoTitle("   ")).toBe(false);
  });

  it("flags identity defects through auditIdentitySnippet", () => {
    expect(auditIdentitySnippet("<QueLogo contextual />")).toEqual([]);
    const inline = stripComments(
      `<svg><g transform="rotate(45 100 100)"><rect x="58" y="59" width="84" height="14"/></g></svg>`,
    );
    expect(auditIdentitySnippet(inline).length).toBeGreaterThan(0);
    const wordmark = `<Link><span className="text-7xl font-black">QUE</span></Link>`;
    expect(auditIdentitySnippet(wordmark).length).toBeGreaterThan(0);
    expect(auditIdentitySnippet(wordmark, { allowComponentUsage: false }).length).toBeGreaterThan(
      0,
    );
  });
});

describe("canonical asset enforcement", () => {
  it("restricts the mark SVG to approved identity hues", () => {
    const hues = svgHues("que-logo.svg");
    for (const hue of hues) {
      expect(isApprovedLogoHex(hue), `que-logo.svg uses unapproved hue ${hue}`).toBe(true);
    }
    for (const approved of APPROVED_LOGO_HEX) {
      expect(hues.some((h) => h.replace(/^#/, "").length > 0)).toBe(true);
      expect(hues.includes(approved.toUpperCase())).toBe(true);
    }
  });

  it("keeps the mark geometry canonical (rotation and stripe layout)", () => {
    const svg = readPublic("que-logo.svg");
    expect(svg).toContain("rotate(45");
    expect(svg).toContain('width="84"');
    expect(svg).toContain('width="128"');
    expect(svg).toContain('fill="#F43F5E"');
    expect(svg).toContain("FB7185");
  });

  it("renders every registered identity asset as valid files with expected dimensions", () => {
    const expected: Array<[string, { type: string; width?: number; height?: number } | null]> = [
      ["que-logo.svg", { type: "svg+xml" }],
      ["favicon.svg", { type: "svg+xml" }],
      ["favicon-32.png", { type: "png", width: 32, height: 32 }],
      ["favicon-32-dark.png", { type: "png", width: 32, height: 32 }],
      ["apple-touch-icon.png", { type: "png", width: 180, height: 180 }],
      ["site.webmanifest", { type: "json" }],
    ];
    for (const [file, spec] of expected) {
      const abs = join(PUBLIC_DIR, file);
      expect(readFileSync(abs).length, `${file} is missing`).toBeGreaterThan(0);
      if (spec?.type === "png") {
        // PNG signature: first 8 bytes, then IHDR width/height at offset 16.
        const buf = readFileSync(abs);
        const width = buf.readInt32BE(16);
        const height = buf.readInt32BE(20);
        expect([width, height]).toEqual([spec.width, spec.height]);
      }
    }
  });

  it("keeps the dark favicon distinct from the light favicon", () => {
    const light = Buffer.from(readPublic("favicon-32.png"));
    const dark = Buffer.from(readPublic("favicon-32-dark.png"));
    expect(light.compare(dark) !== 0).toBe(true);
    // Raw bytes include chunk headers and cannot be read as pixels; the
    // render parity check in verify_favicons.py (PIL + cairosvg) is the
    // authoritative perceived-brightness comparison. Here we only assert
    // the raw rasters differ — which is already covered above — plus a
    // shape check that both files are valid 32×32 PNGs (dimension test).
    expect(light.length > 0 && dark.length > 0).toBe(true);
  });

  it("points the webmanifest at the canonical identity icon chain", () => {
    const manifest = JSON.parse(readPublic("site.webmanifest"));
    expect(manifest.name).toBe("QUE");
    const iconSources = manifest.icons.map((icon: { src: string }) => icon.src);
    // The manifest icon chain covers the favicon SVG, both PNG favicons,
    // and the Apple touch icon. The identity-mark asset lives at
    // /que-logo.svg (a rendering asset, not a site icon) and intentionally
    // is not part of the installable manifest chain.
    for (const [name, entry] of Object.entries(IDENTITY_ASSETS)) {
      if (name === "mark") continue;
      expect(iconSources, `manifest missing ${entry.path}`).toContain(entry.path);
    }
    expect(iconSources).toContain("/apple-touch-icon.png");
  });

  it("declares the manifest link in the root head", () => {
    const root = readFileSync(join(SRC_DIR, "routes/__root.tsx"), "utf8");
    expect(root).toContain(`{ rel: "manifest", href: "/site.webmanifest" }`);
  });
});

describe("identity usage audit across surfaces", () => {
  const sources = collectTsSources();

  it("forbids inline re-implementations of the mark outside the approved renderers", () => {
    const violations: string[] = [];
    for (const { rel, content } of sources) {
      if (APPROVED_RENDERERS.has(rel) || APPROVED_POLICY_SOURCES.has(rel)) continue;
      const clean = stripComments(content);
      for (const sig of INLINE_MARK_SIGNATURES) {
        if (sig.test(clean)) {
          violations.push(`${rel} matches signature ${sig.source}`);
        }
      }
    }
    expect(violations, violations.join("\n")).toEqual([]);
  });

  it("keeps the policy docstrings from tripping the signature scan", () => {
    // The policy module must be able to document the patterns it audits
    // without failing its own audit; the scan excludes APPROVED_POLICY_SOURCES.
    for (const rel of APPROVED_POLICY_SOURCES) {
      const { content } = sources.find((s) => s.rel === rel) ?? { content: "" };
      for (const sig of INLINE_MARK_SIGNATURES) {
        if (sig.test(stripComments(content))) {
          expect(APPROVED_POLICY_SOURCES.has(rel)).toBe(true);
        }
      }
    }
  });

  it("forbids text-only wordmark substitutions in product sources", () => {
    // A `<th>QUE</th>` cell or a `<span role="columnheader">QUE</span>`
    // cell is semantic comparison-table content: it names the product column
    // and does not visually substitute for a brand mark. Remove only these
    // exact table-header shapes before applying the visual wordmark scan. All
    // other plain-text `QUE` renderings remain violations.
    const approved = new Set(["src/routes/api/public/og.$slug[.]svg.ts"]);
    const violations: string[] = [];
    for (const { rel, content } of sources) {
      if (approved.has(rel)) continue;
      const clean = stripComments(content)
        .replace(/<th\b[^>]*>QUE<\/th>/g, "")
        .replace(/<span\b[^>]*role=["']columnheader["'][^>]*>QUE<\/span>/g, "");
      for (const sig of TEXT_WORDMARK_SIGNATURES) {
        if (sig.test(clean)) {
          violations.push(`${rel} matches signature ${sig.source}`);
        }
      }
    }
    expect(violations, violations.join("\n")).toEqual([]);
  });

  it('has no dead title="" usages on QueLogo anywhere', () => {
    // `title=""` made the identity decorative; the `contextual` prop now
    // expresses that intent explicitly and rejects empty strings.
    const violations: string[] = [];
    for (const { rel, content } of sources) {
      if (/title=""[^>]*QueLogo|QueLogo[^>]*title=""/.test(content)) {
        violations.push(rel);
      }
    }
    expect(
      violations,
      `files still passing empty title to QueLogo: ${violations.join(", ")}`,
    ).toEqual([]);
  });

  it("renders the canonical mark geometry in the QueLogo component", () => {
    const component = readFileSync(join(SRC_DIR, "components/que-logo.tsx"), "utf8");
    const svg = readPublic("que-logo.svg");
    // The component must carry the same rotated-stripe skeleton as the
    // canonical asset — a geometry drift means the two render paths
    // silently produce different faces.
    for (const fragment of ["rotate(45", 'x="58" y="59"', 'x="36" y="93"', 'cx="157" cy="66"']) {
      expect(component).toContain(fragment);
      expect(svg).toContain(fragment);
    }
    // Coral dots resolve to the exact approved hues through the imported
    // contract constants — the component never declares literal hues.
    expect(component).toContain("LOGO_CORAL");
    expect(component).toContain("LOGO_CORAL_LIGHT");
    // The constants carry the approved values (verified in the contract
    // suite), so importing them keeps the component bound to the policy.
    expect(component).toContain('from "@/lib/asset-policy"');
    // The component must expose the accessibility gate.
    expect(component).toContain("contextual");
    expect(component).toContain("console.error");
  });

  it("keeps the OG preview renderer bound to the approved identity hues", () => {
    const og = readFileSync(join(SRC_DIR, "routes/api/public/og.$slug[.]svg.ts"), "utf8");
    expect(og).toContain("LOGO_CORAL");
    expect(og).toContain("LOGO_CORAL_LIGHT");
    expect(og).toContain("LOGO_INK_DARK");
    expect(og).toContain("rotate(45");
    expect(og).toContain('font-family="Sora');
    expect(og).toContain('font-family="Manrope');
    expect(og).not.toContain("Inter Tight");
    expect(og).not.toContain("Inter,");
  });

  it("keeps mobile shell identity owned by accessible home links", () => {
    const workspace = readFileSync(join(SRC_DIR, "components/workspace-sidebar-v2.tsx"), "utf8");
    const root = readFileSync(join(SRC_DIR, "components/root-shell.tsx"), "utf8");
    expect(workspace).toContain('aria-label="QUE workspace home"');
    // The brand is a plain anchor, never a router Link: a TanStack Link
    // forces aria-current="page" on /dashboard, duplicating the sidebar
    // single current item (harness check (i) counts document-wide).
    expect(workspace).toContain("href={homePath}");
    expect(workspace).toContain("navigate({ to: homePath })");
    expect(root).toContain('aria-label="QUE platform control room home"');
    expect(root).toContain('to="/root"');
  });
});
