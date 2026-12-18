import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState, useRef } from "react";
import { Menu, X } from "lucide-react";
import { QueLogo } from "@/components/que-logo";

type MarketingRoute = "/features" | "/pricing" | "/about" | "/contact";
const NAV_ITEMS: Array<{ label: string; to: MarketingRoute }> = [
  { label: "Features", to: "/features" },
  { label: "Pricing", to: "/pricing" },
  { label: "About", to: "/about" },
  { label: "Contact", to: "/contact" },
];

export function PublicSiteNav({ className }: { className?: string } = {}) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  // Close menus on Escape
  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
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
  }, []);

  return (
    <header className={className ? `mkt-nav ${className}` : "mkt-nav"} ref={navRef}>
      <nav className="mkt-nav__inner" aria-label="Primary navigation">
        <Link to="/" onClick={closeMobileMenu} className="mkt-nav__brand" aria-label="QUE home">
          <QueLogo contextual />
          <span className="mkt-nav__wordmark">{"QUE"}</span>
        </Link>

        <ul className="mkt-nav__links">
          {NAV_ITEMS.map((item) => (
            <li key={item.label}>
              <Link to={item.to} className="mkt-nav__link">
                {item.label}
              </Link>
            </li>
          ))}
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
          {NAV_ITEMS.map((item) => (
            <Link key={item.label} to={item.to} onClick={closeMobileMenu} className="mkt-nav__link">
              {item.label}
            </Link>
          ))}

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
