import { createFileRoute, Link } from "@tanstack/react-router";
import marketingCss from "../styles/marketing-v3.css?url";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { DOC_GROUPS, DOC_PAGES } from "@/lib/que-docs-content";
import { keywordsFor } from "@/lib/seo-keywords";
import { publicMetaFor, canonicalLink, breadcrumbScripts } from "@/lib/public-meta";

const DOCS_ORIGIN = "https://que.qubickle.com";

/**
 * /docs — index of the real documentation articles.
 *
 * Truthful index (audit 2026-12-19): the previous page linked every
 * card back to /docs itself, had a dead search box, invented article
 * counts, and advertised Stripe deposits, an embed widget, and a
 * public API. This index is generated from the same DOC_PAGES the
 * article route serves, so every link resolves to a real article and
 * counts cannot drift.
 */
export const Route = createFileRoute("/docs/")({
  head: () => ({
    meta: publicMetaFor("/docs", {
      keywords: keywordsFor("/docs"),
      title: "QUE documentation — setup, booking pages and workspace guides",
      description:
        "Set up a QUE business in beta: services, staff, availability, bookings, waitlist, and workspace roles.",
    }),
    links: [canonicalLink("/docs"), { rel: "stylesheet", href: marketingCss }],
    scripts: breadcrumbScripts([
      ["Home", "/"],
      ["Documentation", "/docs"],
    ]),
  }),
  component: DocsHomeRoute,
});

function DocsHomeRoute() {
  return (
    <div className="min-h-[100dvh]">
      <PublicSiteNav />
      <main id="que-main-content" className="mx-auto max-w-4xl px-6 py-16">
        <h1 className="font-display text-4xl font-bold">Documentation</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 opacity-80">
          How to set up and run a business on QUE. QUE is in beta: email is the notification channel
          that can be enabled (SMS and WhatsApp are off), payments and deposits are deferred, and
          there is no public API or SDK yet — see{" "}
          <Link to="/developers" className="underline">
            developer status
          </Link>
          .
        </p>

        {DOC_GROUPS.map((group) => {
          const pages = DOC_PAGES.filter((page) => page.group === group.id);
          if (pages.length === 0) return null;
          return (
            <section key={group.id} className="mt-12" aria-labelledby={`docs-${group.id}`}>
              <h2 id={`docs-${group.id}`} className="font-display text-2xl font-semibold">
                {group.label}
              </h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {pages.map((page) => (
                  <li key={page.slug}>
                    <Link
                      to="/docs/$slug"
                      params={{ slug: page.slug }}
                      className="block h-full rounded-xl border p-4 hover:underline"
                    >
                      <span className="font-semibold">{page.title}</span>
                      <span className="mt-1 block text-sm leading-6 opacity-80">{page.lede}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </main>
      <QueSiteFooter />
    </div>
  );
}
