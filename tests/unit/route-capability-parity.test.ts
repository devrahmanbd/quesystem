import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  AUTHENTICATED_ROUTE_POLICIES,
  CAPABILITY_GOVERNANCE,
  routePolicyForPath,
} from "../../src/lib/capability-registry";

/**
 * Route/capability parity contract (TODO.md step 16, Track A1).
 *
 * Two directions, both enforceable statically:
 * 1. Every dashboard route FILE on disk maps to a registered policy (capability
 *    or entry). A file without a policy is an unregistered surface — the guard
 *    denies it, and this test makes that visible at build time instead.
 * 2. Every capability-kind policy corresponds to at least one route file whose
 *    path matches the policy prefix, OR is explicitly recorded as
 *    source-visible-unreleased in CAPABILITY_GOVERNANCE (planned surface).
 *
 * Content-server-fn direction: the Phase B wiring promise — governed page and
 * media server functions call the capability guard (grep-pinned).
 */

const routesDir = join(process.cwd(), "src/routes/_authenticated");

function listRouteFiles(dir: string, base = ""): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...listRouteFiles(full, `${base}/${entry}`));
    } else if (entry.endsWith(".tsx") || entry.endsWith(".ts")) {
      // Staff split routes use TanStack's trailing underscore to opt out of nesting.
      const flat = entry.replace(/\.(tsx|ts)$/, "").replace(/\$\[[^\]]+\]/g, "param");
      const fromFlat =
        flat.startsWith("dashboard.") || flat.startsWith("staff_.")
          ? "/" + flat.replace("staff_.", "staff.").replaceAll(".", "/").replace("/index", "")
          : null;
      const fromNested = base
        ? `${base}/${entry.replace(/\.(tsx|ts)$/, "").replace(/^index$/, "")}`
        : null;
      out.push(fromFlat ?? fromNested ?? `/${entry}`);
    }
  }
  return out.filter((p) => p.length > 1);
}

function pathToFileCandidates(path: string): string[] {
  // registered prefix -> possible flat file names
  const parts = path.split("/").filter(Boolean);
  return [
    `${parts.join(".")}.tsx`,
    `${parts.join(".")}.ts`,
    ...(parts[0] === "staff" && parts.length > 1 ? [`staff_.${parts.slice(1).join(".")}.tsx`] : []),
    join(...parts, "index.tsx"),
    join(...parts, "index.ts"),
  ];
}

describe("route/capability parity (TODO.md step 16)", () => {
  it("every dashboard route file maps to a registered route policy", () => {
    const files = listRouteFiles(routesDir);
    expect(files.length).toBeGreaterThan(20);
    const unregistered: string[] = [];
    for (const path of files) {
      if (routePolicyForPath(path) === undefined) unregistered.push(path);
    }
    expect(unregistered).toEqual([]);
  });

  it("every capability policy has a live route file or is gated as unreleased", () => {
    const orphaned: string[] = [];
    for (const policy of AUTHENTICATED_ROUTE_POLICIES) {
      if (policy.kind !== "capability") continue;
      const hasFile = pathToFileCandidates(policy.prefix).some((candidate) => {
        try {
          return statSync(join(routesDir, candidate)).isFile();
        } catch {
          return false;
        }
      });
      if (hasFile) continue;
      const requirement = Array.isArray(policy.requirement)
        ? policy.requirement[0]
        : policy.requirement;
      const governed = CAPABILITY_GOVERNANCE[requirement as keyof typeof CAPABILITY_GOVERNANCE];
      if (governed?.lifecycle === "source-visible-unreleased") continue;
      orphaned.push(`${policy.prefix} (${requirement})`);
    }
    expect(orphaned).toEqual([]);
  });

  it("content routes map to the Phase B capability names", () => {
    expect(routePolicyForPath("/dashboard/pages")?.kind).toBe("capability");
    expect(routePolicyForPath("/dashboard/cms")?.kind).toBe("capability");
    expect(routePolicyForPath("/dashboard/content")?.kind).toBe("capability");
  });

  it("Phase B guard wiring promise holds: governed page + media server fns call the guard", () => {
    const governed = readFileSync(
      join(process.cwd(), "src/lib/governed-page-publishing.functions.ts"),
      "utf8",
    );
    const media = readFileSync(join(process.cwd(), "src/lib/media.functions.ts"), "utf8");
    for (const fn of [
      "listGovernedPages",
      "getGovernedPage",
      "createGovernedPageDraft",
      "saveGovernedPageDraft",
      "transitionGovernedPage",
    ]) {
      expect(governed, fn).toContain(`export const ${fn}`);
    }
    expect(governed.match(/assertPageCapability\(/g)?.length).toBeGreaterThanOrEqual(5);
    expect(media.match(/assertMediaCapability\(/g)?.length).toBeGreaterThanOrEqual(4); // 1 definition + call sites
    for (const cap of ["pages.read", "pages.create", "pages.edit", "pages.publish"]) {
      expect(governed).toContain(`"${cap}"`);
    }
    for (const cap of ["media.read", "media.upload", "media.delete"]) {
      expect(media).toContain(`"${cap}"`);
    }
  });
});
