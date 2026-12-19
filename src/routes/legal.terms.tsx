import { createFileRoute } from "@tanstack/react-router";
import marketingCss from "../styles/marketing-v3.css?url";
import termsMarkdown from "../../docs/marketing-content/terms.md?raw";
import { GovernedPhase10TrustPage } from "@/components/governed-phase-10-trust-page";
import { publicMetaFor, canonicalLink } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";

export const Route = createFileRoute("/legal/terms")({
  head: () => ({
    links: [canonicalLink("/legal/terms"), { rel: "stylesheet", href: marketingCss }],
    meta: publicMetaFor("/legal/terms", {
      keywords: keywordsFor("/legal/terms"),
      title: "Terms of Service — QUE",
      description:
        "Review QUE service scope, accounts, tenant responsibility, acceptable use, availability, support, intellectual property, suspension, and change process.",
    }),
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <GovernedPhase10TrustPage
      eyebrow="Legal · Service terms"
      title="Terms that make responsibility visible."
      description="Review the operating relationship around QUE accounts, tenants, acceptable use, availability, support, commercial scope, intellectual property, suspension, and exit."
      markdown={termsMarkdown}
      owner="QUE Product, Operations, Commercial, and Legal Review"
      effectiveDate="17 August 2026"
      reviewed="17 August 2026"
      reviewState="Public review surface; applicable agreement controls"
      route="/legal/terms"
      primaryHref="/contact"
      primaryLabel="Ask about service terms"
    />
  );
}
