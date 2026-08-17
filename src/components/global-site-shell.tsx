/**
 * GlobalSiteShell — the canonical global shell every QUE public page inherits.
 *
 * ONE BRAND → ONE SHELL → MANY PURPOSEFUL PAGES.
 *
 * The shell provides:
 *   1. The shared header (PublicSiteNav) — logo, Product / Solutions /
 *      Resources / Company mega groups, Sign in, and the primary CTA.
 *   2. A skip link for keyboard users.
 *   3. The shared QueSiteFooter on every page.
 *
 * Pages keep their own narrative and visual composition inside the shell.
 * Pages that need special composition (e.g. the docs sidebar layout or the
 * flagship landing hero) may render the header and footer individually, but
 * the same components are used so the shell identity never drifts.
 */

import type { ReactNode } from "react";
import { QueSiteFooter } from "@/components/que-site-footer";
import { PublicSiteNav } from "@/components/public-site-nav";

export function GlobalSiteShell({ children }: { children: ReactNode }) {
  return (
    <div className="que-site-shell">
      <a href="#que-main-content" className="que-site-shell__skip">
        Skip to content
      </a>
      <PublicSiteNav />
      <main id="que-main-content">{children}</main>
      <QueSiteFooter />
    </div>
  );
}

/**
 * Shell header + footer pair for pages that render a custom main
 * composition (flagship landing, docs layout, marketing long-form pages).
 * Using this helper guarantees the same header and footer even when the
 * page's main markup is not wrapped by GlobalSiteShell.
 */
export function SiteHeader() {
  return (
    <>
      <a href="#que-main-content" className="que-site-shell__skip">
        Skip to content
      </a>
      <PublicSiteNav />
    </>
  );
}

export function SiteFooter() {
  return <QueSiteFooter />;
}

/**
 * Brand-scope wrapper applied to every shell-bearing public page.
 *
 * The canonical shell draws from the flagship palette tokens
 * (--qf-ink / --qf-paper / --qf-line / --qf-acid), which only exist inside
 * the `.que-flagship` scope today. This helper re-emits the same palette
 * under a dedicated scope so every page in the shell — flagship landing,
 * marketing long-form, docs, trust pages — renders header and footer from
 * one palette definition. If the flagship palette moves to :root later,
 * this helper becomes a no-op and can be removed.
 */
export function SitePaletteScope({ children }: { children: ReactNode }) {
  return <div className="que-site-palette">{children}</div>;
}
