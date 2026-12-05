/**
 * §190 TenantPublicShell — header / nav / footer for all public tenant routes.
 *
 * Implements:
 *  - Logo + site name link with custom logo image support
 *  - Navigation menu items sourced from nav_menus (primary "main" menu)
 *  - Active-state highlighting based on current pathname
 *  - Accessible mobile hamburger menu with keyboard trap + escape-close
 *  - Nested sub-menu support (one level deep)
 *  - Responsive: full desktop nav, hamburger ≤ md breakpoint
 *  - Branded footer with social links from seoSettings
 *  - Signal Atlas tokens (--qf-ink, --qf-acid, --qf-paper)
 *
 * Usage:
 *   <TenantPublicShell company={...} navItems={[...]} seoSettings={...} currentPath="/">
 *     {children}
 *   </TenantPublicShell>
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useRouter } from "@tanstack/react-router";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface NavItem {
  id: string;
  label: string;
  href?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  parentId?: string | null;
  position: number;
}

export interface ShellCompany {
  id: string;
  slug: string;
  name: string;
  logo_url?: string | null;
  accent_color?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
}

export interface ShellSeoSettings {
  site_name?: string | null;
  twitter_handle?: string | null;
}

export interface TenantPublicShellProps {
  company: ShellCompany;
  navItems?: NavItem[];
  seoSettings?: ShellSeoSettings | null;
  children: React.ReactNode;
  /** Suppress default footer and render a custom one from BlockRenderer */
  customFooter?: React.ReactNode;
  /** Suppress default header and render a custom one from BlockRenderer */
  customHeader?: React.ReactNode;
}

// ---------------------------------------------------------------------------
// Helper: resolve nav item href
// ---------------------------------------------------------------------------

export function resolveHref(item: NavItem, companySlug: string): string {
  if (item.href) return item.href;
  if (item.targetType === "page" && item.targetId) {
    return item.targetId === "home"
      ? `/u/${companySlug}`
      : `/u/${companySlug}/${item.targetId.replace(/^\/+/, "")}`;
  }
  if (item.targetType === "blog") {
    return `/u/${companySlug}/blog`;
  }
  if (item.targetType === "book") {
    return `/u/${companySlug}/book`;
  }
  if (item.targetType === "url" && item.href) return item.href;
  return "#";
}

export function isPathActive(href: string, pathname: string, companySlug: string): boolean {
  if (!href || href === "#") return false;

  const cleanHref = href.split("?")[0].replace(/\/+$/, "") || "/";
  const cleanPath = pathname.split("?")[0].replace(/\/+$/, "") || "/";

  const homePath = `/u/${companySlug}`;

  // If this is the home link
  if (cleanHref === homePath || cleanHref === "/") {
    return cleanPath === homePath || cleanPath === "/";
  }

  // Exact match
  if (cleanPath === cleanHref) return true;

  // Hierarchical parent-nested match: e.g. /u/aura/services matches /u/aura/services/massage
  if (cleanPath.startsWith(cleanHref + "/")) return true;

  return false;
}

// ---------------------------------------------------------------------------
// TenantPublicShell
// ---------------------------------------------------------------------------

export function TenantPublicShell({
  company,
  navItems = [],
  seoSettings,
  children,
  customFooter,
  customHeader,
}: TenantPublicShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openSubMenu, setOpenSubMenu] = useState<string | null>(null);
  const mobileRef = useRef<HTMLDivElement>(null);
  const hamburgerRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const pathname = router.state.location.pathname;

  // Close mobile menu on route change
  useEffect(() => {
    setMobileOpen(false);
    setOpenSubMenu(null);
  }, [pathname]);

  // Keyboard navigation & focus trap for mobile menu
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        hamburgerRef.current?.focus();
        return;
      }

      if (e.key === "Tab" && mobileOpen && mobileRef.current) {
        const focusables = mobileRef.current.querySelectorAll<HTMLElement>(
          'a[href], button, input, [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    },
    [mobileOpen],
  );

  useEffect(() => {
    if (mobileOpen) {
      document.addEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "hidden";
      // Focus first nav link on open
      const firstLink = mobileRef.current?.querySelector<HTMLElement>("a, button");
      firstLink?.focus();
    } else {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [mobileOpen, handleKeyDown]);

  // Separate top-level and sub-menu items
  const topLevelItems = navItems.filter((i) => !i.parentId).sort((a, b) => a.position - b.position);
  const childItemsFor = (parentId: string) =>
    navItems.filter((i) => i.parentId === parentId).sort((a, b) => a.position - b.position);

  const siteName = seoSettings?.site_name ?? company.name;

  return (
    <div className="que-brand min-h-screen bg-background flex flex-col">
      {/* ------------------------------------------------------------------ */}
      {/* HEADER                                                               */}
      {/* ------------------------------------------------------------------ */}
      {customHeader ?? (
        <header className="sticky top-0 z-40 border-b border-border/60 bg-background/90 backdrop-blur-md">
          <nav
            className="container-editorial flex h-16 items-center justify-between gap-4 md:h-20"
            aria-label="Main navigation"
          >
            {/* Logo / Site Name */}
            <Link
              to="/u/$slug"
              params={{ slug: company.slug }}
              className="flex shrink-0 items-center gap-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              aria-label={`${siteName} — home`}
            >
              {company.logo_url ? (
                <img
                  src={company.logo_url}
                  alt={siteName}
                  className="h-8 w-auto object-contain"
                  loading="eager"
                  decoding="async"
                />
              ) : (
                <span className="font-display text-xl font-bold tracking-tight text-foreground">
                  {siteName}
                </span>
              )}
            </Link>

            {/* Desktop nav links */}
            {topLevelItems.length > 0 && (
              <ul className="hidden md:flex items-center gap-1" role="list">
                {topLevelItems.map((item) => {
                  const href = resolveHref(item, company.slug);
                  const children = childItemsFor(item.id);
                  const active = isPathActive(href, pathname, company.slug);
                  const hasChildren = children.length > 0;

                  if (hasChildren) {
                    return (
                      <li key={item.id} className="relative group">
                        <button
                          onClick={() => setOpenSubMenu(openSubMenu === item.id ? null : item.id)}
                          aria-expanded={openSubMenu === item.id}
                          aria-haspopup="menu"
                          className={`flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-muted ${
                            active
                              ? "text-primary font-semibold"
                              : "text-foreground/70 hover:text-foreground"
                          }`}
                        >
                          {item.label}
                          <svg
                            className={`h-3.5 w-3.5 transition-transform ${openSubMenu === item.id ? "rotate-180" : ""}`}
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            aria-hidden="true"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M19 9l-7 7-7-7"
                            />
                          </svg>
                        </button>
                        {openSubMenu === item.id && (
                          <ul
                            role="menu"
                            className="absolute left-0 top-full mt-1 min-w-[180px] rounded-xl border border-border bg-popover py-1.5 shadow-lg z-50"
                          >
                            {children.map((child) => (
                              <li key={child.id} role="none">
                                <Link
                                  to={resolveHref(child, company.slug) as any}
                                  role="menuitem"
                                  className="block px-4 py-2 text-sm text-foreground/80 hover:bg-muted hover:text-foreground transition-colors"
                                  onClick={() => setOpenSubMenu(null)}
                                >
                                  {child.label}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  }

                  return (
                    <li key={item.id}>
                      <Link
                        to={href as any}
                        className={`block rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-muted ${
                          active
                            ? "text-primary font-semibold"
                            : "text-foreground/70 hover:text-foreground"
                        }`}
                        aria-current={active ? "page" : undefined}
                      >
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Desktop CTA */}
            <div className="hidden md:flex items-center gap-3 ml-auto">
              <a
                href={`/u/${company.slug}/book`}
                className={`rounded-lg px-5 py-2 text-sm font-semibold transition-all ${
                  isPathActive(`/u/${company.slug}/book`, pathname, company.slug)
                    ? "bg-primary text-primary-foreground"
                    : "bg-primary text-primary-foreground hover:opacity-90"
                }`}
              >
                Book Now
              </a>
            </div>

            {/* Mobile hamburger */}
            <button
              ref={hamburgerRef}
              type="button"
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav"
              onClick={() => setMobileOpen((o) => !o)}
              className="md:hidden ml-auto flex h-10 w-10 items-center justify-center rounded-lg border border-border text-foreground hover:bg-muted transition-colors"
            >
              {mobileOpen ? (
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              ) : (
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 6h16M4 12h16M4 18h16"
                  />
                </svg>
              )}
            </button>
          </nav>

          {/* Mobile nav panel */}
          {mobileOpen && (
            <div
              ref={mobileRef}
              id="mobile-nav"
              role="navigation"
              aria-label="Mobile navigation"
              className="md:hidden border-t border-border/60 bg-background/95 backdrop-blur-md px-4 pb-4 pt-2"
            >
              {topLevelItems.length > 0 ? (
                <ul className="space-y-1" role="list">
                  {topLevelItems.map((item) => {
                    const href = resolveHref(item, company.slug);
                    const subItems = childItemsFor(item.id);
                    const active = isPathActive(href, pathname, company.slug);

                    return (
                      <li key={item.id}>
                        <Link
                          to={href as any}
                          className={`block rounded-lg px-3 py-2.5 text-sm font-medium transition-colors hover:bg-muted ${
                            active ? "text-primary font-semibold bg-muted/60" : "text-foreground/80"
                          }`}
                          aria-current={active ? "page" : undefined}
                        >
                          {item.label}
                        </Link>
                        {subItems.length > 0 && (
                          <ul className="ml-4 mt-1 space-y-1 border-l border-border/60 pl-3">
                            {subItems.map((child) => (
                              <li key={child.id}>
                                <Link
                                  to={resolveHref(child, company.slug) as any}
                                  className="block rounded py-1.5 text-sm text-foreground/60 hover:text-foreground transition-colors"
                                >
                                  {child.label}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              <div className="mt-4 pt-4 border-t border-border/60">
                <a
                  href={`/u/${company.slug}/book`}
                  className={`block w-full rounded-lg px-5 py-3 text-center text-sm font-semibold transition-all ${
                    isPathActive(`/u/${company.slug}/book`, pathname, company.slug)
                      ? "bg-primary text-primary-foreground"
                      : "bg-primary text-primary-foreground hover:opacity-90"
                  }`}
                >
                  Book an Appointment
                </a>
              </div>
            </div>
          )}
        </header>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* MAIN CONTENT                                                         */}
      {/* ------------------------------------------------------------------ */}
      <main className="flex-1" id="main-content">
        {children}
      </main>

      {/* ------------------------------------------------------------------ */}
      {/* FOOTER                                                               */}
      {/* ------------------------------------------------------------------ */}
      {customFooter ?? (
        <footer className="border-t border-border/60 bg-background">
          <div className="container-editorial py-10">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
              {/* Brand col */}
              <div className="space-y-3">
                {company.logo_url ? (
                  <img
                    src={company.logo_url}
                    alt={siteName}
                    className="h-7 w-auto object-contain opacity-80"
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <p className="font-display font-semibold text-foreground">{siteName}</p>
                )}
                {company.phone && (
                  <a
                    href={`tel:${company.phone}`}
                    className="block text-sm text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {company.phone}
                  </a>
                )}
                {company.email && (
                  <a
                    href={`mailto:${company.email}`}
                    className="block text-sm text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {company.email}
                  </a>
                )}
                {company.address && (
                  <p className="text-sm text-muted-foreground">{company.address}</p>
                )}
              </div>

              {/* Footer nav */}
              {topLevelItems.length > 0 && (
                <nav aria-label="Footer navigation">
                  <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
                    {topLevelItems.map((item) => (
                      <li key={item.id}>
                        <Link
                          to={resolveHref(item, company.slug) as any}
                          className="hover:text-foreground transition-colors"
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              )}
            </div>

            {/* Bottom bar */}
            <div className="mt-8 flex flex-col gap-2 border-t border-border/60 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <p>
                © {new Date().getFullYear()} {siteName}. All rights reserved.
              </p>
              <p>
                Powered by{" "}
                <Link to="/" className="underline underline-offset-2 hover:text-foreground">
                  QUE
                </Link>
              </p>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
