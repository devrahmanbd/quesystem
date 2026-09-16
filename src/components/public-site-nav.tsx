import { Link } from "@tanstack/react-router";
/**
 * QUE public navigation — 7 items: Home, Products, Pricing, About, Blog, Docs, CTA.
 * Products is a simple dropdown (Why QUE + Features).
 * All other routes are flat top-level links.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, ExternalLink as ArrowUpRight, Menu, X } from "@/components/icons";
import { QueLogo } from "@/components/que-logo";
import { track } from "@/lib/analytics";

type PublicRoute =
  | "/"
  | "/features"
  | "/why-que"
  | "/pricing"
  | "/about"
  | "/blog"
  | "/docs"
  | "/auth";

type NavItem = {
  label: string;
  to: PublicRoute;
  description?: string;
  params?: { slug: string };
};

const NAV_ITEMS: NavItem[] = [
  { label: "Home", to: "/" },
];

const PRODUCT_DROPDOWN: NavItem[] = [
  {
    label: "Why QUE",
    to: "/why-que",
    description: "Why teams switch to QUE over other booking tools.",
  },
  {
    label: "Features",
    to: "/features",
    description: "Everything your appointment floor needs.",
  },
];

const FLAT_LINKS: NavItem[] = [
  { label: "Pricing", to: "/pricing" },
  { label: "About", to: "/about" },
  { label: "Blog", to: "/blog" },
  { label: "Docs", to: "/docs" },
];

export function PublicSiteNav({ className = "" }: { className?: string }) {
  const [productOpen, setProductOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navigationReady, setNavigationReady] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const productTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const mobilePanelRef = useRef<HTMLDivElement>(null);

  const returnFocus = useCallback((element: HTMLElement | null) => {
    window.requestAnimationFrame(() => element?.focus());
  }, []);

  const closeDesktop = useCallback(
    (returnToTrigger = false) => {
      setProductOpen(false);
      if (returnToTrigger) returnFocus(productTriggerRef.current);
    },
    [returnFocus],
  );

  const closeMobile = useCallback(
    (returnToTrigger = false) => {
      setMobileOpen(false);
      if (returnToTrigger) returnFocus(mobileTriggerRef.current);
    },
    [returnFocus],
  );

  const close = useCallback(() => {
    setProductOpen(false);
    setMobileOpen(false);
  }, []);

  useLayoutEffect(() => {
    setNavigationReady(true);
  }, []);

  useEffect(() => {
    if (!productOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDesktop(true);
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!navRef.current?.contains(event.target as Node)) closeDesktop();
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [productOpen, closeDesktop]);

  useEffect(() => {
    if (!mobileOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusInitialControl = window.requestAnimationFrame(() => mobileCloseRef.current?.focus());

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMobile(true);
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = Array.from(
        mobilePanelRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((element) => !element.hasAttribute("disabled"));
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusInitialControl);
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [closeMobile, mobileOpen]);

  useEffect(() => {
    const breakpoint = window.matchMedia("(max-width: 900px)");
    const closeIncompatibleDisclosure = () => close();
    breakpoint.addEventListener("change", closeIncompatibleDisclosure);
    return () => breakpoint.removeEventListener("change", closeIncompatibleDisclosure);
  }, [close]);

  return (
    <header
      ref={navRef}
      className={`que-site-nav ${className}`}
      data-navigation-ready={navigationReady ? "true" : "false"}
    >
      <nav className="que-site-nav__inner" aria-label="Primary navigation">
        <Link to="/" className="que-site-nav__brand" aria-label="QUE home" onClick={close}>
          <QueLogo contextual className="h-8 w-8" />
        </Link>

        {/* Desktop flat links */}
        <div className="que-site-nav__desktop-links">
          <Link to="/" className="que-site-nav__top-link" onClick={close}>
            Home
          </Link>

          {/* Products dropdown */}
          <div className="que-site-nav__group">
            <button
              ref={productTriggerRef}
              className="que-site-nav__trigger"
              type="button"
              aria-expanded={productOpen}
              aria-controls="que-mega-product"
              onClick={() => setProductOpen(!productOpen)}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setProductOpen(true);
                  window.requestAnimationFrame(() => {
                    document
                      .getElementById("que-mega-product")
                      ?.querySelector<HTMLElement>("a[href]")
                      ?.focus();
                  });
                }
              }}
            >
              Products <ChevronDown aria-hidden="true" data-open={productOpen} />
            </button>
            <div
              id="que-mega-product"
              className="que-site-nav__mega que-site-nav__mega--compact"
              role="region"
              aria-label="Products menu"
              hidden={!productOpen}
            >
              {PRODUCT_DROPDOWN.map((item) => (
                <Link
                  key={item.label}
                  to={item.to}
                  className="que-site-nav__mega-item"
                  onClick={close}
                >
                  <span>
                    <strong>{item.label}</strong>
                  </span>
                  {item.description && <small>{item.description}</small>}
                  <ArrowUpRight aria-hidden="true" />
                </Link>
              ))}
            </div>
          </div>

          {FLAT_LINKS.map((item) => (
            <Link
              key={item.label}
              to={item.to}
              className="que-site-nav__top-link"
              onClick={close}
            >
              {item.label}
            </Link>
          ))}
        </div>

        <div className="que-site-nav__actions">
          <Link to="/auth" className="que-site-nav__signin" onClick={close}>
            Sign in
          </Link>
          <Link
            to="/auth"
            search={{ mode: "signup" }}
            className="que-site-nav__cta"
            onClick={() => {
              track("public_cta_clicked", { location: "global_nav", action: "start" });
              close();
            }}
          >
            Start Free Trial <ArrowUpRight aria-hidden="true" />
          </Link>
          <button
            ref={mobileTriggerRef}
            type="button"
            className="que-site-nav__mobile-trigger"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            aria-controls="que-site-nav-mobile"
            aria-haspopup="dialog"
            onClick={() => (mobileOpen ? closeMobile(true) : setMobileOpen(true))}
          >
            {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
      </nav>

      <button
        type="button"
        className="que-site-nav__mobile-backdrop"
        aria-label="Close navigation menu"
        tabIndex={-1}
        hidden={!mobileOpen}
        onClick={() => closeMobile(true)}
      />

      <div
        ref={mobilePanelRef}
        id="que-site-nav-mobile"
        className="que-site-nav__mobile"
        role="dialog"
        aria-modal="true"
        aria-label="Site navigation"
        hidden={!mobileOpen}
      >
        <div className="que-site-nav__mobile-head">
          <h2 className="que-site-nav__eyebrow">EXPLORE QUE</h2>
          <button
            ref={mobileCloseRef}
            type="button"
            className="que-site-nav__mobile-close"
            onClick={() => closeMobile(true)}
            aria-label="Close navigation menu"
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <Link to="/" className="que-site-nav__mobile-top-link" onClick={close}>
          Home
        </Link>

        {/* Products — accordion on mobile */}
        <section className="que-site-nav__mobile-group">
          <button
            type="button"
            className="que-site-nav__mobile-group-header"
            onClick={() => setProductOpen(!productOpen)}
            aria-expanded={productOpen}
          >
            <h2>Products</h2>
            <ChevronDown aria-hidden="true" data-open={productOpen} />
          </button>
          {productOpen && (
            <div className="que-site-nav__mobile-group-items">
              {PRODUCT_DROPDOWN.map((item) => (
                <Link key={item.label} to={item.to} params={item.params} onClick={close}>
                  <span>
                    <strong>{item.label}</strong>
                    {item.description && <small>{item.description}</small>}
                  </span>
                  <ArrowUpRight aria-hidden="true" />
                </Link>
              ))}
            </div>
          )}
        </section>

        {FLAT_LINKS.map((item) => (
          <Link
            key={item.label}
            to={item.to}
            className="que-site-nav__mobile-top-link"
            onClick={close}
          >
            {item.label}
          </Link>
        ))}

        <Link
          to="/auth"
          search={{ mode: "signup" }}
          className="que-site-nav__mobile-cta"
          onClick={close}
        >
          Start Free Trial <ArrowUpRight aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}
