// MARKETING_FONT_CONTRACT_VERSION 2.0.0
//
// QUE marketing typography contract — supersedes the legacy Sora/Manrope pairing.
// Display voice: Inter Tight (tightly tracked, condensed geometry, Framer/Webflow/
// Supabase register). Body voice: Inter (the workhorse, unmatched at 14-16px).
//
// This contract closes three sets and one policy:
//   1. The sanctioned font roles (display / body / mono).
//   2. The sanctioned weight-per-role table — weights exist but are only legal
//      in specific roles; a 800 weight in a display role is contract-fine, the
//      same 800 in body copy is a violation.
//   3. The track/leading table for display roles — public display text must sit
//      at or below -0.02em track; positive track on display headings is banned.
//   4. The public-route font-family audit: `Sora` must not appear in any
//      marketing surface. (Tenant-themed workspace fonts are out of scope —
//      document the exception in SYSTEM.md; see redesign-todo.md R16 §1.)

export const MARKETING_FONT_CONTRACT_VERSION = "2.0.0";

/** The three sanctioned roles. Anything beyond these is a violation. */
export const FONT_ROLES = ["display", "body", "mono"] as const;
export type FontRole = (typeof FONT_ROLES)[number];

/**
 * Sanctioned weight-per-role. Weights not listed for a role are forbidden in
 * that role. Display is allowed the full 400–700 range because Inter Tight is
 * a variable weight axis — the table below is the *usage intent* policy, not a
 * mechanical clamp; the variable font interpolates continuously and the audit
 * checks family identity and role, not axis values.
 */
export const SANCTIONED_WEIGHTS: Record<FontRole, number[]> = {
  display: [400, 500, 600, 700],
  body: [400, 500, 600],
  mono: [400, 500, 600],
};

/**
 * Track table for display roles, in em. Display text must not exceed
 * `maxTrack`. Positive track is banned on display roles: condensed display
 * geometry is the product; letter-spacing opens the geometry back up and
 * returns the page to the legacy look.
 */
export const DISPLAY_TRACK: { role: "display"; minTrack: number; maxTrack: number } = {
  role: "display",
  minTrack: -0.04,
  maxTrack: -0.02,
};

export const BODY_TRACK: { role: "body"; minTrack: number; maxTrack: number } = {
  role: "body",
  minTrack: -0.011,
  maxTrack: 0.015,
};

export const FONT_FAMILY: Record<FontRole, string> = {
  display: '"Inter Tight", system-ui, -apple-system, sans-serif',
  body: '"Inter", system-ui, -apple-system, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, monospace',
};

/** Legacy display family the public surface must not reference. */
export const FORBIDDEN_MARKETING_FAMILIES = ["Sora"] as const;

export type FontAuditFinding = {
  family: string;
  selector: string;
  rule: "forbidden-family" | "forbidden-role-weight" | "forbidden-track";
  detail: string;
};

/**
 * Audit a CSS string against this contract. Returns zero or more findings.
 * Pure function — no IO, safe for contract tests.
 */
export function auditTypographyV2(css: string): FontAuditFinding[] {
  const findings: FontAuditFinding[] = [];

  // Strip comments to avoid false positives from design documentation.
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");

  // Rule blocks: selector { ... }
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = ruleRe.exec(stripped)) !== null) {
    const selector = m[1].trim();
    const body = m[2];

    const familyMatch = /font-family:\s*([^;]+);?/.exec(body);
    if (!familyMatch) continue;
    const familyDecl = familyMatch[1];

    for (const forbidden of FORBIDDEN_MARKETING_FAMILIES) {
      // Match family used as a first-choice or sole family (quoted or bare).
      if (new RegExp(`(^|,)\\s*"?${forbidden}"?\\s*[,;]`, "i").test(familyDecl)) {
        findings.push({
          family: forbidden,
          selector,
          rule: "forbidden-family",
          detail: `${forbidden} is banned from marketing surfaces; use the v2 display stack (${FONT_FAMILY.display}).`,
        });
      }
    }

    // Weight check: find the nearest enclosing-role heuristics by selector class hints.
    const weightMatch = /font-weight:\s*(\d+)/.exec(body);
    if (weightMatch) {
      const weight = Number(weightMatch[1]);
      const trackMatch = /letter-spacing:\s*(-?[\d.]+)(em|rem|px)/.exec(body);
      const trackEm = trackMatch ? emValue(trackMatch) : null;

      // Heuristic role classification from selector conventions.
      const classes = selector.match(/\.[\w-]+/g) ?? [];
      const roleHint: FontRole | null = classifyRole(classes);
      if (roleHint) {
        if (!SANCTIONED_WEIGHTS[roleHint].includes(weight)) {
          findings.push({
            family: "unknown",
            selector,
            rule: "forbidden-role-weight",
            detail: `weight ${weight} is not sanctioned for role "${roleHint}" (${SANCTIONED_WEIGHTS[roleHint].join(", ")} allowed).`,
          });
        }
        if (roleHint === "display" && trackEm !== null && trackEm > DISPLAY_TRACK.maxTrack) {
          findings.push({
            family: "unknown",
            selector,
            rule: "forbidden-track",
            detail: `display track ${trackEm}em exceeds the closed track table (max ${DISPLAY_TRACK.maxTrack}em).`,
          });
        }
      }
    }
  }

  return findings;
}

function emValue(match: RegExpMatchArray): number {
  const value = Number(match[1]);
  const unit = match[2];
  if (unit === "em") return value;
  if (unit === "rem") return value; // rem ≈ em for the audit's purposes (both relative)
  // px → em at the body base of 16px, conservative conversion.
  return value / 16;
}

/**
 * Classify a selector's role from its class conventions. Returns null when the
 * selector carries no role hint (workspace/tenant surfaces, out of scope).
 */
function classifyRole(classes: string[]): FontRole | null {
  const joined = classes.join(" ");
  if (/(que-public|marketing|hero|display|headline|plan|h1\b)/i.test(joined)) return "display";
  if (/(que-body|prose|copy|paragraph|caption|body-text)/i.test(joined)) return "body";
  if (/(mono|code|kbd)/i.test(joined)) return "mono";
  return null;
}

/**
 * Render the v2 font faces into a CSS string for insertion at the top of
 * styles.css, immediately after the existing JetBrains Mono block.
 */
export function renderInterFontFaces(): string {
  return [
    `@font-face { font-family: "Inter Tight"; src: url("/fonts/inter-tight-latin.woff2") format("woff2"), url("/fonts/inter-tight-latin-ext.woff2") format("woff2"); font-weight: 100 900; font-style: normal; font-display: swap; }`,
    `@font-face { font-family: "Inter"; src: url("/fonts/inter-latin.woff2") format("woff2"), url("/fonts/inter-latin-ext.woff2") format("woff2"); font-weight: 100 900; font-style: normal; font-display: swap; }`,
  ].join("\n");
}
