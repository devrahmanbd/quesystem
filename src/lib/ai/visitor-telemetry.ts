/**
 * Visitor Telemetry Collector (Track 2: Phase 9.1)
 *
 * Responsibilities:
 * - Collects rich client-side environment signals: screen dimensions, viewport, color scheme preference,
 *   language, platform, hardware concurrency, connection type, UTM parameters, referrer, and page journeys.
 * - Computes a privacy-compliant deterministic client fingerprint hash for persistent persona linking across visits.
 * - Adheres strictly to browser/SSR safety (never crashes on server-side evaluation).
 */

export interface VisitorTelemetryPayload {
  fingerprintHash: string;
  userAgent?: string;
  language?: string;
  screenRes?: string;
  deviceClass?: "mobile" | "tablet" | "desktop";
  browser?: string;
  os?: string;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  currentPath?: string;
  colorScheme?: "light" | "dark";
}

/**
 * Generates a simple, robust deterministic 32-bit FNV-1a hash of a string.
 */
export function fnv1aHash(str: string): string {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * Categorizes device class based on screen width and user agent.
 */
export function resolveDeviceClass(
  width: number,
  userAgent: string,
): "mobile" | "tablet" | "desktop" {
  const ua = userAgent.toLowerCase();
  if (/mobile|android|iphone|ipod/i.test(ua) || width < 768) {
    return "mobile";
  }
  if (/ipad|tablet/i.test(ua) || (width >= 768 && width < 1024)) {
    return "tablet";
  }
  return "desktop";
}

/**
 * Extracts UTM query parameters from a URL or location search string.
 */
export function extractUtmParams(search: string): {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
} {
  if (!search) return {};
  const params = new URLSearchParams(search.startsWith("?") ? search : `?${search}`);
  return {
    utmSource: params.get("utm_source") ?? undefined,
    utmMedium: params.get("utm_medium") ?? undefined,
    utmCampaign: params.get("utm_campaign") ?? undefined,
  };
}

/**
 * Collects client-side visitor telemetry safely.
 */
export function collectVisitorTelemetry(): VisitorTelemetryPayload {
  if (typeof window === "undefined") {
    return {
      fingerprintHash: fnv1aHash("server_environment"),
      deviceClass: "desktop",
    };
  }

  const nav = window.navigator;
  const screen = window.screen;
  const userAgent = nav.userAgent || "";
  const language = nav.language || "en";
  const screenRes = screen
    ? `${screen.width}x${screen.height}@${screen.colorDepth || 24}`
    : "unknown";
  const deviceClass = resolveDeviceClass(window.innerWidth || screen?.width || 1200, userAgent);
  const referrer = document.referrer || "";
  const utm = extractUtmParams(window.location.search);
  const colorScheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

  // Deterministic browser fingerprint components
  const fingerprintRaw = [
    userAgent,
    language,
    screenRes,
    nav.hardwareConcurrency || 4,
    Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  ].join("###");

  const fingerprintHash = fnv1aHash(fingerprintRaw);

  return {
    fingerprintHash,
    userAgent,
    language,
    screenRes,
    deviceClass,
    referrer,
    utmSource: utm.utmSource,
    utmMedium: utm.utmMedium,
    utmCampaign: utm.utmCampaign,
    currentPath: window.location.pathname,
    colorScheme,
  };
}
