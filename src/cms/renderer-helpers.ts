/**
 * Pure URL / embed helpers shared by the public renderer and its
 * security tests. Non-component module: kept out of renderer-v2.tsx
 * so that file only exports components.
 */

const DANGEROUS_PROTOCOLS = /^(javascript|data|vbscript|file):/i;

export function sanitizeLink(href?: string | null): string | undefined {
  if (!href) return undefined;
  const trimmed = href.trim();
  if (DANGEROUS_PROTOCOLS.test(trimmed)) {
    return "#";
  }
  return trimmed;
}

export function sanitizeImageUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (DANGEROUS_PROTOCOLS.test(trimmed)) {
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
