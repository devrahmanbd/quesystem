/**
 * BrandStyle — inject per-tenant CSS variables and optional custom CSS
 * for public profile pages.
 *
 * Audit fix 2026-12-19 (BrandStyle CSS injection): accent/secondary/font
 * values were interpolated unsanitized into a <style> tag, so a stored
 * tenant value like `red} </style><script>…` or `x; } body{display:none`
 * broke out of the variable declaration / style context. Every interpolated
 * value is now validated against a strict shape and dropped when it does
 * not match; custom CSS keeps the existing strip list, extended with
 * behavior/-moz-binding and any residual `</` sequence.
 */
/** Fallback tenant accent when a company has no accent_color set —
 *  the same default the public profile page applies. */
export const DEFAULT_TENANT_ACCENT = "#af3003";

/**
 * A CSS colour safe to interpolate: hex, or rgb()/rgba()/hsl()/hsla() with
 * only numeric/percentage/comma/slash/space arguments. Anything containing
 * braces, semicolons, angle brackets, url(, or a comment marker is rejected.
 */
export function sanitizeBrandColor(value?: string | null): string | null {
  if (!value) return null;
  const v = value.trim();
  if (/^#[0-9a-f]{3,8}$/i.test(v)) return v;
  if (/^(rgb|rgba|hsl|hsla)\(\s*[0-9.,%\s/]+\)$/i.test(v)) return v;
  return null;
}

/**
 * A font-family name safe to interpolate: letters, digits, spaces, and
 * hyphens only (e.g. "Playfair Display"). Returned quoted so a multi-word
 * family stays one token. Quotes/braces/semicolons in the stored value
 * reject it entirely.
 */
export function sanitizeFontFamily(value?: string | null): string | null {
  if (!value) return null;
  const v = value.trim().replace(/\s+/g, " ");
  if (!/^[A-Za-z0-9][A-Za-z0-9 -]{0,63}$/.test(v)) return null;
  return `"${v}"`;
}

/** Class-name scope safe to interpolate into a selector. */
export function sanitizeBrandScope(scope?: string | null): string {
  const v = (scope ?? "").trim();
  return /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(v) ? v : "que-brand";
}

/**
 * Strip dangerous constructs from owner-authored custom CSS before it is
 * placed inside a <style> tag:
 *  - </style> (and any residual </) escapes the tag
 *  - @import pulls remote stylesheets (data exfil/CSS injection)
 *  - url(...) can fire requests to attacker hosts; allow only data: URIs
 *  - expression(...) is legacy IE script execution
 *  - javascript:/vbscript: URI schemes
 *  - behavior/-moz-binding legacy script-binding vectors
 *  - HTML/JS comment markers used to break out of <style>
 */
export function sanitizeCustomCss(customCss?: string | null): string {
  const rawCustom = (customCss ?? "").slice(0, 20000);
  return rawCustom
    .replace(/<\/?style[^>]*>/gi, "")
    .replace(/<\/?script[^>]*>/gi, "")
    .replace(/<\//g, "")
    .replace(/@import[^;]*;?/gi, "")
    .replace(/expression\s*\([^)]*\)/gi, "")
    .replace(/url\s*\(\s*(?!['"]?data:)[^)]*\)/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/vbscript\s*:/gi, "")
    .replace(/behavior\s*:[^;}]*/gi, "")
    .replace(/-moz-binding\s*:[^;}]*/gi, "")
    .replace(/<!--|-->/g, "");
}

export function BrandStyle({
  scope = "que-brand",
  accent,
  secondary,
  fontHeading,
  fontBody,
  customCss,
}: {
  scope?: string;
  accent?: string | null;
  secondary?: string | null;
  fontHeading?: string | null;
  fontBody?: string | null;
  customCss?: string | null;
}) {
  const safeScope = sanitizeBrandScope(scope);
  const safeAccent = sanitizeBrandColor(accent);
  const safeSecondary = sanitizeBrandColor(secondary);
  const safeFontHeading = sanitizeFontFamily(fontHeading);
  const safeFontBody = sanitizeFontFamily(fontBody);

  const vars: string[] = [];
  if (safeAccent) {
    // Also remap shadcn semantic tokens so existing components (buttons,
    // links, focus rings) visually reflect the tenant brand without each
    // call site having to opt in to --brand-accent.
    vars.push(`--brand-accent:${safeAccent};`);
    vars.push(`--primary:${safeAccent};`);
    vars.push(`--ring:${safeAccent};`);
  }
  if (safeSecondary) {
    vars.push(`--brand-secondary:${safeSecondary};`);
    vars.push(`--accent:${safeSecondary};`);
  }
  if (safeFontHeading) vars.push(`--brand-font-heading:${safeFontHeading},ui-serif,Georgia,serif;`);
  if (safeFontBody)
    vars.push(`--brand-font-body:${safeFontBody},ui-sans-serif,system-ui,sans-serif;`);

  const safeCustom = sanitizeCustomCss(customCss);

  const css = [
    `.${safeScope}{${vars.join("")}}`,
    safeFontBody ? `.${safeScope}{font-family:var(--brand-font-body);}` : "",
    safeFontHeading
      ? `.${safeScope} .font-display,.${safeScope} h1,.${safeScope} h2,.${safeScope} h3{font-family:var(--brand-font-heading);}`
      : "",
    safeCustom,
  ]
    .filter(Boolean)
    .join("\n");

  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
