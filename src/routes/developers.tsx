/**
 * Developer surface status — /developers
 *
 * Truthful status page (audit 2026-12-19). This page used to present
 * `@que/sdk` v1.0, API v1 booking, signed webhooks, and an embed
 * snippet generator as shipped, while every API v1 route returns
 * HTTP 410 (retiredDeveloperPlatformResponse), the SDK is unpublished,
 * outbound webhook delivery is disabled, and the generated embed
 * snippet pointed at a retired script that cannot work. Selling a 410
 * is a claim-vs-reality defect; this page now states what actually
 * exists and what does not, and generates no code.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import marketingCss from "../styles/marketing-v3.css?url";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { publicMetaFor, canonicalLink, breadcrumbScripts } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";

export const Route = createFileRoute("/developers")({
  head: () => ({
    meta: publicMetaFor("/developers", {
      keywords: keywordsFor("/developers"),
      title: "Developers — QUE developer-surface status",
      description:
        "Current QUE developer-surface status: API v1 is retired, no SDK is published, and outbound webhook delivery is not enabled in beta.",
    }),
    links: [canonicalLink("/developers"), { rel: "stylesheet", href: marketingCss }],
    scripts: breadcrumbScripts([
      ["Home", "/"],
      ["Developers", "/developers"],
    ]),
  }),
  component: DevelopersPage,
});

const SURFACES: { name: string; status: string; detail: string }[] = [
  {
    name: "Public API (v1)",
    status: "Retired",
    detail:
      "API v1 is not a live product. Its routes return HTTP 410 and no API key can authorize them. Do not build against /api/v1, and do not issue or use keys for it. A future public API needs a new versioned contract; it is ecosystem work after the booking core, not a beta capability.",
  },
  {
    name: "SDK (@que/sdk)",
    status: "Not published",
    detail:
      "There is no published QUE SDK to install. An in-repository package exists from earlier work, but it targets the retired API, is not built or published by any release process, and must not be presented as an installable client.",
  },
  {
    name: "Outbound webhooks",
    status: "Delivery not enabled",
    detail:
      "Webhook endpoints can be registered in a workspace, but QUE does not deliver events to them in beta. There is no signing secret in use and nothing for a receiver to verify today. If delivery ships, its signing scheme will be documented before it is enabled.",
  },
  {
    name: "Booking page links and governed embeds",
    status: "Available",
    detail:
      "Every published business has a public booking page to link to. A business can also create a governed embed publication in its workspace, allow its own site origin, and use the snippet QUE generates for that publication. Legacy slug-based embed scripts are retired (HTTP 410) and there is no widget SDK.",
  },
  {
    name: "MCP / agent access",
    status: "Not available",
    detail:
      "No hosted MCP server or agent API is offered in beta. Agent and MCP access is planned ecosystem work, staged after the booking loop is proven.",
  },
];

function DevelopersPage() {
  return (
    <div className="min-h-screen">
      <PublicSiteNav />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-bold">Developers</h1>
        <p className="mt-3 text-base leading-7 opacity-80">
          QUE is in beta, focused on the booking core: services, staff, availability, and attended
          appointments. There is no public developer API or SDK to build against today. This page
          states the real status of each developer surface so nobody builds on a retired endpoint.
        </p>

        <div className="mt-10 grid gap-4">
          {SURFACES.map((surface) => (
            <section key={surface.name} className="rounded-xl border  p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold">{surface.name}</h2>
                <span className="text-xs font-semibold uppercase tracking-wide opacity-70">
                  {surface.status}
                </span>
              </div>
              <p className="mt-2 text-sm leading-6 opacity-80">{surface.detail}</p>
            </section>
          ))}
        </div>

        <p className="mt-10 text-sm leading-6 opacity-80">
          Setting up a business on QUE is covered in the{" "}
          <Link to="/docs" className="underline">
            documentation
          </Link>
          . If you need an integration QUE does not offer yet, tell us through{" "}
          <Link to="/contact" className="underline">
            contact
          </Link>{" "}
          — demand is how ecosystem work gets prioritized.
        </p>
      </main>
      <QueSiteFooter />
    </div>
  );
}
