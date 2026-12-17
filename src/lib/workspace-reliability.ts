/**
 * Pure degradation helpers for the workspace reliability hotfix.
 * Kept dependency-free so every rule is unit-testable without a browser,
 * a session, or a live backend. These helpers only shape presentation;
 * server functions and RLS remain the authority on every read/write.
 */

export type AuthGuardState = "authenticated" | "anonymous" | "transient";

/**
 * Classify a local session read. A stored session is enough to enter the
 * workspace shell (server functions still enforce identity per call); a
 * missing session is anonymous; a read failure with an auth status is
 * anonymous, anything else (network, timeout, 5xx) is transient and must
 * never be presented as a sign-out.
 */
export function classifyAuthGuard(input: {
  hasSessionUser: boolean;
  errorStatus?: number | null;
  timedOut?: boolean;
}): AuthGuardState {
  if (input.hasSessionUser) return "authenticated";
  if (input.timedOut) return "transient";
  if (input.errorStatus === 401 || input.errorStatus === 403) return "anonymous";
  if (input.errorStatus != null) return "transient";
  return "anonymous";
}

const RETURN_TO_PREFIXES = ["/dashboard", "/staff", "/manager", "/admin", "/account"] as const;

/**
 * Accept only same-origin workspace paths as a post-sign-in destination.
 * Rejects absolute/protocol-relative URLs, backslashes, control characters,
 * and anything outside the authenticated namespaces (open-redirect guard).
 */
export function sanitizeReturnTo(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return undefined;
  if (/[\\\s<>"'`]/.test(trimmed)) return undefined;
  const pathname = trimmed.split(/[?#]/)[0];
  const allowed = RETURN_TO_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (!allowed) return undefined;
  return trimmed.slice(0, 512);
}

/** Honor a validated return-to unless it targets /admin without admin routing. */
export function resolvePostAuthDestination(
  returnTo: string | undefined,
  fallback: "/admin" | "/dashboard",
): string {
  const safe = sanitizeReturnTo(returnTo);
  if (!safe) return fallback;
  if (safe.startsWith("/admin") && fallback !== "/admin") return fallback;
  return safe;
}

/** Public price with currency; never a bare number. Falls back to USD. */
export function formatPublicPrice(priceCents: number, currency?: string | null): string {
  const code =
    typeof currency === "string" && /^[A-Za-z]{3}$/.test(currency.trim())
      ? currency.trim().toUpperCase()
      : "USD";
  try {
    return new Intl.NumberFormat("en-CA", { style: "currency", currency: code }).format(
      priceCents / 100,
    );
  } catch {
    return `$${(priceCents / 100).toFixed(2)}`;
  }
}

export type LocationLabelState = "named" | "pending" | "unavailable" | "unassigned";

/**
 * A location whose lookup has not settled (or was never enabled for this
 * role) is pending, not "unavailable" — the latter is reserved for a
 * settled lookup that genuinely has no matching location.
 */
export function locationLabel(input: {
  locationId: string | null | undefined;
  name?: string | null;
  lookupSettled: boolean;
}): { state: LocationLabelState; label: string } {
  if (!input.locationId) return { state: "unassigned", label: "Unassigned" };
  if (input.name) return { state: "named", label: input.name };
  if (!input.lookupSettled) return { state: "pending", label: "Location loading…" };
  return { state: "unavailable", label: "Location unavailable" };
}

export type TimezoneBanner = "utc-fallback" | "local-time" | "none";

/**
 * Exactly one timezone message: the UTC-fallback warning wins while the
 * timezone read is in error (even if a stale local-time sentence could be
 * derived from retained data), otherwise the local-time sentence.
 */
export function timezoneBanner(input: {
  isError: boolean;
  hasLocalSentence: boolean;
}): TimezoneBanner {
  if (input.isError) return "utc-fallback";
  if (input.hasLocalSentence) return "local-time";
  return "none";
}

/** Shared locations query key so every surface reuses one cache entry. */
export const LOCATIONS_QUERY_KEY = ["my-locations"] as const;
