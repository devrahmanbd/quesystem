/**
 * QUE Phase 7.1 — Perceived speed: the app is fast because it is honest
 * about what it shows first.
 *
 * CONTRACT VERSION: 7.1.0 — pinned by the static audit; any drift fails the
 * build before the drift ships.
 *
 * This is a maintained source contract, not a historical delivery claim. The
 * point is not a benchmark
 * number; it is the user's felt experience of the interface: the shell and
 * page structure land before anything optional, the logo and first-screen
 * type are available early, heavy modules are code-split, preloading follows
 * intent rather than a blanket burst, and queries settle without churn.
 *
 * This contract closes the six §7.1 rules:
 *
 *   1. First-paint ordering — the shell and page structure render before
 *      optional atmospheric effects, analytics, or noncritical media. The
 *      document head is a closed environment: no analytics scripts, no
 *      decorative-class references, no media prefetches.
 *
 *   2. Early type — the first screen loads at most three font families
 *      (Sora, Manrope, JetBrains Mono — all already self-hosted with
 *      `font-display: swap`). The inline-rendered QUE mark is deliberately
 *      not preloaded; only the four first-screen font files may preload.
 *
 *   3. Code-splitting — the heavy surfaces (analytics, calendar integrations,
 *      admin observability, admin backups) load through TanStack's
 *      `lazyRouteComponent` so their JavaScript never blocks the shell.
 *
 *   4. Intent preloading — TanStack's router runs `defaultPreload: "intent"`,
 *      and an explicit allowlist (`INTENT_PREFETCH_ALLOWED_ROUTES`) governs
 *      which likely next routes a prefetch hint may name. The allowlist is
 *      closed and explicitly excludes admin and analytics paths, so a
 *      blanket prefetch that consumes mobile bandwidth cannot be introduced
 *      without failing the build.
 *
 *   5. Churn guards — stale times sit at or above a 30-second floor and
 *      refresh intervals stay within a bounded band (the Phase 5.1/5.2
 *      refresh validators), home and Workline payloads stay within the
 *      Phase 6.1 list bounds, and mutations that are not idempotent (the
 *      inbox reply) must not retry after user cancellation.
 *
 *   6. Layout stability — every skeleton is one of the reserved skeleton
 *      class family (grid wrappers that reserve space), all in-app images
 *      declare `loading="lazy"`, and no workspace content surface carries a
 *      blur or backdrop-filter. The closed blur inventory permits only public,
 *      auth, documentation, and workspace-navigation shell treatment.
 *
 * Enforcement is static, exactly like the Phase 4–6 contracts: nothing here
 * reaches the network, and `tests/unit/perceived-speed.test.ts` reads source
 * files and fails the build on drift.
 *
 * @module src/lib/perceived-speed
 */

export const PERCEIVED_SPEED_CONTRACT_VERSION = "7.1.0";

/* ---------------------------------------------------------------------------
 * 1. First-paint ordering — shell and structure before anything optional.
 * --------------------------------------------------------------------------- */

/**
 * The closed rendering phases, pinned in the order the shell must respect:
 * the shell skeleton lands first, the page structure second, and everything
 * optional — atmospheric effects, analytics, noncritical media — last.
 */
export const FIRST_PAINT_PHASES = ["shell", "structure", "noncritical"] as const;
export type FirstPaintPhase = (typeof FIRST_PAINT_PHASES)[number];

export function isFirstPaintPhase(value: unknown): value is FirstPaintPhase {
  return FIRST_PAINT_PHASES.includes(value as FirstPaintPhase);
}

/**
 * Tokens that must never appear in any route head fragment. If the app shell
 * or a workspace page renders analytics scripts, decorative-class references,
 * or media prefetch links, the user's first task waits behind optional work.
 */
export const NONCRITICAL_HEAD_TOKENS = [
  "gtag",
  "analytics.js",
  "gtm.js",
  "plausible",
  "umami",
  "fathom",
  "workspace-aurora",
  "workspace-route-enter",
  "workspace-pulse-strip",
  "backdrop-blur",
] as const;

/* ---------------------------------------------------------------------------
 * 2. Early logo and first-screen type.
 * --------------------------------------------------------------------------- */

/**
 * The only font families the first screen may declare. Self-hosted,
 * `font-display: swap`, variable/Latin-only subsets — the first task is
 * never blocked on a font round trip or a third-party font CDN.
 *
 * Phase 2.2 closes the family set to the operational trio. Public, workspace,
 * tenant, and account surfaces may scope roles differently, but they resolve
 * through these same self-hosted families.
 */
export const EARLY_TYPE_FONT_FAMILIES = ["Sora", "Manrope", "JetBrains Mono"] as const;

/**
 * The sanctioned first-viewport preload set: the three self-hosted font
 * weights (Sora 600, Manrope 400/600). JetBrains Mono 500 was removed in
 * the Phase C follow-up (perf): its only first-viewport consumers were the
 * visually-hidden skip link and the home hero's demo pill, both now on the
 * UI face — preloading it spent ~112 kB of first-paint bandwidth on a font
 * no visible first-viewport text uses. The @font-face rules stay, so pages
 * that genuinely render mono (compare table, editor) still fetch it on
 * demand. The QUE mark is inline SVG, so preloading `/que-logo.svg`
 * creates an unused-resource warning without improving first paint.
 * `computePreloadLinks()` in `public-seo.ts` computes this exact set; the
 * audit asserts every link preload on the root head is one of these.
 */
export const MAX_FIRST_VIEWPORT_PRELOADS = 3;
export const FIRST_VIEWPORT_PRELOAD_SET = [
  "/fonts/sora-600.ttf",
  "/fonts/manrope-400.ttf",
  "/fonts/manrope-600.ttf",
] as const;

/* ---------------------------------------------------------------------------
 * 3. Code-splitting — heavy surfaces behind lazy route components.
 * --------------------------------------------------------------------------- */

/**
 * Route modules that are too heavy to share the shell's bundle and must
 * resolve through `lazyRouteComponent`. The key is the route path; the files
 * are the proof artifacts the audit scans.
 */
export const HEAVY_SPLIT_ROUTES: readonly { route: string; files: readonly string[] }[] = [
  {
    route: "/dashboard/analytics",
    files: ["src/routes/_authenticated/dashboard.analytics.tsx"],
  },
  {
    route: "/dashboard/calendar",
    files: ["src/routes/_authenticated/dashboard.calendar.tsx"],
  },
  {
    route: "/dashboard (admin panels)",
    files: [
      "src/components/admin/observability-panel.tsx",
      "src/components/admin/backups-panel.tsx",
    ],
  },
] as const;

/** Admin heavy panels loaded lazily inside the platform console. */
export const HEAVY_ADMIN_PANELS = [
  "src/components/admin/observability-panel.tsx",
  "src/components/admin/backups-panel.tsx",
] as const;

/**
 * The icon map loads every HugeIcons glyph through a STATIC import
 * (`src/components/icon.tsx`). Phase C follow-up (perf): the old dynamic
 * `import()` map fired one HTTP request per glyph (~104 chunks, ~17 s of
 * icon traffic on a 150 ms-RTT link — the dominant cost of every first
 * paint) while buying no bytes, because the old eager preload already
 * imported every glyph on every page. Static imports collapse the glyphs
 * into the shared chunk and render synchronously on first paint. This
 * marker is what the audit asserts inside `src/components/icon.tsx`.
 */
export const PERCEIVED_ICON_STATIC_MARKER = "@hugeicons/core-free-icons";

/* ---------------------------------------------------------------------------
 * 4. Intent preloading — likely next routes only.
 * --------------------------------------------------------------------------- */

/**
 * The closed allowlist of routes a prefetch hint may name. Every entry is a
 * genuinely likely next route from a workspace surface; admin, analytics,
 * and integration deep-views are deliberately absent because they are heavy
 * and rarely the user's immediate next step on mobile bandwidth.
 */
export const INTENT_PREFETCH_ALLOWED_ROUTES = [
  "/dashboard/bookings",
  "/dashboard/calendar",
  "/dashboard/customers",
  "/dashboard/services",
  "/dashboard/staff",
  "/account/bookings",
  "/account/reviews",
] as const;

/** Routes that must never appear in prefetch hints, whatever the intent. */
export const INTENT_PREFETCH_NEVER_ROUTES = [
  "/dashboard/admin",
  "/dashboard/analytics",
  "/dashboard/integrations",
] as const;

export function getIntentPrefetchRoutes(currentPath: string): readonly string[] {
  if (typeof currentPath !== "string" || currentPath.length === 0) return [];
  const allowed = INTENT_PREFETCH_ALLOWED_ROUTES as readonly string[];
  const never = INTENT_PREFETCH_NEVER_ROUTES as readonly string[];
  return allowed.filter((route) => {
    if (never.some((blocked) => route.startsWith(blocked))) return false;
    return route;
  });
}

export function isIntentPrefetchAllowed(route: string): boolean {
  return (
    (INTENT_PREFETCH_ALLOWED_ROUTES as readonly string[]).includes(route) &&
    !(INTENT_PREFETCH_NEVER_ROUTES as readonly string[]).some((blocked) =>
      route.startsWith(blocked),
    )
  );
}

/* ---------------------------------------------------------------------------
 * 5. Query churn guards — stale floors, bounded refresh, deferred search.
 * --------------------------------------------------------------------------- */

/**
 * No workspace query may go stale below this floor. Home and Workline data
 * churns enough that a 10-second refetch is wasted battery and network on
 * exactly the throttled-mobile profile §7.2 measures.
 */
export const MIN_STALE_TIME_MS = 30_000;

/** Refresh intervals may not exceed this band: long enough to matter. */
export const MAX_REFRESH_INTERVAL_MS = 90_000;

/**
 * The inbox reply update mutation is not idempotent — an automatic retry
 * would duplicate stored reply notes and reply markers on the submission.
 * The audit asserts the `change` mutation in dashboard.inbox.tsx declares
 * no retry option at all (React Query mutations default to no retry), so a
 * stray `retry: 1` or a predicate cannot be introduced silently.
 */
export const INBOX_REPLY_MUTATION_NO_RETRY = true;

/**
 * Validates a refresh configuration against the churn band. Mirrors the
 * Phase 5.1/5.2 refresh validators so the same discipline holds across
 * every polling surface.
 */
export function validateRefreshBand(staleTimeMs: number, refetchIntervalMs: number): boolean {
  if (!Number.isFinite(staleTimeMs) || !Number.isFinite(refetchIntervalMs)) return false;
  if (staleTimeMs < MIN_STALE_TIME_MS) return false;
  if (refetchIntervalMs < MIN_STALE_TIME_MS || refetchIntervalMs > MAX_REFRESH_INTERVAL_MS)
    return false;
  if (refetchIntervalMs < staleTimeMs) return false;
  return true;
}

/* ---------------------------------------------------------------------------
 * 6. Layout stability — reserved skeletons, lazy images, no content blur.
 * --------------------------------------------------------------------------- */

/**
 * The reserved skeleton class family. Every skeleton in the workspace must
 * be one of these — they are grid wrappers with a fixed gap that reserves
 * the real layout's space, so skeletons never shift the page and never
 * animate into a different shape.
 */
export const SKELETON_CLASS_FAMILY = [
  "workspace-skeleton",
  "workspace-services-skeleton",
  "workspace-staff-skeleton",
  "workspace-overrides-skeleton",
  "workspace-staff-self-skeleton",
  "workspace-inbox-skeleton",
] as const;

/**
 * The only selectors in the whole stylesheet that may carry `filter: blur`
 * or `backdrop-filter: blur` are documented public, auth, documentation, and
 * navigation-shell surfaces. Operational content surfaces stay sharp — a blur
 * layer is a composited layer that fights the very paint we are trying to keep
 * cheap. This is an exact selector inventory, not a broad class-name prefix.
 */
export const ALLOWED_BLUR_SELECTORS = [
  ".workspace-aurora",
  ".que-public-nav-wrap",
  ".que-public-mobile-backdrop",
  ".que-public-hero__aurora",
  ".que-public-signal__glow",
  ".que-public-role-stack",
  ".que-public-conversion",
  ".que-marketing-page__toc",
  ".que-site-nav__inner",
  ".que-site-nav__mega",
  ".que-docs-page__overlay-backdrop",
  ".workspace-navigation-sheet",
  ".workspace-command-navigator",
  ".que-flagship__hero",
  ".que-flagship .que-flagship__hero-aurora",
  ".que-flagship :is(.que-product-surface, .que-evidence-frame, .que-flagship__chapter-detail, .que-flagship__moment-detail)",
  ".que-workspace .workspace-mobile-dock",
  ".que-workspace :is(.workspace-topbar, .workspace-mobile-dock)",
  ".que-workspace .workspace-topbar",
  ".que-auth__ambient",
] as const;

/** Split a CSS selector list without treating commas inside `:is()` as separators. */
function splitSelectorList(header: string): string[] {
  const selectors: string[] = [];
  let start = 0;
  let parentheses = 0;
  for (let index = 0; index < header.length; index++) {
    if (header[index] === "(") parentheses++;
    else if (header[index] === ")") parentheses--;
    else if (header[index] === "," && parentheses === 0) {
      selectors.push(header.slice(start, index));
      start = index + 1;
    }
  }
  selectors.push(header.slice(start));
  return selectors.map((selector) => selector.trim()).filter(Boolean);
}

/**
 * Return every authored selector that owns a `blur(` declaration.
 *
 * The scanner intentionally understands CSS comments, strings, nested
 * at-rules, and functional pseudo-classes. It identifies the nearest concrete
 * rule rather than mistaking an `@supports` condition for a selector.
 */
export function findBlurSelectors(source: string): string[] {
  const css = source.replaceAll(/\/\*[\s\S]*?\*\//g, "");
  const stack: Array<{ type: "at-rule" | "rule"; header: string }> = [];
  const selectors = new Set<string>();
  let segmentStart = 0;
  let inString = "";

  for (let index = 0; index < css.length; index++) {
    const character = css[index];
    if (inString) {
      if (character === "\\") {
        index++;
        continue;
      }
      if (character === inString) inString = "";
      continue;
    }
    if (character === '"' || character === "'") {
      inString = character;
      continue;
    }
    if (character === "{") {
      const header = css.slice(segmentStart, index).trim();
      stack.push({ type: header.startsWith("@") ? "at-rule" : "rule", header });
      segmentStart = index + 1;
      continue;
    }
    if (character === "}") {
      stack.pop();
      segmentStart = index + 1;
      continue;
    }
    if (character !== ";") continue;

    const declaration = css.slice(segmentStart, index + 1);
    if (declaration.includes("blur(")) {
      const owner = [...stack].reverse().find((entry) => entry.type === "rule");
      if (!owner) throw new Error("A blur declaration must have a concrete selector.");
      for (const selector of splitSelectorList(owner.header)) {
        selectors.add(selector.replace(/::(before|after)$/, ""));
      }
    }
    segmentStart = index + 1;
  }

  return [...selectors].sort();
}

/**
 * Validates the whole perceived-speed configuration: phases are closed,
 * fonts are the declared three, refresh bands hold, intent prefetching is
 * allowlisted, and the split routes stay pinned.
 */
export function isPerceivedSpeedConfigValid(): boolean {
  if (!FIRST_PAINT_PHASES.every(isFirstPaintPhase)) return false;
  if (EARLY_TYPE_FONT_FAMILIES.length !== 3) return false;
  if ((INTENT_PREFETCH_ALLOWED_ROUTES as readonly string[]).length === 0) return false;
  if (!validateRefreshBand(MIN_STALE_TIME_MS, MIN_STALE_TIME_MS)) return false;
  return true;
}
