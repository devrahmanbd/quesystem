import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  FROZEN_CONTENT_CLAIMS,
  PUBLIC_NARRATIVE_CONTRACT_VERSION,
} from "../../src/lib/public-narrative";

/**
 * Frozen content-platform claims (TODO.md step 4, 2026-09-04).
 *
 * Rendered marketing surfaces must not describe undelivered content-platform
 * capabilities as current. Scans the same rendered surfaces the narrative
 * contract polices, plus the governed markdown docs (rendered or promotion-
 * ready). Exemptions: the contract file itself and this test.
 */

const ROUTE_FILES = [
  "index.tsx",
  "pricing.tsx",
  "features.tsx",
  "about.tsx",
  "contact.tsx",
  "why-que.tsx",
];

function collectRoutes(): string[] {
  const routesDir = join(process.cwd(), "src/routes");
  const files: string[] = [];
  for (const f of readdirSync(routesDir)) {
    if (/^(platform|solutions)\./.test(f) && f.endsWith(".tsx")) {
      files.push(join(routesDir, f));
    }
  }
  for (const f of ROUTE_FILES) {
    const p = join(routesDir, f);
    try {
      readFileSync(p);
      files.push(p);
    } catch {
      // optional route file absent — fine
    }
  }
  return files;
}

function collectComponents(): string[] {
  const compsDir = join(process.cwd(), "src/components");
  return readdirSync(compsDir)
    .filter((f) => /^que-.+-page\.tsx$/.test(f) || f === "marketing-page.tsx")
    .map((f) => join(compsDir, f));
}

function collectDocs(): string[] {
  const docsDir = join(process.cwd(), "docs/marketing-content");
  return readdirSync(docsDir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => join(docsDir, f));
}

const SOURCES: { path: string; text: string }[] = [
  {
    path: "src/lib/marketing-content.ts",
    text: readFileSync(join(process.cwd(), "src/lib/marketing-content.ts"), "utf8"),
  },
  ...collectRoutes().map((p) => ({ path: p, text: readFileSync(p, "utf8") })),
  ...collectComponents().map((p) => ({ path: p, text: readFileSync(p, "utf8") })),
  ...collectDocs().map((p) => ({ path: p, text: readFileSync(p, "utf8") })),
];

describe(
  "frozen content-platform claims (PUBLIC_NARRATIVE_CONTRACT " +
    PUBLIC_NARRATIVE_CONTRACT_VERSION +
    ")",
  () => {
    it("every frozen entry has a named undelivered capability", () => {
      expect(FROZEN_CONTENT_CLAIMS.length).toBeGreaterThanOrEqual(10);
      for (const entry of FROZEN_CONTENT_CLAIMS) {
        expect(entry.pattern).toBeInstanceOf(RegExp);
        expect(entry.capability.length).toBeGreaterThan(10);
      }
    });

    it("rendered marketing surfaces carry no frozen claims", () => {
      const violations: string[] = [];
      for (const src of SOURCES) {
        const lines = src.text.split("\n");
        lines.forEach((line, i) => {
          // strip // comments like the narrative scanner, but keep markdown text
          const code =
            src.path.endsWith(".ts") || src.path.endsWith(".tsx")
              ? line.replace(/\/\/.*$/, "")
              : line;
          for (const entry of FROZEN_CONTENT_CLAIMS) {
            if (entry.pattern.test(code)) {
              violations.push(
                `${src.path}:${i + 1} [${entry.capability}]: ${code.trim().slice(0, 120)}`,
              );
            }
          }
        });
      }
      expect(violations).toEqual([]);
    });

    it("freezing holds after the 2026-09-04 rewording (spot checks)", () => {
      const mc = SOURCES.find((s) => s.path.endsWith("marketing-content.ts"))!;
      expect(mc.text).not.toMatch(/drip campaigns?/i);
      expect(mc.text).not.toMatch(/mailchimp/i);
      expect(mc.text).toMatch(/offered to (customers on )?the waitlist/i);
    });
  },
);
