/**
 * Content-surface feature flags (TODO.md step 11, 2026-09-04).
 *
 * One closed registry deciding whether a content-platform surface is reachable.
 * Purpose: an unfinished surface must be ABSENT from the dashboard, never a
 * broken or dead-end screen (ROADMAP §3.1). Two gates compose, and the phase
 * gate dominates:
 *
 * 1. **Phase gate** — a surface whose delivery phase has not passed its release
 *    gate is permanently off, for every plan, owner included. This is what
 *    keeps the product honest during the rebuild.
 * 2. **Plan gate** — once a surface's phase is released, plan-tier limits may
 *    still disable it for a tenant (hooking the plan feature columns, e.g.
 *    `plans.builder_pages_max`). The default hook treats a positive limit as
 *    entitlement; tenants can pass explicit overrides via company settings.
 *
 * Pure module: no server functions, no IO. Route/server wiring lands with each
 * surface's phase; until then nothing calls this at runtime — the registry is
 * the design record plus the "absent, not broken" contract.
 */
export const CONTENT_FLAGS_VERSION = "1.0.0" as const;

export type ContentSurface =
  | "pageBuilder"
  | "pageEditor"
  | "classicPostEditor"
  | "seoSuite"
  | "mediaLibrary"
  | "themeGallery"
  | "menuManager";

export type SurfacePhaseStatus = "in-build" | "release-gated" | "released";

export type ContentSurfaceFlag = {
  surface: ContentSurface;
  /** Delivering TODO.md phase, for the phase gate. */
  deliveringPhase: string;
  /** Phase-gate state; flips to "released" only with the step-200 evidence record. */
  phase: SurfacePhaseStatus;
  /** Capability family that will guard the surface once Phase B enforcement lands. */
  capability: string;
  /** Plan feature column consulted by the default plan hook (null = no plan gate). */
  planFeature: string | null;
  /** Canonical dashboard entry route once the surface ships. */
  entryRoute: string | null;
};

export const CONTENT_SURFACE_FLAGS: readonly ContentSurfaceFlag[] = [
  {
    surface: "pageBuilder",
    deliveringPhase: "Phase E–F (steps 77–128)",
    phase: "in-build",
    capability: "pages.edit",
    planFeature: "builder_pages_max",
    entryRoute: "/dashboard/pages/$id/build",
  },
  {
    surface: "pageEditor",
    deliveringPhase: "Phase D (steps 53–76)",
    phase: "in-build",
    capability: "pages.edit",
    planFeature: null,
    entryRoute: "/dashboard/pages/$id",
  },
  {
    surface: "classicPostEditor",
    deliveringPhase: "Phase H (steps 143–162)",
    phase: "in-build",
    capability: "posts.edit",
    planFeature: null,
    entryRoute: "/dashboard/cms/$id",
  },
  {
    surface: "seoSuite",
    deliveringPhase: "Phase J (steps 171–188)",
    phase: "in-build",
    capability: "seo.manage",
    planFeature: null,
    entryRoute: "/dashboard/seo",
  },
  {
    surface: "mediaLibrary",
    deliveringPhase: "Phase I (steps 163–170)",
    phase: "in-build",
    capability: "media.read",
    planFeature: "max_storage_mb",
    entryRoute: "/dashboard/media",
  },
  {
    surface: "themeGallery",
    deliveringPhase: "Phase G (steps 129–142)",
    phase: "in-build",
    capability: "themes.manage",
    planFeature: null,
    entryRoute: "/dashboard/themes",
  },
  {
    surface: "menuManager",
    deliveringPhase: "Phase G (steps 133, 37)",
    phase: "in-build",
    capability: "menus.manage",
    planFeature: null,
    entryRoute: "/dashboard/menus",
  },
] as const;

export type PlanFeatureShape = Record<string, number | boolean | null | undefined>;

export type FlagContext = {
  /** Plan feature row for the tenant (plans table subset). Optional. */
  planFeatures?: PlanFeatureShape;
  /** Explicit tenant-level overrides (e.g. from company settings) — wins over plan defaults. */
  overrides?: Partial<Record<ContentSurface, boolean>>;
};

export type SurfaceEvaluation =
  | { surface: ContentSurface; enabled: true }
  | {
      surface: ContentSurface;
      enabled: false;
      /** Why the surface is absent — drives honest gating UI, never a dead screen. */
      reason: "phase-not-released" | "plan-does-not-include" | "tenant-override-off";
    };

/**
 * Default plan hook: a numeric limit > 0 or boolean true counts as entitlement.
 * Replaceable per-surface once plan semantics sharpen (Phase C step 38).
 */
export function defaultPlanIncludes(planFeature: string, planFeatures?: PlanFeatureShape): boolean {
  if (!planFeature) return true;
  const value = planFeatures?.[planFeature];
  if (value === true) return true;
  if (typeof value === "number") return Number.isFinite(value) && value > 0;
  return false;
}

/**
 * Gate order (pure, fully branch-testable without mutating the registry):
 * tenant override off → phase gate → plan gate. The phase gate dominates the
 * plan gate: no plan tier can surface unreleased work.
 */
export function evaluateSurfaceState(
  surface: ContentSurface,
  phase: SurfacePhaseStatus,
  planIncludes: boolean,
  overrideOff: boolean,
): SurfaceEvaluation {
  if (overrideOff) return { surface, enabled: false, reason: "tenant-override-off" };
  if (phase !== "released") return { surface, enabled: false, reason: "phase-not-released" };
  if (!planIncludes) return { surface, enabled: false, reason: "plan-does-not-include" };
  return { surface, enabled: true };
}

export function evaluateContentSurface(
  surface: ContentSurface,
  context: FlagContext = {},
): SurfaceEvaluation {
  const flag = CONTENT_SURFACE_FLAGS.find((f) => f.surface === surface);
  if (!flag) throw new Error(`Unknown content surface: ${surface}`);
  const overrideOff =
    context.overrides !== undefined &&
    surface in context.overrides &&
    context.overrides[surface] === false;
  return evaluateSurfaceState(
    surface,
    flag.phase,
    defaultPlanIncludes(flag.planFeature ?? "", context.planFeatures),
    overrideOff,
  );
}

/** Surfaces a navigation may render entries for right now (empty until release gates pass). */
export function enabledContentSurfaces(context: FlagContext = {}): ContentSurface[] {
  return CONTENT_SURFACE_FLAGS.filter(
    (flag) => evaluateContentSurface(flag.surface, context).enabled,
  ).map((flag) => flag.surface);
}
