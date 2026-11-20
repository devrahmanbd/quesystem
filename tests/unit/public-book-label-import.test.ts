/**
 * Phase C defect 1 - public book page client crash regression
 * (select Staff A -> full-screen "Something went wrong").
 *
 * Root cause: `src/routes/u.$slug.book.tsx` used `<Label>` in the slot and
 * details steps (first rendered when the user reaches step 3, TIME) but
 * never imported it. The file is `// @ts-nocheck`, so tsc cannot catch an
 * unimported identifier, and the service/provider steps render without
 * Label, so SSR + initial load looked fine. At runtime `Label` is
 * `undefined`, React throws "Element type is invalid", and the route's
 * errorComponent ("Something went wrong") takes over the whole page.
 *
 * These tests are static by design: no unit test renders the client
 * component (the crash is client-side-only), so the guard is the import
 * itself, plus a repo-wide scan that every file using `<Label>` imports it.
 * Against the pre-fix file both fail; the scan failed on exactly that one
 * file. Client-side render verification was done with Playwright against a
 * staging-configured preview build (see the Phase C report).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");

function importsLabel(source: string): boolean {
  return /import\s*\{[^}]*\bLabel\b[^}]*\}\s*from\s*["']@\/components\/ui\/label["']/.test(source);
}

function walkTsx(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walkTsx(p, acc);
    else if (p.endsWith(".tsx")) acc.push(p);
  }
  return acc;
}

describe("public book route: Label import (Phase C defect 1)", () => {
  it("imports Label from @/components/ui/label", () => {
    const source = readFileSync(join(SRC, "routes", "u.$slug.book.tsx"), "utf8");
    expect(source).toContain('import { Label } from "@/components/ui/label"');
    expect(source.match(/<Label[ >]/g)?.length ?? 0).toBeGreaterThan(0);
  });

  it("repo-wide: every file using <Label imports it", () => {
    const offenders: string[] = [];
    for (const file of walkTsx(SRC)) {
      const source = readFileSync(file, "utf8");
      if (!/<Label[ >]/.test(source)) continue;
      if (!importsLabel(source)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });
});
