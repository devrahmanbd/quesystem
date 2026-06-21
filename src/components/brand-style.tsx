/**
 * BrandStyle — inject per-tenant CSS variables and optional custom CSS
 * into the public profile pages. Scoped to a wrapper class so a tenant's
 * custom CSS cannot leak into the dashboard.
 */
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
  if (accent) vars.push(`--brand-accent: ${accent};`);
  if (secondary) vars.push(`--brand-secondary: ${secondary};`);
  if (fontHeading) vars.push(`--brand-font-heading: ${fontHeading}, ui-serif, Georgia, serif;`);
  if (fontBody) vars.push(`--brand-font-body: ${fontBody}, ui-sans-serif, system-ui, sans-serif;`);

  const sanitizedCss = (customCss ?? "")
    .replace(/<\/?style/gi, "")
    .replace(/@import[^;]*;?/gi, "")
    .slice(0, 20000);

  const css = `
.${scope} { ${vars.join(" ")} }
${fontBody ? `.${scope} { font-family: var(--brand-font-body); }` : ""}
${fontHeading ? `.${scope} .font-display, .${scope} h1, .${scope} h2, .${scope} h3 { font-family: var(--brand-font-heading); }` : ""}
${sanitizedCss ? `.${scope} { ${"/* tenant CSS */"} } .${scope} { all: revert-layer; } @scope (.${scope}) { ${sanitizedCss} }` : ""}
`.trim();

  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
