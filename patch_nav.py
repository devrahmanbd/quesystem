with open("src/components/public-site-nav.tsx", "w") as f:
    new_nav_code = """import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState, useRef } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import { QueLogo } from "@/components/que-logo";

const NAV_ITEMS = [
  { label: "Home", to: "/" },
  {
    label: "Products",
    isDropdown: true,
    items: [
      { label: "Why QUE", to: "/why-que", desc: "See why teams switch to QUE" },
      { label: "Features", to: "/features", desc: "Explore the full floor toolkit" }
    ]
  },
  { label: "Pricing", to: "/pricing" },
  { label: "About", to: "/about" },
  { label: "Blog", to: "/blog" },
  { label: "Docs", to: "/docs" }
];

export function PublicSiteNav() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const navRef = useRef<HTMLDivElement>(null);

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
    <header className="fixed top-0 left-0 right-0 z-50 bg-white/80 backdrop-blur-md border-b border-[#E5E7EB]" ref={navRef}>
      <nav className="mx-auto max-w-[1200px] px-6 h-16 flex items-center justify-between" aria-label="Primary navigation">
        {/* Logo */}
        <Link to="/" onClick={closeMobileMenu} className="flex-shrink-0 flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2] rounded-md" aria-label="QUE home">
          <QueLogo />
        </Link>

        {/* Desktop Navigation */}
        <div className="hidden lg:flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            if (item.isDropdown) {
              const isOpen = activeDropdown === item.label;
              return (
                <div key={item.label} className="relative">
                  <button
                    onClick={() => setActiveDropdown(isOpen ? null : item.label)}
                    onMouseEnter={() => setActiveDropdown(item.label)}
                    className="flex items-center gap-1 px-4 py-2 rounded-md text-[15px] font-bold text-[#374151] hover:text-[#0A0A0A] hover:bg-[#F9FAFB] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2]"
                    aria-expanded={isOpen}
                    aria-haspopup="true"
                  >
                    {item.label}
                    <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {/* Dropdown Menu */}
                  {isOpen && (
                    <div
                      className="absolute top-full left-1/2 -translate-x-1/2 mt-1 w-64 bg-white rounded-[12px] border border-[#E5E7EB] shadow-lg p-2 animate-in fade-in slide-in-from-top-2 duration-200"
                      onMouseLeave={() => setActiveDropdown(null)}
                    >
                      {item.items?.map((subItem) => (
                        <Link
                          key={subItem.to}
                          to={subItem.to as any}
                          onClick={() => setActiveDropdown(null)}
                          className="block p-3 rounded-md hover:bg-[#F9FAFB] transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2]"
                        >
                          <div className="font-bold text-[#0A0A0A] group-hover:text-[#1877F2] transition-colors">{subItem.label}</div>
                          <div className="text-sm text-[#6B7280]">{subItem.desc}</div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <Link
                key={item.label}
                to={item.to as any}
                className="px-4 py-2 rounded-md text-[15px] font-bold text-[#374151] hover:text-[#0A0A0A] hover:bg-[#F9FAFB] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2]"
              >
                {item.label}
              </Link>
            );
          })}
        </div>

        {/* CTA (Desktop) */}
        <div className="hidden lg:flex items-center gap-4">
          <Link to="/auth" search={{ mode: "signup" }} className="btn-primary h-10 px-5 text-sm">
            Start Free Trial
          </Link>
        </div>

        {/* Mobile Menu Toggle */}
        <button
          onClick={toggleMobileMenu}
          className="lg:hidden p-2 text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2] rounded-md"
          aria-expanded={isMobileMenuOpen}
          aria-label="Toggle mobile menu"
        >
          {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </nav>

      {/* Mobile Menu Overlay */}
      {isMobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 top-16 bg-white z-40 overflow-y-auto animate-in slide-in-from-bottom-full duration-300">
          <div className="flex flex-col p-6 space-y-2">
            {NAV_ITEMS.map((item) => {
              if (item.isDropdown) {
                const isOpen = activeDropdown === item.label;
                return (
                  <div key={item.label} className="border-b border-[#E5E7EB] pb-2">
                    <button
                      onClick={() => setActiveDropdown(isOpen ? null : item.label)}
                      className="flex items-center justify-between w-full py-3 text-[18px] font-bold text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2] rounded-md"
                    >
                      {item.label}
                      <ChevronDown className={`w-5 h-5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {isOpen && (
                      <div className="pl-4 pb-2 space-y-2 animate-in fade-in duration-200">
                        {item.items?.map((subItem) => (
                          <Link
                            key={subItem.to}
                            to={subItem.to as any}
                            onClick={closeMobileMenu}
                            className="block py-2 text-[16px] font-bold text-[#374151] hover:text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2] rounded-md"
                          >
                            {subItem.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div key={item.label} className="border-b border-[#E5E7EB] pb-2">
                  <Link
                    to={item.to as any}
                    onClick={closeMobileMenu}
                    className="block py-3 text-[18px] font-bold text-[#0A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2] rounded-md"
                  >
                    {item.label}
                  </Link>
                </div>
              );
            })}

            <div className="pt-6">
              <Link to="/auth" search={{ mode: "signup" }} onClick={closeMobileMenu} className="btn-primary w-full h-12 text-lg">
                Start Free Trial
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
"""
    f.write(new_nav_code)

print("public-site-nav.tsx recreated with 7-item nav.")
