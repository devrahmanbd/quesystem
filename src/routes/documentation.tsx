import { createFileRoute } from "@tanstack/react-router";
import { QueDocumentationPage } from "@/components/que-documentation-page";
import { publicMetaFor } from "@/lib/public-meta";

export const Route = createFileRoute("/documentation")({
  validateSearch: (search: Record<string, unknown>) => ({
    doc: typeof search.doc === "string" ? search.doc : undefined,
  }),
  head: () => ({
    meta: publicMetaFor("/documentation", {
      title: "Documentation — QUE",
      description:
        "Task-oriented QUE documentation for booking operations, reminders, workflows, calendar sync, payments, webhooks, embeds, API, security, and self-hosting.",
    }),
  }),
  component: DocumentationPage,
});

function DocumentationPage() {
  return <QueDocumentationPage />;
}
