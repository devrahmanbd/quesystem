import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, Menu, X } from "lucide-react";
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
  const navRef = useRef<HTMLElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (!activeGroup && !mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveGroup(null);
        setMobileOpen(false);
        const trigger = activeGroup ? triggerRefs.current[activeGroup] : null;
        trigger?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!navRef.current?.contains(event.target as Node)) setActiveGroup(null);
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [activeGroup, mobileOpen]);

  const close = () => {
    setActiveGroup(null);
    setMobileOpen(false);
  };

  return (
    <header ref={navRef} className={`que-site-nav ${className}`}>
      <nav className="que-site-nav__inner" aria-label="Primary navigation">
        <Link to="/" className="que-site-nav__brand" aria-label="QUE home" onClick={close}>
          <QueLogo contextual className="h-8 w-8" />
        </Link>
        <div className="que-site-nav__desktop-links">
          {MENU_GROUPS.filter((group) => group.label === "Pricing").map((group) => (
            <Link key={group.label} to="/pricing" className="que-site-nav__top-link" onClick={close}>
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
                  aria-controls={expanded ? `que-mega-${group.label.toLowerCase()}` : undefined}
                  onClick={() => setActiveGroup(expanded ? null : group.label)}
                >
                  {group.label} <ChevronDown aria-hidden="true" data-open={expanded} />
                </button>
                {expanded && (
                  <div
                    id={`que-mega-${group.label.toLowerCase()}`}
                    className="que-site-nav__mega"
                    role="region"
                    aria-label={`${group.label} menu`}
                  >
                    <div className="que-site-nav__mega-intro">
                      <span className="que-site-nav__eyebrow">
                        QUE / {group.label.toUpperCase()}
                      </span>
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
                )}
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
            type="button"
            className="que-site-nav__mobile-trigger"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            aria-controls={mobileOpen ? "que-site-nav-mobile" : undefined}
            onClick={() => setMobileOpen((value) => !value)}
          >
            {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
      </nav>
      {mobileOpen && (
        <div
          id="que-site-nav-mobile"
          className="que-site-nav__mobile"
          role="dialog"
          aria-modal="true"
          aria-label="Site navigation"
        >
          <div className="que-site-nav__mobile-head">
            <span className="que-site-nav__eyebrow">EXPLORE QUE</span>
            <button
              type="button"
              className="que-site-nav__mobile-close"
              onClick={close}
              aria-label="Close navigation menu"
            >
              <X aria-hidden="true" />
            </button>
          </div>
          <Link
            to="/pricing"
            className="que-site-nav__mobile-pricing"
            onClick={close}
          >
            <span>
              <strong>Pricing</strong>
              <small>Operating shapes and the commercial path.</small>
            </span>
            <ArrowUpRight aria-hidden="true" />
          </Link>
          {MENU_GROUPS.filter((group) => group.label !== "Pricing").map((group) => (
            <section
              key={group.label}
              className="que-site-nav__mobile-group"
              aria-labelledby={`mobile-${group.label}`}
            >
              <h2 id={`mobile-${group.label}`}>{group.label}</h2>
              {group.items.map((item) => (
                <Link key={item.label} to={item.to} params={item.params} onClick={close}>
                  <span>
                    <strong>{item.label}</strong>
                    <small>{item.description}</small>
                  </span>
                  <ArrowUpRight aria-hidden="true" />
                </Link>
              ))}
            </section>
          ))}
          <Link to="/auth" search={{ mode: "signup" }} className="que-site-nav__mobile-cta" onClick={close}>
            Start with QUE <ArrowUpRight aria-hidden="true" />
          </Link>
        </div>
      )}
    </header>
  );
}

export { MENU_GROUPS };
