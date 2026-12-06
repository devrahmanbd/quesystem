/**
 * QUE typography compatibility facade.
 *
 * Phase 2.2 closes the former marketing-only Inter Tight/Inter override. The
 * product now has one typography authority: `src/lib/typography.ts`.
 *
 * This file remains temporarily so older imports fail safe at compile time
 * while migrating. It intentionally exposes the old names, but every value
 * resolves to the canonical Sora / Manrope / JetBrains Mono contract.
 */

import {
  FONT_ROLES as CANONICAL_FONT_ROLES,
  FONT_TOKENS,
  TYPE_SCALE,
  TYPOGRAPHY_CONTRACT_VERSION,
  fontStackFor,
} from "./typography";

export const MARKETING_FONT_CONTRACT_VERSION = TYPOGRAPHY_CONTRACT_VERSION;

export const FONT_ROLES = ["display", "body", "mono"] as const;
export type FontRole = (typeof FONT_ROLES)[number];

export const SANCTIONED_WEIGHTS: Record<FontRole, number[]> = {
  display: [...(TYPE_SCALE["page-title-lg"].role === "display" ? [400, 500, 600, 700, 800] : [])],
  body: [400, 500, 600, 700],
  mono: [400, 500, 600],
};

export const DISPLAY_TRACK = { role: "display" as const, minTrack: -0.04, maxTrack: -0.02 };
export const BODY_TRACK = { role: "body" as const, minTrack: -0.011, maxTrack: 0.015 };

export const FONT_FAMILY: Record<FontRole, string> = {
  display: fontStackFor("display"),
  body: fontStackFor("body"),
  mono: fontStackFor("mono"),
};

/** Families retired by the single-source Phase 2.2 contract. */
export const FORBIDDEN_MARKETING_FAMILIES = ["Inter Tight", "Inter"] as const;

export type FontAuditFinding = {
  family: string;
  selector: string;
  rule: "forbidden-family" | "forbidden-role-weight" | "forbidden-track";
  detail: string;
};

/**
 * Compatibility audit. It rejects retired marketing families and validates
 * obvious role-weight violations without creating a second source of truth.
 */
export function auditTypographyV2(css: string): FontAuditFinding[] {
  const findings: FontAuditFinding[] = [];
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;

  while ((match = ruleRe.exec(stripped)) !== null) {
    const selector = match[1].trim();
    const body = match[2];
    const familyMatch = /font-family:\s*([^;]+);?/.exec(body);
    if (!familyMatch) continue;
    const familyDecl = familyMatch[1];

    for (const forbidden of FORBIDDEN_MARKETING_FAMILIES) {
      if (new RegExp(`(^|,)\\s*"?${forbidden}"?\\s*[,;]`, "i").test(familyDecl)) {
        findings.push({
          family: forbidden,
          selector,
          rule: "forbidden-family",
          detail: `${forbidden} is retired; use the canonical Phase 2.2 role stack.`,
        });
      }
    }

    const weightMatch = /font-weight:\s*(\d+)/.exec(body);
    if (!weightMatch) continue;
    const weight = Number(weightMatch[1]);
    const role = classifyRole(selector);
    if (role && !SANCTIONED_WEIGHTS[role].includes(weight)) {
      findings.push({
        family: "unknown",
        selector,
        rule: "forbidden-role-weight",
        detail: `weight ${weight} is not approved for role ${role}.`,
      });
    }

    const trackMatch = /letter-spacing:\s*(-?[\d.]+)(em|rem|px)/.exec(body);
    if (
      role === "display" &&
      trackMatch &&
      toEm(trackMatch[1], trackMatch[2]) > DISPLAY_TRACK.maxTrack
    ) {
      findings.push({
        family: "unknown",
        selector,
        rule: "forbidden-track",
        detail: `display track exceeds the closed ${DISPLAY_TRACK.maxTrack}em maximum.`,
      });
    }
  }

  return findings;
}

function toEm(value: string, unit: string): number {
  const numeric = Number(value);
  if (unit === "px") return numeric / 16;
  return numeric;
}

function classifyRole(selector: string): FontRole | null {
  if (/(display|headline|hero|plan|public|h1\b)/i.test(selector)) return "display";
  if (/(body|prose|copy|paragraph|caption)/i.test(selector)) return "body";
  if (/(mono|code|kbd)/i.test(selector)) return "mono";
  return null;
}

/** Backward-compatible renderer using the canonical self-hosted families. */
export function renderInterFontFaces(): string {
  return [
    '@font-face { font-family: "Sora"; src: url("/fonts/sora-400.ttf") format("truetype"); font-weight: 400; font-style: normal; font-display: swap; }',
    '@font-face { font-family: "Manrope"; src: url("/fonts/manrope-400.ttf") format("truetype"); font-weight: 400; font-style: normal; font-display: swap; }',
  ].join("\n");
}

export { CANONICAL_FONT_ROLES, FONT_TOKENS };
