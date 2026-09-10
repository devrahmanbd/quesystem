import { createFileRoute } from "@tanstack/react-router";
import { QuePricingPage } from "@/components/que-pricing-page";
import pricingMarkdown from "../../docs/marketing-content/pricing.md?raw";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      ...publicMetaFor("/pricing", {
        keywords: keywordsFor("/pricing"),
        title: "Transparent Pricing for Growing Booking Businesses — QUE",
        description:
          "Simple, flat monthly rates starting at $29/mo with zero percentage take-rates or per-booking penalties. 14-day free trial on all plans.",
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
