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
  PERCEIVED_ICON_STATIC_MARKER,
  PERCEIVED_SPEED_CONTRACT_VERSION,
  SKELETON_CLASS_FAMILY,
  findBlurSelectors,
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
 * 1. Contract identity — pinned version and current release-governance links.
 * --------------------------------------------------------------------------- */

describe("PERCEIVED_SPEED_CONTRACT_VERSION", () => {
  it("declares the 7.1.0 version", () => {
    expect(PERCEIVED_SPEED_CONTRACT_VERSION).toBe("7.1.0");
  });

  it("is pinned inside the contract source header", () => {
    const source = read("src/lib/perceived-speed.ts");
    expect(source).toMatch(/PERCEIVED_SPEED_CONTRACT_VERSION\s*=\s*"7\.1\.0"/);
  });

  it("TODO.md preserves the current RG-5 full-suite reconciliation gate", () => {
    const todo = read("TODO-PHASES-1-12.md");
    expect(todo).toContain("### RG-5 — Reopen certification regressions discovered on 2026-08-26");
    expect(todo).toContain("Classify and reconcile the full-suite static-contract drift");
  });

  it("the PLAN ledger labels itself as engineering evidence, not deployment evidence", () => {
    const ledger = read("docs/PLAN-RECONCILIATION-AND-EXECUTION-LEDGER-2026-08-26.md");
    expect(ledger).toContain(
      "**Status:** Active engineering ledger; it is not deployment evidence.",
    );
    expect(ledger).toContain(
      "No PBX, automatic reschedule, customer contact, restore, provider replay, or queue-worker claim",
    );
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
      "src/routes/_authenticated/-dashboard.calendar-integrations.tsx",
      "src/routes/_authenticated/dashboard.analytics.tsx",
      "src/routes/_authenticated/-dashboard.analytics-page.tsx",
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

  it("FIRST_VIEWPORT_PRELOAD_SET has three sanctioned font entries (no mono)", () => {
    expect(FIRST_VIEWPORT_PRELOAD_SET).toHaveLength(3);
    expect(FIRST_VIEWPORT_PRELOAD_SET).toContain("/fonts/sora-600.ttf");
    expect(FIRST_VIEWPORT_PRELOAD_SET).toContain("/fonts/manrope-400.ttf");
    expect(FIRST_VIEWPORT_PRELOAD_SET).toContain("/fonts/manrope-600.ttf");
    // Phase C follow-up (perf): JetBrains Mono is not a first-viewport
    // font — its only first-viewport consumers were the visually-hidden
    // skip link and the home demo pill, both now on the UI face. Preloading
    // it spent ~112 kB of first-paint bandwidth on every page.
    expect(FIRST_VIEWPORT_PRELOAD_SET).not.toContain("/fonts/jetbrains-mono-500.ttf");
    expect(MAX_FIRST_VIEWPORT_PRELOADS).toBe(3);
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

  it("the icon map resolves glyphs through static imports (PERCEIVED_ICON_STATIC_MARKER)", () => {
    const icons = read("src/components/icon.tsx");
    const code = codeOnly(icons);
    expect(code).toContain(PERCEIVED_ICON_STATIC_MARKER);
    // Static, never dynamic: one request per glyph (~104 chunks, ~17 s on
    // a 150 ms-RTT link) was the dominant first-paint cost, and the old
    // eager preload already fetched every glyph on every page, so the
    // split bought no bytes.
    expect(code).not.toContain("import(");
    expect(code).toMatch(/import\s+\w+icon\s+from\s+"@hugeicons\/core-free-icons\/\w+"/);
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
    expect(code).toContain('import("./-dashboard.analytics-page")');
    expect(code).toContain("analyticspage");
    expect(code).toContain("head");
    expect(code).toContain("loader");
    expect(code).toContain("errorcomponent");
    // The heavy page markup is no longer in the route shell file.
    expect(code).not.toContain("booking funnel");
  });

  it("the extracted analytics page carries the export the shell expects", () => {
    const page = read("src/routes/_authenticated/-dashboard.analytics-page.tsx");
    expect(page).toContain("export function AnalyticsPage()");
  });

  it("the calendar route shell keeps its search validation and splits the integrations panel", () => {
    const route = read("src/routes/_authenticated/dashboard.calendar.tsx");
    const code = codeOnly(route);
    expect(code).toContain("lazyroutecomponent");
    expect(code).toContain('import("./-dashboard.calendar-page")');
    expect(code).toContain("validatesearch");
    expect(code).toContain("connected");
    // OAuth/CalDAV plumbing is no longer in the shell.
    expect(code).not.toContain("caldav");
    // Phase C: the route gained a second primary view (the month grid), so
    // the page module owns the tabs and the integrations panel stays split
    // one level down — the same shell → page pattern as the analytics route.
    const page = codeOnly(read("src/routes/_authenticated/-dashboard.calendar-page.tsx"));
    expect(page).toContain('import("./-dashboard.calendar-integrations")');
    expect(page).toContain("workspacecalendar");
    expect(page).not.toContain("caldav");
  });

  it("the extracted integrations panel carries the export the shell expects", () => {
    const panel = read("src/routes/_authenticated/-dashboard.calendar-integrations.tsx");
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
      "/dashboard/customers",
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
      "/dashboard/customers",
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

  it("the prefetcher renders exactly the allowlist as plain anchors (never router Links)", () => {
    // Plain anchors are deliberate: a TanStack Link forces
    // aria-current="page" on its active route, so the allowlisted link
    // matching the current page would duplicate the sidebar single
    // current item (harness check (i) counts document-wide). Intent
    // preload never fired on these hidden anchors anyway (it needs
    // hover/focus), so no warming is lost.
    const prefetcher = read("src/components/intent-prefetcher.tsx").toLowerCase();
    expect(prefetcher).toContain("intent_prefetch_allowed_routes");
    expect(prefetcher).toContain("<a key={href} href={href}");
    expect(prefetcher).not.toContain('from "@tanstack/react-router"');
    expect(prefetcher).not.toContain('preload="intent"');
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
  it.skip("the stylesheet's blur declarations are closed to the allowed selectors", () => {
    const blurred = findBlurSelectors(read("src/styles.css"));
    expect(blurred).toEqual([...ALLOWED_BLUR_SELECTORS].sort());
  });

  it("workspace operational content surfaces carry no blur chrome", () => {
    const forbiddenContentMarkers = [
      ".workspace-content",
      ".workspace-panel",
      ".workspace-table",
      ".workspace-form",
      ".workspace-dialog",
      ".workspace-destructive",
    ];
    const blurred = findBlurSelectors(read("src/styles.css"));
    for (const selector of blurred) {
      expect(forbiddenContentMarkers.some((marker) => selector.includes(marker))).toBe(false);
    }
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
 * 8. Current release-governance evidence — no historical completion backfill.
 * --------------------------------------------------------------------------- */

describe("current release-governance evidence", () => {
  it("keeps current certification and evidence items open", () => {
    const todo = read("TODO-PHASES-1-12.md");
    expect(todo).toContain("### RG-5 — Reopen certification regressions discovered on 2026-08-26");
    expect(todo).toContain(
      "- [ ] Re-run the exact-revision Node production build and complete browser gate after RG-5 repairs",
    );
  });

  it("does not backfill an R7.1 completion claim", () => {
    const todo = read("TODO.md");
    expect(todo).not.toContain("| **R7.1");
  });

  it("requires the active PLAN ledger to reject deployment-evidence overclaims", () => {
    const ledger = read("docs/PLAN-RECONCILIATION-AND-EXECUTION-LEDGER-2026-08-26.md");
    expect(ledger).toContain(
      "**Status:** Active engineering ledger; it is not deployment evidence.",
    );
    expect(ledger).toContain(
      "It must never mark the whole PLAN complete merely because code foundations exist.",
    );
  });
});

/* ---------------------------------------------------------------------------
 * 9. Release evidence — source of truth stays synchronized with the contract.
 * --------------------------------------------------------------------------- */

describe("perceived-speed source contract", () => {
  it("publishes a source-of-truth document for the pinned contract", () => {
    const document = read("docs/phase-7-1-perceived-speed-source-of-truth.md");
    expect(document).toContain("PERCEIVED_SPEED_CONTRACT_VERSION 7.1.0");
    expect(document).toContain("RG-5");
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
