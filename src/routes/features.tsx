import { GovernedMarketingContentPage } from "@/components/governed-marketing-content-page";
import featuresMarkdown from "../../docs/marketing-content/features.md?raw";
import { publicMetaFor } from "@/lib/public-meta";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: publicMetaFor("/features", {
      title: "QUE Features — Booking-led operations, explained clearly",
      description:
        "Explore how QUE organizes availability, bookings, customer movement, follow-up, and operational control without hiding system boundaries.",
    }),
  }),
  component: () => (
    <GovernedMarketingContentPage
      page="features"
      markdown={featuresMarkdown}
      eyebrow="FEATURES / OPERATING SURFACE"
      title="The feature that matters is the relationship between them."
      description="Trace the connected operating model from availability and booking to customer movement, payment context, follow-up, and the next decision your team needs to make."
      guideTitle="Explore the capability map."
      primaryLink="/auth"
      primaryLabel="Start with QUE"
      secondaryLink="/docs"
      secondaryLabel="Read implementation docs"
    />
  ),
});
