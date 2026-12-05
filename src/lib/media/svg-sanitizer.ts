/**
 * SVG Sanitization Pipeline (TODO.md step 165).
 *
 * Strips executable scripts, dangerous tags (<script>, <foreignObject>, <use>),
 * inline event handlers, and protocol-smuggled URLs from SVG XML sources.
 * Guarantees that only sanitized, well-formed SVGs are persisted.
 */

export interface SvgSanitizeResult {
  valid: boolean;
  sanitizedSvg: string;
  removedThreats: string[];
}

const FORBIDDEN_SVG_TAGS = [
  "script",
  "foreignobject",
  "applet",
  "object",
  "embed",
  "iframe",
  "meta",
  "link",
  "form",
];

const DANGEROUS_ATTRIBUTES = [
  /^on[a-z]+/i, // All inline event handlers (onload, onclick, onerror, etc.)
];

const DANGEROUS_PROTOCOLS = /^\s*(?:javascript|data|vbscript):/i;

/**
 * Sanitizes an SVG string, stripping any forbidden tags, attributes, and scripts.
 */
export function sanitizeSvg(svgContent: string): SvgSanitizeResult {
  const removedThreats: string[] = [];

  if (!svgContent || typeof svgContent !== "string") {
    return { valid: false, sanitizedSvg: "", removedThreats: ["Empty or invalid SVG content"] };
  }

  let cleaned = svgContent.trim();

  // Basic validation that it looks like an SVG
  if (!/<svg[\s>]/i.test(cleaned)) {
    return { valid: false, sanitizedSvg: "", removedThreats: ["Not a valid SVG root element"] };
  }

  // 1. Strip CDATA wrappers or comments containing scripts
  cleaned = cleaned.replace(/<!\[CDATA\[[\s\S]*?\]\]>/gi, "");

  // 2. Strip XML entity declarations and DTD subsets (preventing billion-laughs entity expansion attacks)
  if (/<!ENTITY/i.test(cleaned) || /<!DOCTYPE/i.test(cleaned)) {
    removedThreats.push("Banned XML DTD entity declaration or DOCTYPE");
    cleaned = cleaned.replace(/<!DOCTYPE\b[^>\[]*(?:\[[\s\S]*?\])?\s*>/gi, "");
    cleaned = cleaned.replace(/<!ENTITY\b[\s\S]*?>/gi, "");
    // Also remove custom entity references that aren't standard XML entities
    cleaned = cleaned.replace(
      /&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)[a-zA-Z0-9_]+;/g,
      "",
    );
  }

  // 3. Strip all forbidden tags and their inner contents
  for (const tag of FORBIDDEN_SVG_TAGS) {
    const tagRegex = new RegExp(`<\\s*${tag}\\b[\\s\\S]*?(?:<\\/\\s*${tag}\\s*>|\\/>)`, "gi");
    if (tagRegex.test(cleaned)) {
      removedThreats.push(`Removed forbidden <${tag}> tag`);
      cleaned = cleaned.replace(tagRegex, "");
    }
  }

  // 4. Strip <use> tags that reference external or malicious resources
  const useRegex = /<\s*use\b[\s\S]*?(?:<\/\s*use\s*>|\/>)/gi;
  if (useRegex.test(cleaned)) {
    removedThreats.push("Removed <use> tag to prevent reference exploitation");
    cleaned = cleaned.replace(useRegex, "");
  }

  // 5. Strip all inline event handlers (onload, onclick, onerror, onbegin, etc.)
  cleaned = cleaned.replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, (match) => {
    removedThreats.push(`Stripped inline event handler: ${match.trim()}`);
    return "";
  });

  // 6. Strip dangerous href/xlink:href protocols (javascript:, vbscript:, data:)
  cleaned = cleaned.replace(
    /\s+(?:xlink:)?href\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi,
    (match, val) => {
      const unquoted = String(val)
        .replace(/^["']|["']$/g, "")
        .trim();
      if (DANGEROUS_PROTOCOLS.test(unquoted)) {
        removedThreats.push(`Stripped dangerous protocol link: ${unquoted}`);
        return "";
      }
      return match;
    },
  );

  // 7. Strip <style> tags containing url() expressions or behavior
  cleaned = cleaned.replace(/<\s*style\b[\s\S]*?<\/\s*style\s*>/gi, (match) => {
    if (/url\s*\(|expression\s*\(|behavior\s*:/i.test(match)) {
      removedThreats.push("Stripped malicious CSS in <style> block");
      return "";
    }
    return match;
  });

  // 8. Strip inline style attributes with url() expressions
  cleaned = cleaned.replace(/\s+style\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, (match, val) => {
    if (/url\s*\(|expression\s*\(|behavior\s*:/i.test(val)) {
      removedThreats.push("Stripped malicious url() in style attribute");
      return "";
    }
    return match;
  });

  // Check if SVG structure is still intact
  const hasSvgTag = /<\s*svg\b[^>]*>/i.test(cleaned) && /<\/\s*svg\s*>/i.test(cleaned);

  return {
    valid: hasSvgTag,
    sanitizedSvg: cleaned,
    removedThreats,
  };
}

/**
 * Step 195: Log malicious SVG upload threats to security_events audit trail.
 */
export async function auditMaliciousSvgUpload(
  tenantId: string,
  userId: string | null,
  fileName: string,
  threats: string[],
): Promise<void> {
  if (!threats || threats.length === 0) return;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } =
      await import("@/lib/security-events.server");
    await logSecurityEvent(supabaseAdmin, {
      tenantId,
      event: SECURITY_EVENTS.CONTENT_SVG_SANITIZED_MALICIOUS,
      severity: SECURITY_SEVERITY.WARNING,
      actor: { user_id: userId },
      payload: {
        file_name: fileName,
        threat_count: threats.length,
        threats: threats.slice(0, 5),
      },
    });
  } catch {
    /* best-effort logging */
  }
}
