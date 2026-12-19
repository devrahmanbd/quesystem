import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { breadcrumbScripts, jsonLdScripts, publicMetaFor, canonicalLink } from "@/lib/public-meta";
import { BRAND_DESCRIPTION, buildAboutPageJsonLd } from "@/lib/public-seo";
import { keywordsFor } from "@/lib/seo-keywords";
import marketingCss from "../styles/marketing-v3.css?url";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: publicMetaFor("/about", {
      keywords: keywordsFor("/about"),
      title: "About QUE — appointment booking software by Qubickle",
      description:
        "QUE is appointment booking and management software for salons, studios and clinics. It is a product of Qubickle, alongside QBX business telephony.",
    }),
    links: [canonicalLink("/about"), { rel: "stylesheet", href: marketingCss }],
    scripts: [
      ...jsonLdScripts([
        buildAboutPageJsonLd(
          { baseUrl: "https://que.qubickle.com", tagline: BRAND_DESCRIPTION },
          "https://que.qubickle.com/about",
        ),
      ]),
      ...breadcrumbScripts([
        ["Home", "/"],
        ["About", "/about"],
      ]),
    ],
  }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content">
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container">
            <div className="mkt-audience">
              <div>
                <h1 className="mkt-display">About QUE</h1>
                <p className="mkt-lede mt-6">
                  QUE is appointment booking and management software for salons, studios, clinics
                  and other businesses that sell time. Customers book online, and the business
                  manages services, staff availability and bookings in one workspace.
                </p>
                <p className="mkt-body mt-6">
                  QUE is a product of Qubickle. It is currently in beta, with the core booking
                  workflow live and further capabilities being added in stages.
                </p>
              </div>
              <figure className="mkt-photo">
                <img
                  src="/marketing/photo-team-consultation.webp"
                  alt="Three colleagues discussing work around a table with notes and a laptop."
                  width={604}
                  height={442}
                  loading="eager"
                />
              </figure>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <h2 className="mkt-section-head">The problem QUE addresses</h2>
            <div className="mkt-prose mt-6">
              <p className="mkt-body">
                Appointment businesses often run their diary across several places at once. Some
                bookings arrive by phone, some by message, and each staff member keeps a calendar of
                their own. The result is familiar to anyone who has worked a front desk: double
                bookings, gaps nobody noticed, and customers waiting for an answer about a time that
                was free all along.
              </p>
              <p className="mkt-body">
                QUE brings that work into one place. The business defines its services, durations,
                prices and staff schedules once. Customers then book against real availability, and
                the team confirms, changes and cancels appointments in the same diary the customer
                booked from. That is the whole idea, and it is the standard we judge new features
                against.
              </p>
              <p className="mkt-body">
                We also try to be straightforward about what the product cannot do yet. Payments,
                deposits and text messaging are not part of the current release, and our marketing
                pages say so rather than implying otherwise.
              </p>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <h2 className="mkt-section-head">QUE and Qubickle</h2>
            <p className="mkt-lede mt-6">
              Qubickle builds focused software products for practical business operations. QUE and
              QBX are separate products, bought and billed separately, each built around a different
              job.
            </p>
            <div className="mkt-two-products mt-10">
              <article className="mkt-product-panel mkt-product-panel--que">
                <h3 className="mkt-panel__title">QUE, for appointments</h3>
                <p className="mkt-body">
                  Online appointment booking for service businesses that need customers to choose a
                  service, find an available time and book, with a shared diary the team can run the
                  day from.
                </p>
                <p className="mt-6">
                  <Link to="/features" className="mkt-link">
                    See how QUE works
                  </Link>
                </p>
              </article>
              <article className="mkt-product-panel mkt-product-panel--qbx">
                <h3 className="mkt-panel__title">QBX, for business calls</h3>
                <p className="mkt-body">
                  QBX is Qubickle&rsquo;s business telephony product, for businesses that need to
                  connect numbers, direct calls and organise the teams that handle them. It is a
                  separate product from QUE.
                </p>
                <p className="mt-6">
                  <a
                    href="https://qbx.qubickle.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="mkt-link"
                  >
                    Visit QBX
                  </a>
                </p>
              </article>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <h2 className="mkt-section-head">Contact and legal</h2>
            <div className="mkt-ruled">
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Talk to us</h3>
                <p className="mkt-ruled__body">
                  Use the{" "}
                  <Link to="/contact" className="mkt-link">
                    contact page
                  </Link>{" "}
                  for sales questions, product support, security matters and partnership enquiries.
                  Choosing the right category helps your message reach the people who can answer it.
                </p>
              </div>
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Policies</h3>
                <p className="mkt-ruled__body">
                  <Link to="/legal/privacy" className="mkt-link">
                    Privacy policy
                  </Link>
                  {" · "}
                  <Link to="/legal/terms" className="mkt-link">
                    Terms of service
                  </Link>
                  {" · "}
                  <Link to="/refund-policy" className="mkt-link">
                    Refund policy
                  </Link>
                  {" · "}
                  <Link to="/security" className="mkt-link">
                    Security
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-lime-band">
          <div className="mkt-container">
            <h2 className="mkt-section-head">Questions about QUE for your business?</h2>
            <p className="mkt-lede">
              Tell us how your diary works today and we will tell you honestly whether QUE fits.
            </p>
            <div className="mkt-statement__actions">
              <Link to="/contact" className="mkt-btn mkt-btn-primary">
                Contact us
              </Link>
              <Link to="/auth" search={{ mode: "signup" }} className="mkt-btn mkt-btn-secondary">
                Create your workspace
              </Link>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}
