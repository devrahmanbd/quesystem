import { Link } from "@tanstack/react-router";
import { QueLogo } from "@/components/que-logo";

export function QueSiteFooter() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="mkt-footer" aria-labelledby="footer-heading">
      <h2 id="footer-heading" className="sr-only">
        Footer Navigation
      </h2>
      <div className="mkt-container">
        <div className="mkt-footer__head">
          <Link to="/" aria-label="QUE home" className="mkt-footer__brand">
            <QueLogo contextual className="h-8" />
            <span className="mkt-footer__wordmark">{"QUE"}</span>
          </Link>
          <p className="mkt-footer__statement">
            Appointment booking and management software for salons, studios and clinics. A product
            of Qubickle.
          </p>
        </div>

        <div className="mkt-footer__cols">
          <div className="mkt-footer__col">
            <h3>Product</h3>
            <ul>
              <li>
                <Link to="/features">Features</Link>
              </li>
              <li>
                <Link to="/pricing">Pricing</Link>
              </li>
              <li>
                <Link to="/why-que">Why QUE</Link>
              </li>
            </ul>
          </div>

          <div className="mkt-footer__col">
            <h3>Resources</h3>
            <ul>
              <li>
                <Link to="/blog">Blog</Link>
              </li>
              <li>
                <Link to="/docs">Documentation</Link>
              </li>
              <li>
                <Link to="/contact">Contact Support</Link>
              </li>
            </ul>
          </div>

          <div className="mkt-footer__col">
            <h3>Company</h3>
            <ul>
              <li>
                <Link to="/about">About</Link>
              </li>
              <li>
                <Link to="/contact">Contact</Link>
              </li>
              <li>
                <a href="https://qbx.qubickle.com/" target="_blank" rel="noreferrer">
                  QBX · Business telephony
                </a>
              </li>
              <li>
                <Link to="/legal/privacy">Privacy Policy</Link>
              </li>
              <li>
                <Link to="/legal/terms">Terms of Service</Link>
              </li>
            </ul>
          </div>
        </div>

        <p className="mkt-footer__name" aria-hidden="true">
          QUE
        </p>

        <div className="mkt-footer__bar">
          <p>&copy; {currentYear} Qubickle, Inc. All rights reserved.</p>
          <p>QUE is in beta.</p>
        </div>
      </div>
    </footer>
  );
}
