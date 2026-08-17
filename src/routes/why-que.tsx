import { GovernedMarketingContentPage } from "@/components/governed-marketing-content-page";
import whyQueMarkdown from "../../docs/marketing-content/why-que.md?raw";
import { publicMetaFor } from "@/lib/public-meta";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/why-que")({
  head: () => ({
    meta: publicMetaFor("/why-que", {
      title: "Why QUE — a calmer operating layer for booking teams",
      description:
        "Understand why QUE treats booking as an operating context: clearer ownership, fewer manual handoffs, explicit boundaries, and a more resilient path from request to follow-up.",
    }),
  }),
  component: () => (
    <GovernedMarketingContentPage
      page="whyQue"
      markdown={whyQueMarkdown}
      eyebrow="WHY QUE / OPERATING PRINCIPLES"
      title="The booking system should carry the operational context."
      description="Evaluate QUE through the decisions that matter after someone clicks Book: ownership, capacity, changes, reminders, payment, follow-up, and the boundaries your team still controls."
      guideTitle="Evaluate the operating model."
      primaryLink="/contact"
      primaryLabel="Talk through your workflow"
      secondaryLink="/features"
      secondaryLabel="Review the capability map"
    />
  ),
});
