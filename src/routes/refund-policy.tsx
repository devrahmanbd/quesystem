import { createFileRoute } from "@tanstack/react-router";
import marketingCss from "../styles/marketing-v3.css?url";
import refundMarkdown from "../../docs/marketing-content/refund-policy.md?raw";
import { GovernedPhase10TrustPage } from "@/components/governed-phase-10-trust-page";
import { publicMetaFor, canonicalLink } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";

export const Route = createFileRoute("/refund-policy")({
  head: () => ({
    links: [canonicalLink("/refund-policy"), { rel: "stylesheet", href: marketingCss }],
    meta: publicMetaFor("/refund-policy", {
      keywords: keywordsFor("/refund-policy"),
      title: "QUE Refund Policy",
      description:
        "Review QUE cancellation, unused-period, implementation, migration, dispute, credit, chargeback, tax, and refund-request guidance.",
    }),
  }),
  component: RefundPolicyPage,
});

function RefundPolicyPage() {
  return (
    <GovernedPhase10TrustPage
      eyebrow="Commercial · Refunds"
      title="Refund terms should be clear before money moves."
      description="Understand how QUE separates cancellation from refunds, reviews implementation and migration work, handles provider disputes and taxes, and routes billing questions with evidence."
      markdown={refundMarkdown}
      owner="QUE Commercial Operations and Legal Review"
      effectiveDate="17 August 2026"
      reviewed="17 August 2026"
      reviewState="Public commercial policy; applicable agreement controls"
      route="/refund-policy"
      primaryHref="/contact"
      primaryLabel="Ask about a billing case"
    />
  );
}
