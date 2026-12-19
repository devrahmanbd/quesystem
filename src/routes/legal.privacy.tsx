import { createFileRoute } from "@tanstack/react-router";
import marketingCss from "../styles/marketing-v3.css?url";
import privacyMarkdown from "../../docs/marketing-content/privacy.md?raw";
import { GovernedPhase10TrustPage } from "@/components/governed-phase-10-trust-page";
import { publicMetaFor, canonicalLink } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";

export const Route = createFileRoute("/legal/privacy")({
  head: () => ({
    links: [canonicalLink("/legal/privacy"), { rel: "stylesheet", href: marketingCss }],
    meta: publicMetaFor("/legal/privacy", {
      keywords: keywordsFor("/legal/privacy"),
      title: "Privacy Notice — QUE",
      description:
        "How QUE handles personal data: what we collect, why, how long we keep it, who processes it, and how to exercise your rights.",
    }),
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <GovernedPhase10TrustPage
      eyebrow="Legal · Privacy"
      title="A privacy notice that names the boundary."
      description="Understand what information QUE may receive, why it is used, how deployment choices change responsibility, and how to route a privacy question without sending secrets."
      markdown={privacyMarkdown}
      owner="QUE Product, Operations, and Legal Review"
      effectiveDate="17 August 2026"
      reviewed="17 August 2026"
      reviewState="Public operating guidance; agreement-level review applies"
      route="/legal/privacy"
      primaryHref="/contact"
      primaryLabel="Ask a privacy question"
    />
  );
}
