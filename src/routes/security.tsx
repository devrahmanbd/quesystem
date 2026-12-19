import { createFileRoute } from "@tanstack/react-router";
import marketingCss from "../styles/marketing-v3.css?url";
import securityMarkdown from "../../docs/marketing-content/security.md?raw";
import { GovernedPhase10TrustPage } from "@/components/governed-phase-10-trust-page";
import { publicMetaFor, canonicalLink } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";

export const Route = createFileRoute("/security")({
  head: () => ({
    links: [canonicalLink("/security"), { rel: "stylesheet", href: marketingCss }],
    meta: publicMetaFor("/security", {
      keywords: keywordsFor("/security"),
      title: "Security — how QUE protects business data",
      description:
        "How QUE handles tenant isolation, credentials and security disclosures, and how to report a security concern to the team.",
    }),
  }),
  component: SecurityPage,
});

function SecurityPage() {
  return (
    <GovernedPhase10TrustPage
      eyebrow="Trust · Security"
      title="Security claims should point to evidence."
      description="Review the control areas QUE asks teams to verify: authorization, tenant boundaries, credential handling, outbound integrations, observability, incident response, and self-hosted responsibility."
      markdown={securityMarkdown}
      owner="QUE Security, Product, and Operations"
      effectiveDate="17 August 2026"
      reviewed="17 August 2026"
      reviewState="Public trust surface; no certification or universal guarantee implied"
      route="/security"
      primaryHref="/contact"
      primaryLabel="Report or ask about security"
    />
  );
}
