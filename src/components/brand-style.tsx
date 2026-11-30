/**
 * BrandStyle — inject per-tenant CSS variables and optional custom CSS
 * for public profile pages. Custom CSS is owner-authored so we render it
 * verbatim, only stripping <style> tag boundaries and @import to keep
 * the document parser stable.
 */
/** Fallback tenant accent when a company has no accent_color set —
 *  the same default the public profile page applies. */
export const DEFAULT_TENANT_ACCENT = "#af3003";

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
  const vars: string[] = [];
  if (accent) {
    // Also remap shadcn semantic tokens so existing components (buttons,
    // links, focus rings) visually reflect the tenant brand without each
    // call site having to opt in to --brand-accent.
    vars.push(`--brand-accent:${accent};`);
    vars.push(`--primary:${accent};`);
    vars.push(`--ring:${accent};`);
  }
  if (secondary) {
    vars.push(`--brand-secondary:${secondary};`);
    vars.push(`--accent:${secondary};`);
  }
  if (fontHeading) vars.push(`--brand-font-heading:${fontHeading},ui-serif,Georgia,serif;`);
  if (fontBody) vars.push(`--brand-font-body:${fontBody},ui-sans-serif,system-ui,sans-serif;`);

  // Strip dangerous CSS constructs before injection:
  //  - </style> escapes the tag
  //  - @import pulls remote stylesheets (data exfil/CSS injection)
  //  - url(...) can fire requests to attacker hosts; allow only data: URIs
  //  - expression(...) is legacy IE script execution
  //  - javascript:/vbscript: URI schemes
  //  - HTML/JS comment markers used to break out of <style>
  const rawCustom = (customCss ?? "").slice(0, 20000);
  const safeCustom = rawCustom
    .replace(/<\/?style[^>]*>/gi, "")
    .replace(/@import[^;]*;?/gi, "")
    .replace(/expression\s*\([^)]*\)/gi, "")
    .replace(/url\s*\(\s*(?!['"]?data:)[^)]*\)/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/vbscript\s*:/gi, "")
    .replace(/<!--|-->/g, "")
    .replace(/<\/?script[^>]*>/gi, "");

  const css = [
    `.${scope}{${vars.join("")}}`,
    fontBody ? `.${scope}{font-family:var(--brand-font-body);}` : "",
    fontHeading
      ? `.${scope} .font-display,.${scope} h1,.${scope} h2,.${scope} h3{font-family:var(--brand-font-heading);}`
      : "",
    safeCustom,
  ]
    .filter(Boolean)
    .join("\n");

  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
