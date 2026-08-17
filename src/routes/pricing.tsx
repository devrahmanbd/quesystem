import { createFileRoute } from "@tanstack/react-router";
import { GovernedMarketingContentPage } from "@/components/governed-marketing-content-page";
import pricingMarkdown from "../../docs/marketing-content/pricing.md?raw";
import { publicMetaFor } from "@/lib/public-meta";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      ...publicMetaFor("/pricing", {
        title: "Pricing — QUE",
        description:
          "Understand QUE pricing, implementation scope, self-hosting responsibilities, and the right next step for your operation.",
      }),
    ],
  }),
  component: PricingPage,
});

function PricingPage() {
  return (
    <GovernedMarketingContentPage
      page="features"
      eyebrow="Commercial clarity"
      title="Choose the right operating shape before you choose a number."
      description="QUE publishes commercial context honestly: what is supported, what depends on implementation, what self-hosting requires, and how to ask for terms when your operation needs a considered plan."
      markdown={pricingMarkdown}
      guideTitle="Pricing decision guide"
      primaryLink="/contact"
      primaryLabel="Contact QUE"
      secondaryLink="/docs"
      secondaryLabel="Read Documentation"
    />
  );
}
