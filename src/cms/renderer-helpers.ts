/**
 * Pure URL / embed helpers shared by the public renderer and its
 * security tests. Non-component module: kept out of renderer-v2.tsx
 * so that file only exports components.
 */

// Audit fix 2026-12-19: scheme detection must see through the whitespace /
// control-character obfuscation browsers strip during URL parsing
// ("java\tscript:", " javascript:", "\u0001javascript:") — a plain
// ^javascript: test on the trimmed string misses those and the browser
// still executes them on click. Detection therefore runs on a copy with
// every C0 control / space / DEL removed, and only an allowlist of schemes
// survives; relative URLs, fragments, and queries pass unchanged.
const ALLOWED_LINK_SCHEMES = new Set(["http", "https", "mailto", "tel", "sms"]);
const ALLOWED_IMAGE_SCHEMES = new Set(["http", "https"]);

function schemeOf(url: string): string | null {
  // eslint-disable-next-line no-control-regex -- stripping C0 controls is the sanitizer itself
  const compact = url.replace(/[\u0000-\u0020\u007f]/g, "");
  const match = compact.match(/^([a-z][a-z0-9+.-]*):/i);
  return match ? match[1].toLowerCase() : null;
}

export function sanitizeLink(href?: string | null): string | undefined {
  if (!href) return undefined;
  const trimmed = href.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("//")) return "#";
  const scheme = schemeOf(trimmed);
  if (scheme && !ALLOWED_LINK_SCHEMES.has(scheme)) {
    return "#";
  }
  return trimmed;
}

export function sanitizeImageUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("//")) return undefined;
  const scheme = schemeOf(trimmed);
  if (scheme && !ALLOWED_IMAGE_SCHEMES.has(scheme)) {
    return undefined;
  }
  return trimmed;
}

export interface ParsedVideoEmbed {
  valid: boolean;
  provider?: "youtube" | "vimeo";
  embedUrl?: string;
  videoId?: string;
}

export function parseVideoEmbed(
  rawUrl?: string | null,
  options: { autoplay?: boolean; loop?: boolean; controls?: boolean } = {},
): ParsedVideoEmbed {
  if (!rawUrl) return { valid: false };
  const trimmed = rawUrl.trim();

  // YouTube match:
  // - youtube.com/watch?v=ID
  // - youtu.be/ID
  // - youtube.com/embed/ID
  // - youtube-nocookie.com/embed/ID
  // - youtube.com/shorts/ID
  const ytMatch = trimmed.match(
    /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?|shorts)\/|.*[?&]v=)|youtu\.be\/)([^"&?/ ]{11})/i,
  );
  if (ytMatch && ytMatch[1]) {
    const id = ytMatch[1];
    const params = new URLSearchParams();
    if (options.autoplay) params.set("autoplay", "1");
    if (options.loop) {
      params.set("loop", "1");
      params.set("playlist", id);
    }
    if (options.controls === false) params.set("controls", "0");
    params.set("rel", "0");
    params.set("modestbranding", "1");
    const query = params.toString();
    return {
      valid: true,
      provider: "youtube",
      videoId: id,
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}${query ? `?${query}` : ""}`,
    };
  }

  // Vimeo match:
  // - vimeo.com/ID
  // - player.vimeo.com/video/ID
  const vimeoMatch = trimmed.match(/(?:vimeo\.com\/|player\.vimeo\.com\/video\/)([0-9]+)/i);
  if (vimeoMatch && vimeoMatch[1]) {
    const id = vimeoMatch[1];
    const params = new URLSearchParams();
    params.set("dnt", "1"); // Privacy: Do Not Track
    if (options.autoplay) params.set("autoplay", "1");
    if (options.loop) params.set("loop", "1");
    const query = params.toString();
    return {
      valid: true,
      provider: "vimeo",
      videoId: id,
      embedUrl: `https://player.vimeo.com/video/${id}?${query}`,
    };
  }

  return { valid: false };
}
