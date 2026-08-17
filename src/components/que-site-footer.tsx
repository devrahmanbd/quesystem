/**
 * QueSiteFooter — the canonical QUE public-site footer.
 *
 * This footer appears on every public page inside GlobalSiteShell and on
 * pages that manage their own shell (docs, marketing long-form). No public
 * page may ship a different footer unless there is an explicitly justified
 * product context such as an authenticated dashboard.
 *
 * Hierarchy (per the website-system brief):
 *   Product   → Features · Why QUE · Pricing
 *   Solutions → Clinics & Medspas · Studios & Salons · Multi-location Teams
 *   Resources → Documentation · Resources · Blog
 *   Company   → Contact · Security
 *   Legal     → Privacy · Terms · Refund Policy
 *   Copyright line with the operating-system brand statement.
 *
 * Visual language follows the flagship system: mineral night surface,
 * paper-toned links, signal accent used only for the brand rail.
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
    heading: "Resources",
    links: [
      { label: "Documentation", to: "/docs" },
      { label: "Resources", to: "/resources" },
      { label: "Blog", to: "/blog" },
    ],
  },
  {
    heading: "Company",
    links: [
      { label: "Contact", to: "/contact" },
      { label: "Security", to: "/security" },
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
          <Link to="/" className="que-site-footer__brand" title="QUE home">
            <QueLogo contextual className="h-7 w-7" />
            <span>QUE</span>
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
