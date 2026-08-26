import { useEffect } from "react";
import { track } from "@/lib/analytics";

const RAIL_PREFERENCE_KEY = "que-workspace-rail";
const DENSITY_PREFERENCE_KEY = "que-workspace-density";
const DIAGNOSTIC_WINDOW_MS = 60_000;
const MAX_DIAGNOSTICS_PER_WINDOW = 6;

export type WorkspaceDensity = "comfortable" | "compact";

type DiagnosticValue = string | number | boolean | null | undefined;
type WorkspaceDiagnosticName =
  | "foundation_ready"
  | "preference_read_failed"
  | "preference_write_failed"
  | "invalid_preference"
  | "capability_fallback"
  | "capability_sync"
  | "preference_changed";

type WorkspaceDiagnosticProps = Record<string, DiagnosticValue>;
type MediaQueryListener = (event: MediaQueryListEvent) => void;

let diagnosticTimestamps: number[] = [];

function sanitizeDiagnosticProps(
  props: WorkspaceDiagnosticProps,
): Record<string, string | number | boolean> {
  return Object.fromEntries(
    Object.entries(props)
      .filter(([, value]) => value !== undefined && value !== null)
      .slice(0, 8)
      .map(([key, value]) => [
        key.slice(0, 48),
        typeof value === "string" ? value.slice(0, 96) : value,
      ]),
  ) as Record<string, string | number | boolean>;
}

/**
 * Sends only consent-gated, non-identifying UX diagnostics through the existing
 * analytics pipeline. A local sliding window prevents client-side state changes,
 * broken storage, or media-query flapping from creating an event flood.
 */
export function trackWorkspaceDiagnostic(
  name: WorkspaceDiagnosticName,
  props: WorkspaceDiagnosticProps = {},
) {
  if (typeof window === "undefined") return false;

  const now = Date.now();
  diagnosticTimestamps = diagnosticTimestamps.filter(
    (timestamp) => now - timestamp < DIAGNOSTIC_WINDOW_MS,
  );
  if (diagnosticTimestamps.length >= MAX_DIAGNOSTICS_PER_WINDOW) return false;

  diagnosticTimestamps.push(now);
  try {
    track(`workspace_${name}`, sanitizeDiagnosticProps(props));
    return true;
  } catch {
    // Analytics must never break navigation, interaction, or preference persistence.
    return false;
  }
}

export function readWorkspaceRailPreference(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const value = window.localStorage.getItem(RAIL_PREFERENCE_KEY);
    // Signal QUE desktop navigation prioritizes first-use orientation. Existing
    // explicit compact preferences remain respected; only a missing preference
    // defaults to labels plus icons so the rail is usable without discovery.
    if (value === null || value === "expanded") return true;
    if (value === "compact") return false;
    trackWorkspaceDiagnostic("invalid_preference", { preference: value });
    return false;
  } catch {
    trackWorkspaceDiagnostic("preference_read_failed");
    return false;
  }
}

export function persistWorkspaceRailPreference(expanded: boolean) {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(RAIL_PREFERENCE_KEY, expanded ? "expanded" : "compact");
    trackWorkspaceDiagnostic("preference_changed", { expanded });
    return true;
  } catch {
    trackWorkspaceDiagnostic("preference_write_failed", { expanded });
    return false;
  }
}

/**
 * Presentation-only user preference. It never participates in route selection,
 * authorization, booking state, or any server request. A malformed or
 * unavailable browser-storage value falls back to Comfortable.
 */
export function readWorkspaceDensityPreference(): WorkspaceDensity {
  if (typeof window === "undefined") return "comfortable";
  try {
    const value = window.localStorage.getItem(DENSITY_PREFERENCE_KEY);
    if (value === null || value === "comfortable") return "comfortable";
    if (value === "compact") return "compact";
    trackWorkspaceDiagnostic("invalid_preference", { preference: value });
    return "comfortable";
  } catch {
    trackWorkspaceDiagnostic("preference_read_failed", { preference: "density" });
    return "comfortable";
  }
}

export function persistWorkspaceDensityPreference(density: WorkspaceDensity) {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(DENSITY_PREFERENCE_KEY, density);
    trackWorkspaceDiagnostic("preference_changed", { preference: "density", density });
    return true;
  } catch {
    trackWorkspaceDiagnostic("preference_write_failed", { preference: "density", density });
    return false;
  }
}

function listenToMediaQuery(query: MediaQueryList, listener: MediaQueryListener) {
  if (typeof query.addEventListener === "function") {
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
  }

  // Legacy Safari fallback. The branch is deliberately isolated so modern browsers
  // retain native `change` listeners without weakening their type guarantees.
  const legacyQuery = query as MediaQueryList & {
    addListener?: (callback: MediaQueryListener) => void;
    removeListener?: (callback: MediaQueryListener) => void;
  };
  legacyQuery.addListener?.(listener);
  return () => legacyQuery.removeListener?.(listener);
}

/**
 * Diagnostic-only foundation for the workspace root. CSS remains the primary
 * rendering mechanism, while TeamShell owns live capability attributes and
 * deterministic fallbacks when users change motion or contrast preferences.
 */
export function WorkspaceFoundation() {
  useEffect(() => {
    const workspace = document.querySelector<HTMLElement>(".que-workspace");
    if (!workspace) {
      trackWorkspaceDiagnostic("capability_fallback", { capability: "workspace_root_missing" });
      return;
    }

    workspace.dataset.foundation = "ready";
    workspace.dataset.density = readWorkspaceDensityPreference();

    try {
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      const increasedContrast = window.matchMedia("(prefers-contrast: more)");
      const reducedTransparency = window.matchMedia("(prefers-reduced-transparency: reduce)");

      // Capability attributes are owned by TeamShell's guarded
      // `useWorkspaceMotion` hook. Foundation observes the same media queries
      // only for diagnostics, preventing two effects from racing to write or
      // clear the shell's live state during preference changes.
      const syncCapabilities = () => {
        trackWorkspaceDiagnostic("capability_sync", {
          motion: reducedMotion.matches ? "reduced" : "standard",
          contrast: increasedContrast.matches ? "more" : "standard",
          transparency: reducedTransparency.matches ? "reduced" : "standard",
        });
      };

      syncCapabilities();
      trackWorkspaceDiagnostic("foundation_ready", {
        motion: reducedMotion.matches ? "reduced" : "standard",
        contrast: increasedContrast.matches ? "more" : "standard",
        transparency: reducedTransparency.matches ? "reduced" : "standard",
      });

      const onPreferenceChange = () => syncCapabilities();
      const cleanups = [
        listenToMediaQuery(reducedMotion, onPreferenceChange),
        listenToMediaQuery(increasedContrast, onPreferenceChange),
        listenToMediaQuery(reducedTransparency, onPreferenceChange),
      ];

      return () => {
        cleanups.forEach((cleanup) => cleanup());
        delete workspace.dataset.foundation;
        delete workspace.dataset.density;
      };
    } catch {
      // The guarded motion hook owns the conservative reduced fallback. Keep
      // this component non-authoritative so a failed observer cannot overwrite
      // a newer capability snapshot from the shell owner.
      trackWorkspaceDiagnostic("capability_fallback", { capability: "media_query" });

      return () => {
        delete workspace.dataset.foundation;
        delete workspace.dataset.density;
      };
    }
  }, []);

  return null;
}
