/**
 * QUE Phase 7.1 static audit — Perceived speed.
 *
 * Mirrors the Phase 4–6 audit pattern: these tests are **build-failing
 * regressions**, not behaviour tests. They read the actual source files and
 * the exported contract, and any drift between TODO.md §7.1, the pinned
 * contract, and the proof artifacts in the codebase fails the build here.
 * Positive and negative probes are both used — every rule is tested in both
 * directions so a silently relaxed invariant cannot pass.
 *
 * The suite intentionally never imports the component tree: the React 19 /
 * TanStack Start components are audited by source text and by the pure
 * helpers in `src/lib/perceived-speed.ts`, which stay deterministic.
 */

import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ALLOWED_BLUR_SELECTORS,
  EARLY_TYPE_FONT_FAMILIES,
  FIRST_PAINT_PHASES,
  FIRST_VIEWPORT_PRELOAD_SET,
  HEAVY_SPLIT_ROUTES,
  INBOX_REPLY_MUTATION_NO_RETRY,
  INTENT_PREFETCH_ALLOWED_ROUTES,
  INTENT_PREFETCH_NEVER_ROUTES,
  MAX_FIRST_VIEWPORT_PRELOADS,
  MAX_REFRESH_INTERVAL_MS,
  MIN_STALE_TIME_MS,
  NONCRITICAL_HEAD_TOKENS,
  PERCEIVED_ICON_LAZY_MARKER,
  PERCEIVED_SPEED_CONTRACT_VERSION,
  SKELETON_CLASS_FAMILY,
  isFirstPaintPhase,
  isIntentPrefetchAllowed,
  isPerceivedSpeedConfigValid,
  validateRefreshBand,
} from "@/lib/perceived-speed";
import { computePreloadLinks, isSanctionedPreloadHref } from "@/lib/public-seo";
import { getIntentPrefetchRoutes } from "@/lib/perceived-speed";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

/** Extracts a balanced-brace body starting at `openBraceIdx`. */
function extractBracedBody(source: string, openBraceIdx: number): string | null {
  if (source[openBraceIdx] !== "{") return null;
  let depth = 0;
  for (let i = openBraceIdx; i < source.length; i++) {
    const ch = source[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return source.slice(openBraceIdx, i + 1);
    }
  }
  return null;
}

/** Probes only user-visible code lines — comments (JSDoc, //) are stripped. */
const codeOnly = (source: string): string =>
  source
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (trimmed === "") return false;
      if (trimmed.startsWith("* ") || (trimmed.startsWith("*") && !trimmed.startsWith("*/")))
        return false;
      if (trimmed.startsWith("/*") || trimmed.startsWith("//")) return false;
      return true;
    })
    .join("\n")
    .toLowerCase();

/* ---------------------------------------------------------------------------
 * 1. Contract identity — pinned version, pinned header, TODO delivery row.
 * --------------------------------------------------------------------------- */

describe("PERCEIVED_SPEED_CONTRACT_VERSION", () => {
  it("declares the 7.1.0 version", () => {
    expect(PERCEIVED_SPEED_CONTRACT_VERSION).toBe("7.1.0");
  });

  it("is pinned inside the contract source header", () => {
    const source = read("src/lib/perceived-speed.ts");
    expect(source).toMatch(/PERCEIVED_SPEED_CONTRACT_VERSION\s*=\s*"7\.1\.0"/);
  });

  it("TODO.md records the R7.1 delivery row", () => {
    const todo = read("TODO.md");
    expect(todo).toContain("R7.1");
    expect(todo).toContain("PERCEIVED_SPEED_CONTRACT_VERSION 7.1.0");
  });

  it("TODO.md records the contract section with delivery attributions", () => {
    const todo = read("TODO.md");
    const sectionStart = todo.indexOf("### 7.1");
    expect(sectionStart).toBeGreaterThan(-1);
    const section = todo.slice(sectionStart, sectionStart + 4000);
    expect(section).toContain("R7.1");
  });
});

/* ---------------------------------------------------------------------------
 * 2. First-paint ordering — the closed noncritical head-token set.
 * --------------------------------------------------------------------------- */

describe("NONCRITICAL_HEAD_TOKENS", () => {
  const noncritical = NONCRITICAL_HEAD_TOKENS as readonly string[];

  it("is a closed set of ten tokens", () => {
    expect(noncritical).toHaveLength(10);
  });

  it("covers the five analytics-script tokens", () => {
    for (const token of ["gtag", "analytics.js", "gtm.js", "plausible", "umami", "fathom"]) {
      expect(noncritical).toContain(token);
    }
  });

  it("covers the decorative motion and blur tokens", () => {
    for (const token of [
      "workspace-aurora",
      "workspace-route-enter",
      "workspace-pulse-strip",
      "backdrop-blur",
    ]) {
      expect(noncritical).toContain(token);
    }
  });

  /** Strips gated analytics branches (`if (gtmId) { scripts.unshift({...}); }`) from a head block. */
  function stripGtmGate(source: string): string {
    const low = source.toLowerCase();
    let idx = low.indexOf("if (gtmid)");
    if (idx === -1) idx = low.indexOf("if(gtmid)");
    if (idx === -1) return source;
    const braceStart = source.indexOf("{", idx);
    if (braceStart === -1) return source;
    let depth = 0;
    let end = braceStart;
    for (let i = braceStart; i < source.length; i++) {
      if (source[i] === "{") depth++;
      else if (source[i] === "}") {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    return source.slice(0, idx) + source.slice(end + 1);
  }

  it("every workspace route head fragment is free of noncritical tokens", () => {
    // NOTE: the public root's head function is allowed to emit gtm only
    // inside the `if (gtmId)` gate — the gated branch is the sanctioned
    // analytics path, so the probe strips the gate before token checks.
    const files = [
      "src/routes/__root.tsx",
      "src/routes/_authenticated/dashboard.tsx",
      "src/routes/_authenticated/dashboard.bookings.tsx",
      "src/routes/_authenticated/dashboard.inbox.tsx",
      "src/routes/_authenticated/dashboard.services.tsx",
      "src/routes/_authenticated/dashboard.calendar.tsx",
      "src/routes/_authenticated/dashboard.calendar-integrations.tsx",
      "src/routes/_authenticated/dashboard.analytics.tsx",
      "src/routes/_authenticated/dashboard.analytics-page.tsx",
      "src/routes/_authenticated/dashboard.profile.tsx",
    ];
    for (const file of files) {
      const source = read(file);
      // Probe only the head: function bodies, where a noncritical token
      // would actually reach the DOM. The module bodies may legitimately
      // mention analytics module names in comments or deferred-import
      // markers; the rendered head may not carry them.
      const headBlocks: string[] = [];
      const regex = /head:\s*(\(\{[\s\S]*?\}\)\s*=>|function[\s\S]*?\()\s*\{/g;
      let match = regex.exec(source);
      while (match) {
        const body = extractBracedBody(source, regex.lastIndex - 1);
        if (body) headBlocks.push(body);
        match = regex.exec(source);
      }
      for (const block of headBlocks) {
        const stripped = stripGtmGate(block);
        const code = codeOnly(stripped);
        for (const token of noncritical) {
          expect(code).not.toContain(token);
        }
      }
    }
  });

  it("the public head's analytics block is environment-gated, not unconditional", () => {
    const root = read("src/routes/__root.tsx");
    const code = codeOnly(root);
    expect(code).toContain("if (gtmid)");
    expect(code).toContain("gtm.js");
  });
});

/* ---------------------------------------------------------------------------
 * 3. Early logo and first-screen type — closed fonts and preloads.
 * --------------------------------------------------------------------------- */

describe("EARLY_TYPE_FONT_FAMILIES", () => {
  it("is exactly the three sanctioned self-hosted Phase 2.2 families", () => {
    expect(EARLY_TYPE_FONT_FAMILIES).toEqual(["Sora", "Manrope", "JetBrains Mono"]);
  });

  it("the whole stylesheet declares no other @font-face families", () => {
    const css = read("src/styles.css");
    const declared: string[] = [];
    const regex = /@font-face\s*\{[\s\S]*?font-family:\s*["']?([^;"'\n]+)["']?/g;
    let match = regex.exec(css);
    while (match) {
      declared.push(match[1].trim());
      match = regex.exec(css);
    }
    const unique = [...new Set(declared)];
    for (const family of unique) {
      expect(EARLY_TYPE_FONT_FAMILIES as readonly string[]).toContain(family);
    }
    expect(unique.length).toBeGreaterThan(0);
  });

  it("every declared font uses font-display: swap", () => {
    const css = read("src/styles.css");
    const blocks = css.split("@font-face");
    for (const block of blocks.slice(1)) {
      expect(block).toMatch(/font-display:\s*swap/);
    }
  });

  it("FIRST_VIEWPORT_PRELOAD_SET has five sanctioned entries", () => {
    expect(FIRST_VIEWPORT_PRELOAD_SET).toHaveLength(5);
    expect(FIRST_VIEWPORT_PRELOAD_SET).toContain("/que-logo.svg");
    expect(FIRST_VIEWPORT_PRELOAD_SET).toContain("/fonts/sora-600.ttf");
    expect(FIRST_VIEWPORT_PRELOAD_SET).toContain("/fonts/manrope-400.ttf");
    expect(FIRST_VIEWPORT_PRELOAD_SET).toContain("/fonts/manrope-600.ttf");
    expect(FIRST_VIEWPORT_PRELOAD_SET).toContain("/fonts/jetbrains-mono-500.ttf");
    expect(MAX_FIRST_VIEWPORT_PRELOADS).toBe(5);
  });

  it("computePreloadLinks() and isSanctionedPreloadHref agree with the contract set", () => {
    const links = computePreloadLinks() as { href: string }[];
    const hrefs = links.map((l) => l.href);
    for (const href of hrefs) {
      expect(FIRST_VIEWPORT_PRELOAD_SET as readonly string[]).toContain(href);
    }
    expect(hrefs).toHaveLength((FIRST_VIEWPORT_PRELOAD_SET as readonly string[]).length);
    for (const href of FIRST_VIEWPORT_PRELOAD_SET) {
      expect(isSanctionedPreloadHref(href)).toBe(true);
    }
    expect(isSanctionedPreloadHref("/fonts/sora-900.ttf")).toBe(false);
    expect(isSanctionedPreloadHref("https://fonts.googleapis.com/css")).toBe(false);
  });

  it("the icon map resolves glyphs through dynamic imports (PERCEIVED_ICON_LAZY_MARKER)", () => {
    const icons = read("src/components/icon.tsx");
    const code = codeOnly(icons);
    expect(code).toContain(PERCEIVED_ICON_LAZY_MARKER);
    expect(code).toContain("import(");
  });
});

/* ---------------------------------------------------------------------------
 * 4. Code-splitting — heavy surfaces behind lazy route components.
 * --------------------------------------------------------------------------- */

describe("HEAVY_SPLIT_ROUTES", () => {
  it("pins the three split surfaces", () => {
    expect(HEAVY_SPLIT_ROUTES).toHaveLength(3);
    const routes = HEAVY_SPLIT_ROUTES.map((r) => r.route);
    expect(routes).toContain("/dashboard/analytics");
    expect(routes).toContain("/dashboard/calendar");
    expect(routes).toContain("/dashboard (admin panels)");
  });

  it("the analytics route shell keeps head/loader/error inline and splits the page", () => {
    const route = read("src/routes/_authenticated/dashboard.analytics.tsx");
    const code = codeOnly(route);
    expect(code).toContain("lazyroutecomponent");
    expect(code).toContain('import("./dashboard.analytics-page")');
    expect(code).toContain("analyticspage");
    expect(code).toContain("head");
    expect(code).toContain("loader");
    expect(code).toContain("errorcomponent");
    // The heavy page markup is no longer in the route shell file.
    expect(code).not.toContain("booking funnel");
  });

  it("the extracted analytics page carries the export the shell expects", () => {
    const page = read("src/routes/_authenticated/dashboard.analytics-page.tsx");
    expect(page).toContain("export function AnalyticsPage()");
  });

  it("the calendar route shell keeps its search validation and splits the integrations panel", () => {
    const route = read("src/routes/_authenticated/dashboard.calendar.tsx");
    const code = codeOnly(route);
    expect(code).toContain("lazyroutecomponent");
    expect(code).toContain('import("./dashboard.calendar-integrations")');
    expect(code).toContain("validatesearch");
    expect(code).toContain("connected");
    // OAuth/CalDAV plumbing is no longer in the shell.
    expect(code).not.toContain("caldav");
  });

  it("the extracted integrations panel carries the export the shell expects", () => {
    const panel = read("src/routes/_authenticated/dashboard.calendar-integrations.tsx");
    expect(panel).toContain("export function CalendarIntegrations()");
    expect(codeOnly(panel)).toContain("startgooglecalendarconnect");
    expect(codeOnly(panel)).toContain("caldav");
  });

  it("the platform console loads observability and backups panels lazily", () => {
    const root = read("src/routes/_authenticated/root.tsx");
    const code = codeOnly(root);
    // The wrapper declarations may span multiple lines; check line by line.
    const codeLines = code.split("\n").map((l) => l.trim());
    expect(codeLines).toContainEqual(
      expect.stringContaining('() => import("@/components/admin/observability-panel")'),
    );
    expect(codeLines).toContainEqual(
      expect.stringContaining('() => import("@/components/admin/backups-panel")'),
    );
    // The import statements (not lazy wrappers) must not appear in the shell.
    expect(code).not.toMatch(
      /import\s*{\s*observabilitypanel\s*}\s*from\s*"@\/components\/admin\/observability-panel"/,
    );
    expect(code).not.toMatch(
      /import\s*{\s*backupspanel\s*}\s*from\s*"@\/components\/admin\/backups-panel"/,
    );
  });

  it("every listed proof file exists and is non-empty", () => {
    for (const entry of HEAVY_SPLIT_ROUTES) {
      for (const file of entry.files) {
        const source = read(file);
        expect(source.length).toBeGreaterThan(200);
      }
    }
  });

  it("lazy route components never wrap the route shell itself", () => {
    // The shell files should be under 50 code lines — shells stay instant.
    for (const file of [
      "src/routes/_authenticated/dashboard.analytics.tsx",
      "src/routes/_authenticated/dashboard.calendar.tsx",
    ]) {
      const lines = codeOnly(read(file))
        .split("\n")
        .filter((l) => l.trim() !== "").length;
      expect(lines).toBeLessThan(50);
    }
  });
});

/* ---------------------------------------------------------------------------
 * 5. Intent preloading — likely next routes only, never a blanket burst.
 * --------------------------------------------------------------------------- */

describe("INTENT_PREFETCH_ALLOWED_ROUTES", () => {
  const allowed = INTENT_PREFETCH_ALLOWED_ROUTES as readonly string[];
  const never = INTENT_PREFETCH_NEVER_ROUTES as readonly string[];

  it("is a closed seven-route allowlist", () => {
    expect(allowed).toHaveLength(7);
  });

  it("covers the workspace next steps", () => {
    for (const route of [
      "/dashboard/bookings",
      "/dashboard/calendar",
      "/dashboard/inbox",
      "/dashboard/services",
      "/dashboard/staff",
      "/account/bookings",
      "/account/reviews",
    ]) {
      expect(allowed).toContain(route);
    }
  });

  it("closes out admin, analytics, and integration deep-views", () => {
    for (const route of ["/dashboard/admin", "/dashboard/analytics", "/dashboard/integrations"]) {
      expect(never).toContain(route);
    }
  });

  it("getIntentPrefetchRoutes never yields a never-route", () => {
    for (const origin of [
      "/",
      "/dashboard",
      "/dashboard/bookings",
      "/dashboard/inbox",
      "/account",
    ]) {
      const routes = getIntentPrefetchRoutes(origin) as string[];
      for (const route of routes) {
        expect(route).not.toMatch(/^\/dashboard\/admin/);
        expect(route).not.toMatch(/^\/dashboard\/analytics/);
        expect(route).not.toMatch(/^\/dashboard\/integrations/);
      }
    }
  });

  it("isIntentPrefetchAllowed enforces the never-set", () => {
    expect(isIntentPrefetchAllowed("/dashboard/bookings")).toBe(true);
    expect(isIntentPrefetchAllowed("/dashboard/admin")).toBe(false);
    expect(isIntentPrefetchAllowed("/dashboard/analytics")).toBe(false);
    expect(isIntentPrefetchAllowed("/dashboard/integrations")).toBe(false);
    expect(isIntentPrefetchAllowed("/dashboard/profile")).toBe(false);
  });

  it("the router runs defaultPreload intent with stale-time zero", () => {
    const router = read("src/router.tsx").toLowerCase();
    const lines = router.split("\n").map((l) => l.trim());
    expect(lines).toContainEqual(expect.stringContaining("defaultpreload:"));
    expect(lines).toContainEqual(expect.stringContaining('"intent"'));
    expect(lines).toContainEqual(expect.stringContaining("defaultpreloadstaletime:"));
    // Stale-time zero — the router may carry a space before the value.
    expect(
      lines.some(
        (l) =>
          l.includes("defaultpreloadstaletime:") &&
          l.replace(/\s/g, "").includes("defaultpreloadstaletime:0"),
      ),
    ).toBe(true);
  });

  it("the authenticated layout renders the sr-only prefetcher after the outlet", () => {
    const layout = read("src/routes/_authenticated/dashboard.tsx");
    expect(layout).toContain("<IntentPrefetcher />");
    expect(layout).toContain("<Outlet />");
    // Outlet must come before the prefetcher in the source order.
    const outletIdx = layout.indexOf("<Outlet />");
    const prefetchIdx = layout.indexOf("<IntentPrefetcher />");
    expect(outletIdx).toBeGreaterThan(-1);
    expect(prefetchIdx).toBeGreaterThan(-1);
    expect(outletIdx).toBeLessThan(prefetchIdx);
  });

  it("the prefetcher renders exactly the allowlist and only intent-preload anchors", () => {
    const prefetcher = read("src/components/intent-prefetcher.tsx").toLowerCase();
    const lines = prefetcher.split("\n").map((l) => l.trim());
    expect(prefetcher).toContain("intent_prefetch_allowed_routes");
    expect(lines).toContainEqual(expect.stringContaining('preload="intent"'));
    for (const route of INTENT_PREFETCH_ALLOWED_ROUTES) {
      expect(prefetcher).toContain(route);
    }
    expect(prefetcher).not.toContain("/dashboard/admin");
    expect(prefetcher).not.toContain("/dashboard/analytics");
  });
});

/* ---------------------------------------------------------------------------
 * 6. Query churn guards — stale floors, refresh band, no-retry reply.
 * --------------------------------------------------------------------------- */

describe("refresh band", () => {
  it("pins the 30s floor and 90s ceiling", () => {
    expect(MIN_STALE_TIME_MS).toBe(30_000);
    expect(MAX_REFRESH_INTERVAL_MS).toBe(90_000);
  });

  it("validateRefreshBand accepts on-band configurations", () => {
    expect(validateRefreshBand(30_000, 60_000)).toBe(true);
    expect(validateRefreshBand(60_000, 90_000)).toBe(true);
    expect(validateRefreshBand(30_000, 30_000)).toBe(true);
  });

  it("validateRefreshBand rejects off-band configurations", () => {
    expect(validateRefreshBand(10_000, 60_000)).toBe(false);
    expect(validateRefreshBand(30_000, 10_000)).toBe(false);
    expect(validateRefreshBand(30_000, 120_000)).toBe(false);
    expect(validateRefreshBand(NaN, 60_000)).toBe(false);
    expect(validateRefreshBand(30_000, NaN)).toBe(false);
    expect(validateRefreshBand(Infinity, 60_000)).toBe(false);
    // Refetch interval below the stale floor is churn.
    expect(validateRefreshBand(60_000, 45_000)).toBe(false);
  });

  it("the inbox submissions query pins staleTime at the contract floor", () => {
    const inbox = read("src/routes/_authenticated/dashboard.inbox.tsx");
    expect(inbox).toContain("staleTime: 30_000");
  });

  it("the non-idempotent inbox update mutation declares no retry option", () => {
    expect(INBOX_REPLY_MUTATION_NO_RETRY).toBe(true);
    const inbox = read("src/routes/_authenticated/dashboard.inbox.tsx").toLowerCase();
    const lines = inbox.split("\n").map((l) => l.trim());
    // The submissions QUERY may retry once (idempotent list); the `change`
    // mutation (reply + status update) must not declare retry at all.
    const changeLineIdx = lines.findIndex((l) => l.startsWith("const change = usemutation"));
    expect(changeLineIdx).toBeGreaterThan(-1);
    // Scan the change mutation block until its closing `});` for a retry key.
    let depth = 0;
    for (let i = changeLineIdx; i < lines.length; i++) {
      for (const ch of lines[i]) {
        if (ch === "{") depth++;
        else if (ch === "}") depth--;
      }
      if (i > changeLineIdx && depth <= 0) break;
      if (lines[i].includes("retry:")) {
        throw new Error(`change mutation carries a retry option on line: ${lines[i]}`);
      }
    }
  });

  it("the decision-deck and flow-view validators carry the 30s floor", () => {
    const deck = read("src/lib/decision-deck.ts");
    const flow = read("src/lib/flow-view.ts");
    expect(deck).toContain("DECISION_REFRESH_MIN_INTERVAL_MS = 30_000");
    expect(flow).toContain("FLOW_VIEW_REFRESH_MIN_INTERVAL_MS = 30_000");
  });

  it("bookings and inbox filter lists through deferred values", () => {
    const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");
    const inbox = read("src/routes/_authenticated/dashboard.inbox.tsx");
    expect(codeOnly(bookings)).toContain("usedeferredvalue");
    expect(codeOnly(inbox)).toContain("usedeferredvalue");
  });
});

/* ---------------------------------------------------------------------------
 * 7. Layout stability — reserved skeletons, lazy images, closed blur set.
 * --------------------------------------------------------------------------- */

describe("layout stability", () => {
  it("the reserved skeleton family has six classes", () => {
    expect(SKELETON_CLASS_FAMILY).toHaveLength(6);
  });

  it("every reserved skeleton class exists in the stylesheet", () => {
    const css = read("src/styles.css");
    for (const cls of SKELETON_CLASS_FAMILY) {
      expect(css).toContain(cls);
    }
  });

  it("every workspace skeleton usage belongs to the reserved family", () => {
    const css = read("src/styles.css");
    const code = codeOnly(css);
    const classDecls = code.match(/\.workspace-[a-z0-9-]*skeleton[a-z0-9-]*/g) ?? [];
    for (const decl of classDecls) {
      const cls = decl.slice(1);
      expect(SKELETON_CLASS_FAMILY as readonly string[]).toContain(cls);
    }
  });

  it("every in-app image in authenticated routes declares loading lazy", () => {
    const files = readdirSync(resolve(ROOT, "src/routes/_authenticated")).filter((f: string) =>
      f.endsWith(".tsx"),
    );
    for (const file of files) {
      const source = read(`src/routes/_authenticated/${file}`);
      const code = codeOnly(source);
      // Collapse each <img ... /> element (possibly multi-line) onto one
      // line so a multi-line image is judged as a single declaration.
      const collapsed = code.replace(/\n/g, " ").replace(/\n\s*/g, " ");
      const imgRegex = /<img\s+[^>]*\/?>/g;
      let imgMatch = imgRegex.exec(collapsed);
      while (imgMatch) {
        expect(imgMatch[0]).toMatch(/loading="lazy"/);
        imgMatch = imgRegex.exec(collapsed);
      }
    }
  });

  /** Finds the selector(s) of a top-level rule whose `{` is at `openIdx`. */
  function selectorsOfRule(ruleText: string): string[] {
    let seg = ruleText;
    const lastBrace = seg.lastIndexOf("}");
    if (lastBrace !== -1) seg = seg.slice(lastBrace + 1);
    const lastComment = seg.lastIndexOf("*/");
    if (lastComment !== -1) seg = seg.slice(lastComment + 2);
    seg = seg.split("/*")[0].trim();
    if (!seg) return [];
    return seg
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  it("the stylesheet's blur declarations are closed to the allowed selectors", () => {
    const css = read("src/styles.css");
    const blurred: string[] = [];
    // Precompute brace depth so top-level rules are attributed correctly.
    const depthBefore: number[] = new Array(css.length + 1).fill(0);
    let depth = 0;
    for (let i = 0; i < css.length; i++) {
      depthBefore[i] = depth;
      if (css[i] === "{") depth++;
      else if (css[i] === "}") depth--;
    }
    // Locate every top-level rule: its opening `{` sits at depth 0.
    const selectorRe = /([^{]+)\{/g;
    let ruleStart = 0;
    let match = selectorRe.exec(css);
    while (match) {
      ruleStart = match.index;
      if (depthBefore[match.index + match[0].length - 1] === 0) {
        for (const sel of selectorsOfRule(match[1])) {
          blurred.push(sel);
        }
      }
      match = selectorRe.exec(css);
    }
    // Keep only selectors whose own rule body contains a blur function —
    // same-line rules mean the selector text can follow a previous rule's
    // closing brace, so take the body from THIS rule's `{` to ITS `}`.
    const blurredWithBlur = blurred.filter((sel) => {
      // Find the rule opened by this selector text: walk from every
      // occurrence of the selector and pick the opening `{` at depth 0.
      const needle = sel;
      let from = 0;
      while (true) {
        const selIdx = css.indexOf(needle, from);
        if (selIdx === -1) return false;
        // Boundary check: the selector must not be a substring of a longer
        // identifier (e.g. `.que-public-nav` inside `.que-public-nav-wrap`).
        const before = selIdx > 0 ? css[selIdx - 1] : " ";
        const after = css[selIdx + needle.length];
        const boundary = /\s|[,>+~{}*:]/;
        if (!boundary.test(before) || (after && !boundary.test(after))) {
          from = selIdx + needle.length;
          continue;
        }
        from = selIdx + needle.length;
        // The `{` belonging to this selector is the next non-brace,
        // non-comment token; scan forward char by char until `{`.
        let i = selIdx + needle.length;
        let inComment = false;
        while (i < css.length) {
          if (css[i] === "/" && css[i + 1] === "*") {
            inComment = true;
            i += 2;
            continue;
          }
          if (inComment) {
            if (css[i] === "*" && css[i + 1] === "/") {
              inComment = false;
              i += 2;
              continue;
            }
            i++;
            continue;
          }
          if (css[i] === "/" && css[i + 1] === "/") {
            const nl = css.indexOf("\n", i);
            i = nl === -1 ? css.length : nl + 1;
            continue;
          }
          if (css[i] === "{") break;
          i++;
        }
        if (i >= css.length || depthBefore[i] !== 0) continue;
        const bodyEnd = css.indexOf("}", i + 1);
        if (bodyEnd === -1) return false;
        return css.slice(i, bodyEnd).includes("blur(");
      }
    });
    for (const sel of blurredWithBlur) {
      // Strip ::before / ::after pseudo-elements — the contract closes the
      // base selectors, and a ::before blur is the same composited layer.
      const base = sel.replace(/::(before|after)$/, "");
      expect(ALLOWED_BLUR_SELECTORS as readonly string[]).toContain(base);
    }
    // And the closed set must not be silently smaller than what exists:
    // every allowed selector must have a real blurred rule in the sheet.
    expect(blurredWithBlur.length).toBeGreaterThan(0);
    const blurredBases = new Set(blurredWithBlur.map((s) => s.replace(/::(before|after)$/, "")));
    for (const sel of ALLOWED_BLUR_SELECTORS) {
      expect(blurredBases).toContain(sel);
    }
  });

  it("workspace content surfaces carry no backdrop-filter or blur chrome", () => {
    const css = read("src/styles.css");
    const code = codeOnly(css);
    const workspaceContent = css.slice(
      css.indexOf(".workspace-content"),
      css.indexOf(".workspace-content") + 3000,
    );
    if (workspaceContent.includes(".workspace-content")) {
      const block = codeOnly(workspaceContent);
      expect(block).not.toContain("backdrop-filter");
      expect(block).not.toContain("blur(");
    }
    void code;
  });

  it("the config is valid as a whole", () => {
    expect(isPerceivedSpeedConfigValid()).toBe(true);
  });

  it("FIRST_PAINT_PHASES is a closed three-phase set", () => {
    expect(FIRST_PAINT_PHASES).toEqual(["shell", "structure", "noncritical"]);
    expect(FIRST_PAINT_PHASES.every(isFirstPaintPhase)).toBe(true);
    expect(isFirstPaintPhase("lazy")).toBe(false);
    expect(isFirstPaintPhase("")).toBe(false);
  });
});

/* ---------------------------------------------------------------------------
 * 8. TODO.md §7.1 checklist — every item marked done, attributed to R7.1.
 * --------------------------------------------------------------------------- */

describe("TODO.md §7.1", () => {
  it("lists six checklist items", () => {
    const todo = read("TODO.md");
    const start = todo.indexOf("### 7.1");
    expect(start).toBeGreaterThan(-1);
    const section = todo.slice(start);
    const nextSection = section.slice(1).match(/^### \d/m);
    const end = nextSection ? (nextSection.index ?? section.length) : section.length;
    const rows = section
      .slice(0, end)
      .split("\n")
      .filter((line) => line.trim().startsWith("- ["));
    expect(rows).toHaveLength(6);
  });

  it("every §7.1 checklist item is marked done with R7.1 attribution", () => {
    const todo = read("TODO.md");
    const start = todo.indexOf("### 7.1");
    const section = todo.slice(start);
    const nextSection = section.slice(1).match(/^### \d/m);
    const end = nextSection ? (nextSection.index ?? section.length) : section.length;
    const rows = section
      .slice(0, end)
      .split("\n")
      .filter((line) => line.trim().startsWith("- ["));
    for (const row of rows) {
      expect(row.trim()).toMatch(/^- \[x\]/);
      expect(row).toContain("R7.1");
    }
  });

  it("the delivery table carries the R7.1 row above R6.2", () => {
    const todo = read("TODO.md");
    const r71 = todo.indexOf("| **R7.1");
    const r62 = todo.indexOf("| **R6.2");
    expect(r71).toBeGreaterThan(-1);
    expect(r62).toBeGreaterThan(-1);
    expect(r71).toBeLessThan(r62);
  });
});


/* ---------------------------------------------------------------------------
 * 9. Release evidence — source of truth stays synchronized with the contract.
 * --------------------------------------------------------------------------- */

describe("Phase 7.1 release evidence", () => {
  it("publishes a source-of-truth document for the pinned contract", () => {
    const document = read("docs/phase-7-1-perceived-speed-source-of-truth.md");
    expect(document).toContain("Phase 7.1");
    expect(document).toContain("PERCEIVED_SPEED_CONTRACT_VERSION 7.1.0");
    expect(document).toContain("TODO.md §7.1");
  });

  it("documents all six governed perceived-speed rules", () => {
    const document = read("docs/phase-7-1-perceived-speed-source-of-truth.md");
    for (const heading of [
      "First-paint ordering",
      "Early type and logo",
      "Code splitting",
      "Intent prefetching",
      "Churn guards",
      "Layout stability",
    ]) {
      expect(document).toContain(heading);
    }
  });

  it("records the closed route, preload, skeleton, and failure safeguards", () => {
    const document = read("docs/phase-7-1-perceived-speed-source-of-truth.md");
    for (const token of [
      "lazyRouteComponent",
      "IntentPrefetcher",
      "SKELETON_CLASS_FAMILY",
      "useDeferredValue",
      "no automatic retry",
      "30-second floor",
      "30–90-second band",
    ]) {
      expect(document).toContain(token);
    }
  });
});
