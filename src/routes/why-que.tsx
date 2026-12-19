import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { breadcrumbScripts, publicMetaFor, canonicalLink } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import marketingCss from "../styles/marketing-v3.css?url";

export const Route = createFileRoute("/why-que")({
  head: () => ({
    meta: publicMetaFor("/why-que", {
      keywords: keywordsFor("/why-que"),
      title: "Why QUE — more than a booking link",
      description:
        "A booking link takes a request. QUE also manages services, staff availability, confirmations, cancellations and customer records.",
    }),
    links: [
      canonicalLink("/why-que"),
      {
        rel: "stylesheet",
        href: marketingCss,
        media: "print",
        fetchPriority: "high",
        "data-que-deferred-css": "true",
      },
    ],
    scripts: breadcrumbScripts([
      ["Home", "/"],
      ["Why QUE", "/why-que"],
    ]),
  }),
  component: WhyQuePage,
});

function WhyQuePage() {
  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content">
        <section className="mkt-section mkt-section--first">
          <div className="mkt-container mkt-statement">
            <h1 className="mkt-display">When a booking link is not enough</h1>
            <p className="mkt-lede">
              A simple booking link works when one person offers one kind of appointment. It starts
              to strain when several staff offer different services, at different times, across more
              than one location. QUE is built for that second situation.
            </p>
            <div className="mkt-statement__actions">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Create your workspace
              </Link>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <figure className="mkt-photo mkt-photo--wide">
              <img
                src="/marketing/photo-salon-reception-wide.webp"
                alt="A salon front desk with a receptionist and customers arriving for their appointments."
                width={1680}
                height={472}
                loading="lazy"
              />
            </figure>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <h2 className="mkt-section-head">The problems that appear as you grow</h2>
            <div className="mkt-ruled">
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Different services need different time</h3>
                <p className="mkt-ruled__body">
                  A fifteen minute consultation and a two hour treatment cannot share the same slot
                  length. In QUE each service carries its own duration, price and buffer time, and
                  availability is calculated from the service the customer chose.
                </p>
              </div>
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Not everyone offers everything</h3>
                <p className="mkt-ruled__body">
                  Customers are only offered staff who actually provide the service, at times those
                  staff are working. Nobody at the front desk has to move a booking because it was
                  made with the wrong person.
                </p>
              </div>
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Some bookings need a decision first</h3>
                <p className="mkt-ruled__body">
                  New clients, long treatments and busy days often need a person to look before the
                  appointment is fixed. QUE can hold those bookings as pending for your team to
                  confirm or decline, while straightforward bookings confirm themselves.
                </p>
              </div>
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">Cancellations leave gaps</h3>
                <p className="mkt-ruled__body">
                  When a customer cancels, the time is released straight away. Another customer can
                  book it online, or your team can offer it to someone on the waitlist, instead of
                  the gap sitting empty because nobody noticed.
                </p>
              </div>
              <div className="mkt-ruled__row">
                <h3 className="mkt-ruled__title">The diary lives in too many places</h3>
                <p className="mkt-ruled__body">
                  Bookings taken by phone, messages in an inbox and personal calendars drift apart.
                  QUE keeps one diary for the business, takes busy time from connected Google and
                  Outlook calendars into account, and prevents the same slot being booked twice.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <h2 className="mkt-section-head">What changes for each person</h2>
            <div className="mkt-table-wrap">
              <table className="mkt-table">
                <thead>
                  <tr>
                    <th scope="col">Person</th>
                    <th scope="col">What they do in QUE</th>
                    <th scope="col">What they stop doing</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Owner</th>
                    <td>
                      Sets services, prices, staff access and booking rules, and sees the whole
                      business diary.
                    </td>
                    <td>Reconciling separate calendars and inboxes to find out what is booked.</td>
                  </tr>
                  <tr>
                    <th scope="row">Manager or receptionist</th>
                    <td>
                      Confirms pending requests, reschedules and cancels bookings, and works the
                      waitlist when slots open.
                    </td>
                    <td>Answering routine booking calls and retyping details into a diary.</td>
                  </tr>
                  <tr>
                    <th scope="row">Staff member</th>
                    <td>Sees their own schedule and the customers booked with them.</td>
                    <td>Asking the front desk who is coming in and when.</td>
                  </tr>
                  <tr>
                    <th scope="row">Customer</th>
                    <td>
                      Chooses a service and an available time on your booking page, and receives
                      confirmation and reminder emails.
                    </td>
                    <td>Calling during opening hours to arrange or change an appointment.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container">
            <div className="mkt-green-band">
              <h2 className="mkt-section-head">Where QUE is not the right fit yet</h2>
              <p className="mkt-body mt-6">
                QUE is in beta and focused on the core booking workflow. It does not collect
                deposits or card payments, and it does not send SMS or WhatsApp messages in the
                current release. If your business depends on either today, a more established
                product will serve you better for now. If your main problem is taking bookings
                online and running a shared diary properly, that is exactly what QUE does.
              </p>
            </div>
          </div>
        </section>

        <section className="mkt-close">
          <div className="mkt-container">
            <h2 className="mkt-close__statement">See whether QUE fits your business</h2>
            <p className="mkt-close__lede">
              Create a workspace and set up your services, or talk to us about how your diary works
              today.
            </p>
            <div className="mkt-close__actions">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
              >
                Create your workspace
              </Link>
              <Link to="/pricing" className="mkt-btn mkt-btn-secondary mkt-btn--block-mobile">
                See plans and pricing
              </Link>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}
