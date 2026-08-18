import { createFileRoute } from "@tanstack/react-router";
import { GovernedPhase8ContentPage } from "@/components/governed-phase-8-content-page";
import resourcesMarkdown from "../../docs/marketing-content/resources.md?raw";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";

export const Route = createFileRoute("/resources")({
  head: () => ({
    meta: publicMetaFor("/resources", {
        keywords: keywordsFor("/resources"),
      title: "QUE Resources — Guides and tools for booking-led teams",
      description:
        "Implementation checklists, workflow mapping, security review guides, migration planning, and operational resources for QUE teams.",
    }),
  }),
  component: ResourcesPage,
});

function ResourcesPage() {
  return (
    <GovernedPhase8ContentPage
      page="resources"
      eyebrow="Make the work legible"
      title="Resources for turning a booking idea into an operating practice."
      description="Use worksheets, field guides, implementation packs, security review material, and decision frameworks to prepare your team before the first live workflow."
      markdown={resourcesMarkdown}
      owner="QUE Product, Documentation, and Operations"
      reviewed="17 August 2026"
      primaryLink="/contact"
      primaryLabel="Talk through your workflow"
      secondaryLink="/documentation"
      secondaryLabel="Read Documentation"
    />
  );
}
