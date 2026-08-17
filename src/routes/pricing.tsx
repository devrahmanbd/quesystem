import { createFileRoute } from "@tanstack/react-router";
import { GovernedMarketingContentPage } from "@/components/governed-marketing-content-page";
import pricingMarkdown from "../../docs/marketing-content/pricing.md?raw";
import { publicMetaFor } from "@/lib/public-meta";
import { getMarketingConfig } from "@/lib/marketing-config.public.functions";

export const Route = createFileRoute("/pricing")({
  loader: async () => ({ marketing: await getMarketingConfig() }),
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
  const { marketing } = Route.useLoaderData();

  return (
    <GovernedMarketingContentPage
      pageId="pricing"
      eyebrow="Commercial clarity"
      title="Choose the right operating shape before you choose a number."
      intro="QUE publishes commercial context honestly: what is supported, what depends on implementation, what self-hosting requires, and how to ask for terms when your operation needs a considered plan."
      markdown={pricingMarkdown}
      proofLabel={
        marketing.plans.length > 0
          ? "Published plan configuration is available"
          : "Contact-for-terms posture; published plan configuration is not yet available"
      }
      contextualLinks={[
        { label: "Explore Features", to: "/features" },
        { label: "Read Documentation", to: "/docs" },
        { label: "Contact QUE", to: "/contact" },
      ]}
    />
  );
}
