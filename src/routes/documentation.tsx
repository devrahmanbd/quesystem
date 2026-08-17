import { createFileRoute } from "@tanstack/react-router";
import { GovernedPhase8ContentPage } from "@/components/governed-phase-8-content-page";
import documentationMarkdown from "../../docs/marketing-content/documentation.md?raw";
import { publicMetaFor } from "@/lib/public-meta";

export const Route = createFileRoute("/documentation")({
  head: () => ({
    meta: publicMetaFor("/documentation", {
      title: "Documentation — QUE",
      description:
        "Task-oriented QUE documentation for booking operations, roles, integrations, self-hosting, observability, recovery, and troubleshooting.",
    }),
  }),
  component: DocumentationPage,
});

function DocumentationPage() {
  return (
    <GovernedPhase8ContentPage
      page="documentation"
      eyebrow="Operate with context"
      title="Documentation for the work behind the booking."
      description="A task-oriented operating guide for teams evaluating, configuring, self-hosting, troubleshooting, and responsibly recovering QUE."
      markdown={documentationMarkdown}
      owner="QUE Product and Engineering"
      reviewed="17 August 2026"
      primaryLink="/auth"
      primaryLabel="Start with QUE"
      secondaryLink="/contact"
      secondaryLabel="Ask an implementation question"
    />
  );
}
