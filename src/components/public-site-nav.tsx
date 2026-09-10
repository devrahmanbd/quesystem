import { Link } from "@tanstack/react-router";
/**
 * Signal Atlas public navigation: a mineral-night command bar with restrained
 * lime/aqua orientation cues. Disclosures must feel immediate, deliberate, and
 * accessible at every breakpoint without turning marketing navigation into a
 * generic app shell.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, ExternalLink as ArrowUpRight, Menu, X } from "@/components/icons";
import { QueLogo } from "@/components/que-logo";
import { track } from "@/lib/analytics";

type PublicRoute =
  | "/"
  | "/features"
  | "/why-que"
  | "/platform/$slug"
  | "/documentation"
  | "/pricing"
  | "/solutions"
  | "/solutions/$slug"
  | "/resources"
  | "/blog"
  | "/docs"
  | "/contact"
  | "/security"
  | "/legal/privacy"
  | "/auth";

type MenuItem = {
  label: string;
  to: PublicRoute;
  description: string;
  badge?: string;
  params?: { slug: string };
};

type MenuGroup = {
  label: string;
  description: string;
  items: MenuItem[];
};

const MENU_GROUPS: MenuGroup[] = [
  {
    label: "Product",
    description: "The operating layer for booking-led work.",
    items: [
      {
        label: "Features",
        to: "/features",
        description: "Explore the surfaces that keep the day legible.",
      },
      {
        label: "Why QUE",
        to: "/why-que",
        description: "Understand the operating model behind the product.",
      },
      {
        label: "Booking engine",
        to: "/platform/$slug",
        params: { slug: "booking-engine" },
        description: "Model availability, capacity, routing, and booking rules.",
      },
      {
        label: "Documentation",
        to: "/documentation",
        description: "Read the implementation and adoption guide.",
        badge: "Guide",
      },
    ],
  },
  {
    label: "Pricing",
    description: "The commercial path: operating shapes, scope, and terms.",
    items: [
      {
        label: "Pricing",
        to: "/pricing",
        description: "The three operating shapes and how the commercial model works.",
      },
    ],
  },
  {
    label: "Solutions",
    description: "Start from the work your team actually runs.",
    items: [
      {
        label: "Solutions overview",
        to: "/solutions",
        description: "Map QUE to a booking-led operating model.",
      },
      {
        label: "Clinics & medspas",
        to: "/solutions/$slug",
        params: { slug: "clinics-medspas" },
        description: "Coordinate practitioners, rooms, services, and follow-up.",
      },
      {
        label: "Studios & salons",
        to: "/solutions/$slug",
        params: { slug: "studios-salons" },
        description: "Turn recurring demand into a calmer operating day.",
      },
      {
        label: "Multi-location teams",
        to: "/solutions/$slug",
        params: { slug: "multi-location-teams" },
        description: "Keep locations, staff, and ownership in one system.",
      },
    ],
  },
  {
    label: "Resources",
    description: "Useful material for evaluation, rollout, and operations.",
    items: [
      {
        label: "Resources library",
        to: "/resources",
        description: "Use the implementation worksheets and operating guides.",
      },
      {
        label: "Blog",
        to: "/blog",
        description: "Read the editorial perspective on booking-led operations.",
      },
      { label: "Docs", to: "/docs", description: "Open the technical documentation surface." },
    ],
  },
  {
    label: "Company",
    description: "Talk to the people accountable for the next step.",
    items: [
      {
        label: "Contact",
        to: "/contact",
        description: "Route a qualified question to the right team.",
      },
      {
        label: "Security",
        to: "/security",
        description: "Review boundaries, disclosure, and operational controls.",
      },
      {
        label: "Trust & policies",
        to: "/legal/privacy",
        description: "Read privacy, terms, and refund policy coverage.",
      },
    ],
  },
];

export function PublicSiteNav({ className = "" }: { className?: string }) {
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileAccordion, setMobileAccordion] = useState<string | null>("Product");
  const [navigationReady, setNavigationReady] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const mobilePanelRef = useRef<HTMLDivElement>(null);

  const returnFocus = useCallback((element: HTMLElement | null) => {
    window.requestAnimationFrame(() => element?.focus());
  }, []);

  const closeDesktop = useCallback(
    (returnToTrigger = false) => {
      const trigger = activeGroup ? triggerRefs.current[activeGroup] : null;
      setActiveGroup(null);
      if (returnToTrigger) returnFocus(trigger);
    },
    [activeGroup, returnFocus],
  );

  const closeMobile = useCallback(
    (returnToTrigger = false) => {
      setMobileOpen(false);
      if (returnToTrigger) returnFocus(mobileTriggerRef.current);
    },
    [returnFocus],
  );

  const close = useCallback(() => {
    setActiveGroup(null);
    setMobileOpen(false);
  }, []);

  const openDesktop = useCallback((groupLabel: string, moveFocusToPanel = false) => {
    setMobileOpen(false);
    setActiveGroup(groupLabel);
    if (moveFocusToPanel) {
      window.requestAnimationFrame(() => {
        const panel = document.getElementById(`que-mega-${groupLabel.toLowerCase()}`);
        panel?.querySelector<HTMLElement>("a[href]")?.focus();
      });
    }
  }, []);

  const toggleDesktop = useCallback(
    (groupLabel: string) => {
      if (activeGroup === groupLabel) {
        closeDesktop();
        return;
      }
      openDesktop(groupLabel);
    },
    [activeGroup, closeDesktop, openDesktop],
  );

  const openMobile = useCallback(() => {
    setActiveGroup(null);
    setMobileOpen(true);
  }, []);

  // This marker is consumed by the browser release gate before it presses any
  // disclosure control. Layout effect makes the marker truthful at the end of
  // hydration instead of leaving an already-interactive nav labelled false
  // until deferred passive effects run after a long serial browser sweep.
  useLayoutEffect(() => {
    setNavigationReady(true);
  }, []);

  useEffect(() => {
    if (!activeGroup) return;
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
  }, [activeGroup, closeDesktop]);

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
        <div className="que-site-nav__desktop-links">
          {MENU_GROUPS.filter((group) => group.label === "Pricing").map((group) => (
            <Link
              key={group.label}
              to="/pricing"
              className="que-site-nav__top-link"
              onClick={close}
            >
              Pricing
            </Link>
          ))}
        </div>
        <div className="que-site-nav__desktop-groups">
          {MENU_GROUPS.filter((group) => group.label !== "Pricing").map((group) => {
            const expanded = activeGroup === group.label;
            return (
              <div className="que-site-nav__group" key={group.label}>
                <button
                  ref={(element) => {
                    triggerRefs.current[group.label] = element;
                  }}
                  className="que-site-nav__trigger"
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={`que-mega-${group.label.toLowerCase()}`}
                  onClick={() => toggleDesktop(group.label)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowDown") {
                      event.preventDefault();
                      openDesktop(group.label, true);
                    }
                  }}
                >
                  {group.label} <ChevronDown aria-hidden="true" data-open={expanded} />
                </button>
                <div
                  id={`que-mega-${group.label.toLowerCase()}`}
                  className="que-site-nav__mega"
                  role="region"
                  aria-label={`${group.label} menu`}
                  hidden={!expanded}
                >
                  <div className="que-site-nav__mega-intro">
                    <span className="que-site-nav__eyebrow">QUE / {group.label.toUpperCase()}</span>
                    <strong>{group.description}</strong>
                  </div>
                  <div className="que-site-nav__mega-grid">
                    {group.items.map((item) => (
                      <Link
                        key={item.label}
                        to={item.to}
                        params={item.params}
                        className="que-site-nav__mega-item"
                        onClick={close}
                      >
                        <span>
                          <strong>{item.label}</strong>
                          {item.badge && <em>{item.badge}</em>}
                        </span>
                        <small>{item.description}</small>
                        <ArrowUpRight aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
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
            Start with QUE <ArrowUpRight aria-hidden="true" />
          </Link>
          <button
            ref={mobileTriggerRef}
            type="button"
            className="que-site-nav__mobile-trigger"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            aria-controls="que-site-nav-mobile"
            aria-haspopup="dialog"
            onClick={() => (mobileOpen ? closeMobile(true) : openMobile())}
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
        <Link to="/pricing" className="que-site-nav__mobile-pricing" onClick={close}>
          <span>
            <strong>Pricing</strong>
            <small>Operating shapes and the commercial path.</small>
          </span>
          <ArrowUpRight aria-hidden="true" />
        </Link>
        {MENU_GROUPS.filter((group) => group.label !== "Pricing").map((group) => {
          const isOpen = mobileAccordion === group.label;
          return (
            <section
              key={group.label}
              className="que-site-nav__mobile-group"
              aria-labelledby={`mobile-${group.label}`}
            >
              <button
                type="button"
                className="que-site-nav__mobile-group-header"
                onClick={() => setMobileAccordion(isOpen ? null : group.label)}
                aria-expanded={isOpen}
              >
                <h2 id={`mobile-${group.label}`}>{group.label}</h2>
                <ChevronDown aria-hidden="true" data-open={isOpen} />
              </button>
              {isOpen && (
                <div className="que-site-nav__mobile-group-items">
                  {group.items.map((item) => (
                    <Link key={item.label} to={item.to} params={item.params} onClick={close}>
                      <span>
                        <strong>{item.label}</strong>
                        <small>{item.description}</small>
                      </span>
                      <ArrowUpRight aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              )}
            </section>
          );
        })}
        <Link
          to="/auth"
          search={{ mode: "signup" }}
          className="que-site-nav__mobile-cta"
          onClick={close}
        >
          Start with QUE <ArrowUpRight aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}

export { MENU_GROUPS };
