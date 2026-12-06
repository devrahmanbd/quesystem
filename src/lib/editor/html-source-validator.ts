import { sanitizePastedHtml, isSafeUrl } from "./paste-sanitizer";

export interface HtmlValidationResult {
  valid: boolean;
  sanitizedHtml: string;
  errors: string[];
}

const FORBIDDEN_TAG_PATTERNS = [
  {
    tag: "script",
    regex: /<\s*script\b[^>]*>/i,
    reason: "Script execution (<script>) is forbidden.",
  },
  {
    tag: "iframe",
    regex: /<\s*iframe\b[^>]*>/i,
    reason: "Embedded iframes (<iframe>) are forbidden in posts.",
  },
  {
    tag: "style",
    regex: /<\s*style\b[^>]*>/i,
    reason: "Style blocks (<style>) are forbidden; use theme typography.",
  },
  {
    tag: "form",
    regex: /<\s*form\b[^>]*>/i,
    reason: "Form elements (<form>) are forbidden in post bodies.",
  },
  {
    tag: "object",
    regex: /<\s*object\b[^>]*>/i,
    reason: "Object plugins (<object>) are forbidden.",
  },
  {
    tag: "embed",
    regex: /<\s*embed\b[^>]*>/i,
    reason: "Embedded objects (<embed>) are forbidden.",
  },
  {
    tag: "meta",
    regex: /<\s*meta\b[^>]*>/i,
    reason: "Meta tags (<meta>) are forbidden inside content.",
  },
];

/**
 * Step 148: HTML Source Validator and Sanitizer.
 * Performs strict validation on raw HTML input, reporting actionable error reasons
 * for any forbidden or malformed elements.
 */
export function validateAndSanitizeSourceHtml(rawHtml: string): HtmlValidationResult {
  const errors: string[] = [];

  if (!rawHtml || typeof rawHtml !== "string") {
    return { valid: true, sanitizedHtml: "", errors: [] };
  }

  // 1. Check for banned tags
  for (const { tag, regex, reason } of FORBIDDEN_TAG_PATTERNS) {
    if (regex.test(rawHtml)) {
      errors.push(reason);
    }
  }

  // 2. Check for event handlers
  if (/\s+on[a-z]+\s*=/i.test(rawHtml)) {
    errors.push("Inline event handlers (e.g. onclick, onerror) are forbidden.");
  }

  // 3. Check for dangerous URL schemes
  if (/href\s*=\s*["']?\s*(?:javascript|data|vbscript):/i.test(rawHtml)) {
    errors.push("JavaScript, data, or VBScript URIs in links are forbidden.");
  }

  // 4. Basic tag balance check for core container tags
  const openTags: string[] = [];
  const tagRegex = /<\/?([a-zA-Z0-9]+)[^>]*>/g;
  let match: RegExpExecArray | null;

  const voidTags = new Set(["br", "hr", "img", "input"]);

  while ((match = tagRegex.exec(rawHtml)) !== null) {
    const fullTag = match[0];
    const tagName = match[1].toLowerCase();

    if (voidTags.has(tagName) || fullTag.endsWith("/>")) {
      continue;
    }

    if (fullTag.startsWith("</")) {
      const lastOpen = openTags.pop();
      if (lastOpen !== tagName) {
        errors.push(
          `Mismatched closing tag: expected </${lastOpen || "none"}>, found </${tagName}>.`,
        );
      }
    } else {
      openTags.push(tagName);
    }
  }

  if (openTags.length > 0) {
    errors.push(`Unclosed HTML tags detected: ${openTags.map((t) => `<${t}>`).join(", ")}.`);
  }

  if (errors.length > 0) {
    return {
      valid: false,
      sanitizedHtml: "",
      errors,
    };
  }

  // Pass through the strict sanitizer
  const sanitized = sanitizePastedHtml(rawHtml);

  return {
    valid: true,
    sanitizedHtml: sanitized,
    errors: [],
  };
}
