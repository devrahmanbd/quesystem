import type { ResponsiveOverrides } from "@/cms/blocks/builder-contract";

/**
 * Breakpoint inheritance engine (TODO.md steps 93 & 94, §U4).
 *
 * Responsiveness flows strictly in a 3-tier cascade:
 *   Desktop (Base) ──> Tablet (≤ 1024px) ──> Mobile (≤ 767px)
 *
 * Rules:
 *   1. Desktop defines the default properties (base style + desktop overrides).
 *   2. Tablet inherits Desktop unless explicitly overridden on Tablet.
 *   3. Mobile inherits Tablet (which inherited Desktop) unless explicitly overridden on Mobile.
 *   4. Clearing an override on Mobile reverts to Tablet's resolved value (or Desktop if unset on Tablet).
 *   5. Pure immutable operations — never mutate the input responsive record.
 */

export type DeviceMode = "desktop" | "tablet" | "mobile";

export const DEVICE_MODES: readonly DeviceMode[] = ["desktop", "tablet", "mobile"] as const;

export interface DeviceConfig {
  id: DeviceMode;
  label: string;
  shortLabel: string;
  maxWidthPx: number | null; // null = full width (desktop)
  breakpointDesc: string;
}

export const DEVICE_CONFIGS: Record<DeviceMode, DeviceConfig> = {
  desktop: {
    id: "desktop",
    label: "Desktop",
    shortLabel: "Desktop",
    maxWidthPx: null,
    breakpointDesc: "> 1024px",
  },
  tablet: {
    id: "tablet",
    label: "Tablet",
    shortLabel: "Tablet (≤ 1024px)",
    maxWidthPx: 1024,
    breakpointDesc: "≤ 1024px",
  },
  mobile: {
    id: "mobile",
    label: "Mobile",
    shortLabel: "Mobile (≤ 767px)",
    maxWidthPx: 390, // standard phone preview width per §U4 / mobile 390px requirement
    breakpointDesc: "≤ 767px",
  },
};

/**
 * Resolve effective CSS styles for a specific device mode by evaluating
 * the cascade: Desktop -> Tablet -> Mobile.
 */
export function resolveResponsiveStyle(
  baseStyle?: Record<string, unknown> | null,
  responsive?: ResponsiveOverrides | null,
  device: DeviceMode = "desktop",
): Record<string, string> {
  const result: Record<string, string> = {};

  // 1. Desktop tier: base style properties
  if (baseStyle) {
    for (const [k, v] of Object.entries(baseStyle)) {
      if (v != null && v !== "") result[k] = String(v);
    }
  }
  if (responsive?.desktop) {
    for (const [k, v] of Object.entries(responsive.desktop)) {
      if (v != null && v !== "") result[k] = String(v);
    }
  }

  if (device === "desktop") return result;

  // 2. Tablet tier: inherits Desktop, applies tablet overrides
  if (responsive?.tablet) {
    for (const [k, v] of Object.entries(responsive.tablet)) {
      if (v != null && v !== "") result[k] = String(v);
    }
  }

  if (device === "tablet") return result;

  // 3. Mobile tier: inherits Tablet (which inherited Desktop), applies mobile overrides
  if (responsive?.mobile) {
    for (const [k, v] of Object.entries(responsive.mobile)) {
      if (v != null && v !== "") result[k] = String(v);
    }
  }

  return result;
}

export type OverrideOrigin = "local" | "inherited-tablet" | "inherited-desktop" | "default";

/**
 * Determine where a given style key's effective value comes from for the active device.
 */
export function getOverrideOrigin(
  key: string,
  responsive?: ResponsiveOverrides | null,
  device: DeviceMode = "desktop",
): OverrideOrigin {
  if (device === "desktop") {
    return responsive?.desktop && key in responsive.desktop ? "local" : "default";
  }

  if (device === "tablet") {
    if (responsive?.tablet && key in responsive.tablet) return "local";
    if (responsive?.desktop && key in responsive.desktop) return "inherited-desktop";
    return "default";
  }

  // Mobile
  if (responsive?.mobile && key in responsive.mobile) return "local";
  if (responsive?.tablet && key in responsive.tablet) return "inherited-tablet";
  if (responsive?.desktop && key in responsive.desktop) return "inherited-desktop";
  return "default";
}

/**
 * Set an explicit override for a device mode. Pure immutable update.
 */
export function setResponsiveOverride(
  responsive: ResponsiveOverrides | undefined,
  device: DeviceMode,
  key: string,
  value: string,
): ResponsiveOverrides {
  const currentDeviceOverrides = (responsive?.[device] as Record<string, unknown>) ?? {};
  return {
    ...responsive,
    [device]: {
      ...currentDeviceOverrides,
      [key]: value,
    },
  };
}

/**
 * Clear a specific override for a device mode, returning it to inherited state.
 */
export function clearResponsiveOverride(
  responsive: ResponsiveOverrides | undefined,
  device: DeviceMode,
  key: string,
): ResponsiveOverrides {
  if (!responsive || !responsive[device]) return responsive ?? {};
  const current = { ...(responsive[device] as Record<string, unknown>) };
  delete current[key];
  return {
    ...responsive,
    [device]: current,
  };
}

/**
 * Check if element is visible on the given device breakpoint.
 */
export function isElementVisibleOnDevice(
  responsive?: ResponsiveOverrides | null,
  device: DeviceMode = "desktop",
): boolean {
  if (!responsive?.visibility) return true;
  if (device === "desktop" && responsive.visibility.hideOnDesktop) return false;
  if (device === "tablet" && responsive.visibility.hideOnTablet) return false;
  if (device === "mobile" && responsive.visibility.hideOnMobile) return false;
  return true;
}

/**
 * Update element visibility for a specific device breakpoint.
 */
export function updateElementVisibility(
  responsive: ResponsiveOverrides | undefined,
  device: DeviceMode,
  hidden: boolean,
): ResponsiveOverrides {
  const currentVis = responsive?.visibility ?? {};
  const keyMap: Record<DeviceMode, "hideOnDesktop" | "hideOnTablet" | "hideOnMobile"> = {
    desktop: "hideOnDesktop",
    tablet: "hideOnTablet",
    mobile: "hideOnMobile",
  };
  return {
    ...responsive,
    visibility: {
      ...currentVis,
      [keyMap[device]]: hidden,
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Content props & validation helpers (Step 90 & 91)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Validate and sanitize an in-page CSS anchor ID.
 * Must match ^[a-z0-9-]+$ without leading '#' or illegal chars.
 */
export function validateAnchor(raw: string): { ok: boolean; sanitized: string; error?: string } {
  const trimmed = raw.trim().replace(/^#/, "");
  if (!trimmed) return { ok: true, sanitized: "" };
  const sanitized = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!/^[a-z0-9-_]+$/.test(sanitized)) {
    return { ok: false, sanitized, error: "Anchor may only contain letters, numbers, and dashes." };
  }
  return { ok: true, sanitized };
}

/**
 * Validate button / CTA link. Rejects dangerous protocols (XSS prevention per step 99).
 */
export function validateLink(raw: string): {
  ok: boolean;
  type: "internal" | "external" | "invalid";
  sanitized: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, type: "internal", sanitized: "" };

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("vbscript:")
  ) {
    return {
      ok: false,
      type: "invalid",
      sanitized: "",
      error: "Dangerous link protocol rejected.",
    };
  }

  if (trimmed.startsWith("/") || trimmed.startsWith("#")) {
    return { ok: true, type: "internal", sanitized: trimmed };
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      new URL(trimmed);
      return { ok: true, type: "external", sanitized: trimmed };
    } catch {
      return { ok: false, type: "invalid", sanitized: trimmed, error: "Malformed URL format." };
    }
  }

  // Treat root-relative path fallback (e.g. "contact-us" -> "/contact-us")
  return { ok: true, type: "internal", sanitized: `/${trimmed}` };
}

/**
 * Validate and resolve video URLs (YouTube, Vimeo, direct MP4).
 */
export function validateVideoUrl(raw: string): {
  ok: boolean;
  provider: "youtube" | "vimeo" | "direct" | "unknown";
  embedUrl?: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, provider: "unknown" };

  // YouTube match: youtube.com/watch?v=ID or youtu.be/ID
  const ytMatch = trimmed.match(
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/,
  );
  if (ytMatch) {
    return {
      ok: true,
      provider: "youtube",
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytMatch[1]}`,
    };
  }

  // Vimeo match: vimeo.com/ID
  const vimeoMatch = trimmed.match(
    /vimeo\.com\/(?:channels\/(?:\w+\/)?|groups\/(?:[^\/]*)\/videos\/|album\/(?:\d+)\/video\/|video\/|)(\d+)/,
  );
  if (vimeoMatch) {
    return {
      ok: true,
      provider: "vimeo",
      embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
    };
  }

  // Direct MP4 / WebM
  if (/\.(mp4|webm|ogg)$/i.test(trimmed)) {
    return { ok: true, provider: "direct", embedUrl: trimmed };
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return { ok: true, provider: "unknown", embedUrl: trimmed };
  }

  return {
    ok: false,
    provider: "unknown",
    error: "Please enter a valid YouTube, Vimeo, or video URL.",
  };
}
