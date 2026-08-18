import { createFileRoute } from "@tanstack/react-router";
import { QuePricingPage } from "@/components/que-pricing-page";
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
  return <QuePricingPage />;
}

// The governed markdown record remains the canonical commercial source of
// truth; the dedicated page renders it in the flagship commercial room.
void pricingMarkdown;
