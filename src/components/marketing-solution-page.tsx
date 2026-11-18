import { Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";

export type SolutionPageRow = {
  title: string;
  body: string;
};

export type SolutionPageFaq = {
  q: string;
  a: string;
};

export type SolutionPageData = {
  title: string;
  lede: string;
  rows: SolutionPageRow[];
  faqs: SolutionPageFaq[];
  closeHead: string;
  closeLabel: string;
  closeTo: "/auth" | "/contact";
};

/**
 * The shared composition for solution and platform pages: a centered hero,
 * ruled capability rows, questions as rows, and a close that repeats the
 * job. Copy is passed in by the route; nothing here invents a claim.
 */
export function MarketingSolutionPage({ page }: { page: SolutionPageData }) {
  const action =
    page.closeTo === "/auth" ? (
      <Link
        to="/auth"
        search={{ mode: "signup" }}
        className="mkt-btn mkt-btn-primary mkt-btn--block-mobile"
      >
        {page.closeLabel}
      </Link>
    ) : (
      <Link to="/contact" className="mkt-btn mkt-btn-primary mkt-btn--block-mobile">
        {page.closeLabel}
      </Link>
    );
  return (
    <div className="mkt-page min-h-dvh">
      <PublicSiteNav />
      <main id="que-main-content" className="mkt-page__offset">
        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-container--narrow mkt-flow text-center">
            <h1 className="mkt-display">{page.title}</h1>
            <p className="mkt-lede mx-auto">{page.lede}</p>
            <div>{action}</div>
          </div>
        </section>

        <section className="mkt-section">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">What QUE does</h2>
            <div className="mkt-rows">
              {page.rows.map((row) => (
                <div key={row.title} className="mkt-row">
                  <h3 className="mkt-title">{row.title}</h3>
                  <p className="mkt-body">{row.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-band-soft">
          <div className="mkt-container mkt-container--narrow mkt-flow">
            <h2 className="mkt-section-head">Questions, answered</h2>
            <div className="space-y-4">
              {page.faqs.map((faq) => (
                <details key={faq.q} className="mkt-faq">
                  <summary>
                    {faq.q}
                    <ChevronDown aria-hidden="true" size={20} className="mkt-faq__chevron" />
                  </summary>
                  <div className="mkt-faq__answer mkt-body">{faq.a}</div>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="mkt-section mkt-band-calm">
          <div className="mkt-container mkt-flow">
            <h2 className="mkt-section-head">{page.closeHead}</h2>
            <div>{action}</div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}
