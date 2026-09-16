/**
 * QueSiteFooter — the canonical QUE public-site footer.
 *
 * Expanded sitemap: all old nav routes are discoverable here.
 * Nav has 7 items; footer covers the full product surface.
 */

import { Link } from "@tanstack/react-router";
import { QueLogo } from "@/components/que-logo";

export type QueFooterColumn = {
  heading: string;
  links: { label: string; to: string }[];
};

export const QUE_FOOTER_COLUMNS: QueFooterColumn[] = [
  {
    heading: "Product",
    links: [
      { label: "Features", to: "/features" },
      { label: "Why QUE", to: "/why-que" },
      { label: "Pricing", to: "/pricing" },
      { label: "About", to: "/about" },
    ],
  },
  {
    heading: "Solutions",
    links: [
      { label: "Clinics & Medspas", to: "/solutions/clinics-medspas" },
      { label: "Studios & Salons", to: "/solutions/studios-salons" },
      { label: "Multi-location Teams", to: "/solutions/multi-location-teams" },
    ],
  },
  {
    heading: "Compare",
    links: [
      { label: "QUE vs Calendly", to: "/compare/calendly" },
      { label: "QUE vs Cal.com", to: "/compare/cal-com" },
      { label: "QUE vs Acuity", to: "/compare/acuity" },
    ],
  },
  {
    heading: "Resources",
    links: [
      { label: "Documentation", to: "/docs" },
      { label: "Resources", to: "/resources" },
      { label: "Blog", to: "/blog" },
      { label: "Developers", to: "/developers" },
    ],
  },
  {
    heading: "Company",
    links: [
      { label: "Contact", to: "/contact" },
      { label: "Security", to: "/security" },
      { label: "Status", to: "/status" },
      { label: "Support", to: "/support" },
    ],
  },
  {
    heading: "Legal",
    links: [
      { label: "Privacy", to: "/legal/privacy" },
      { label: "Terms", to: "/legal/terms" },
      { label: "Refund Policy", to: "/refund-policy" },
    ],
  },
];

export function QueSiteFooter() {
  return (
    <footer className="que-site-footer" aria-label="Site footer">
      <div className="que-site-footer__container">
        <div className="que-site-footer__brand-col">
          <Link to="/" className="que-site-footer__brand" aria-label="QUE home" title="QUE home">
            <QueLogo contextual className="h-7 w-7" />
          </Link>
          <p className="que-site-footer__statement">
            The operating system for booking-led teams. One record for the day: availability,
            commitment, and the next decision.
          </p>
        </div>
        <nav className="que-site-footer__nav" aria-label="Footer navigation">
          {QUE_FOOTER_COLUMNS.map((column) => (
            <div key={column.heading} className="que-site-footer__column">
              <h2 className="que-site-footer__heading">{column.heading}</h2>
              <ul>
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link to={link.to as never}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="que-site-footer__bottom">
        <span className="que-site-footer__rail">QUE / OPERATING SYSTEM FOR TIME-BASED TEAMS</span>
        <span>© {new Date().getFullYear()} QUE. All rights reserved.</span>
      </div>
    </footer>
  );
}
