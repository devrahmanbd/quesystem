import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState, useRef } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import { QueLogo } from "@/components/que-logo";

type MarketingRoute = "/" | "/why-que" | "/features" | "/pricing" | "/about" | "/blog" | "/docs";
type MarketingNavItem = { label: string; to: MarketingRoute; desc?: string };
type MarketingNavEntry = {
  label: string;
  to?: MarketingRoute;
  isDropdown?: boolean;
  items?: MarketingNavItem[];
};

const NAV_ITEMS: MarketingNavEntry[] = [
  { label: "Home", to: "/" },
  {
    label: "Products",
    isDropdown: true,
    items: [
      { label: "Why QUE", to: "/why-que", desc: "See why teams switch to QUE" },
      { label: "Features", to: "/features", desc: "Explore the full floor toolkit" },
    ],
  },
  { label: "Pricing", to: "/pricing" },
  { label: "About", to: "/about" },
  { label: "Blog", to: "/blog" },
  { label: "Docs", to: "/docs" },
];

export function PublicSiteNav() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setActiveDropdown(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Close menus on Escape
  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActiveDropdown(null);
        setIsMobileMenuOpen(false);
      }
    }
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, []);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    if (isMobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isMobileMenuOpen]);

  const toggleMobileMenu = useCallback(() => {
    setIsMobileMenuOpen((prev) => !prev);
  }, []);

  const closeMobileMenu = useCallback(() => {
    setIsMobileMenuOpen(false);
    setActiveDropdown(null);
  }, []);

  return (
    <header className="mkt-nav" ref={navRef}>
      <nav className="mkt-nav__inner" aria-label="Primary navigation">
        <Link to="/" onClick={closeMobileMenu} className="mkt-nav__brand" aria-label="QUE home">
          <QueLogo contextual />
          <span className="mkt-nav__wordmark">{"QUE"}</span>
        </Link>

        <ul className="mkt-nav__links">
          {NAV_ITEMS.map((item) => {
            if (item.isDropdown) {
              const isOpen = activeDropdown === item.label;
              return (
                <li key={item.label} className="mkt-nav__item">
                  <button
                    type="button"
                    onClick={() => setActiveDropdown(isOpen ? null : item.label)}
                    onMouseEnter={() => setActiveDropdown(item.label)}
                    className="mkt-nav__link"
                    aria-expanded={isOpen}
                    aria-haspopup="true"
                  >
                    {item.label}
                    <ChevronDown
                      aria-hidden="true"
                      size={16}
                      className={
                        isOpen ? "mkt-nav__chevron mkt-nav__chevron--open" : "mkt-nav__chevron"
                      }
                    />
                  </button>

                  {isOpen && (
                    <div className="mkt-nav__dropdown" onMouseLeave={() => setActiveDropdown(null)}>
                      {item.items?.map((subItem) => (
                        <Link
                          key={subItem.to}
                          to={subItem.to}
                          onClick={() => setActiveDropdown(null)}
                        >
                          <span className="mkt-nav__dropdown-label">{subItem.label}</span>
                          <span className="mkt-nav__dropdown-desc">{subItem.desc}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </li>
              );
            }

            return (
              <li key={item.label}>
                <Link to={item.to!} className="mkt-nav__link">
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="mkt-nav__action">
          <Link to="/auth" search={{ mode: "signin" }} className="mkt-nav__link">
            Sign in
          </Link>
          <Link to="/auth" search={{ mode: "signup" }} className="mkt-btn mkt-btn-primary">
            Create your workspace
          </Link>
        </div>

        <button
          type="button"
          onClick={toggleMobileMenu}
          className="mkt-nav__toggle"
          aria-expanded={isMobileMenuOpen}
          aria-label="Toggle mobile menu"
        >
          {isMobileMenuOpen ? (
            <X aria-hidden="true" size={24} />
          ) : (
            <Menu aria-hidden="true" size={24} />
          )}
        </button>
      </nav>

      {isMobileMenuOpen && (
        <div className="mkt-nav__panel">
          {NAV_ITEMS.map((item) => {
            if (item.isDropdown) {
              const isOpen = activeDropdown === item.label;
              return (
                <div key={item.label}>
                  <button
                    type="button"
                    onClick={() => setActiveDropdown(isOpen ? null : item.label)}
                    className="mkt-nav__link mkt-nav__link--spread"
                    aria-expanded={isOpen}
                    aria-haspopup="true"
                  >
                    {item.label}
                    <ChevronDown
                      aria-hidden="true"
                      size={20}
                      className={
                        isOpen ? "mkt-nav__chevron mkt-nav__chevron--open" : "mkt-nav__chevron"
                      }
                    />
                  </button>
                  {isOpen &&
                    item.items?.map((subItem) => (
                      <Link
                        key={subItem.to}
                        to={subItem.to}
                        onClick={closeMobileMenu}
                        className="mkt-nav__link mkt-nav__link--indented"
                      >
                        {subItem.label}
                      </Link>
                    ))}
                </div>
              );
            }

            return (
              <Link
                key={item.label}
                to={item.to!}
                onClick={closeMobileMenu}
                className="mkt-nav__link"
              >
                {item.label}
              </Link>
            );
          })}

          <div className="mkt-nav__panel-cta">
            <Link
              to="/auth"
              search={{ mode: "signin" }}
              onClick={closeMobileMenu}
              className="mkt-nav__link"
            >
              Sign in
            </Link>
            <Link
              to="/auth"
              search={{ mode: "signup" }}
              onClick={closeMobileMenu}
              className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
            >
              Create your workspace
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
