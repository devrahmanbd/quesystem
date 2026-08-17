import { MarketingPageView } from "@/components/marketing-page";
import { featuresOverviewPage } from "@/lib/marketing-overviews";
import { publicMetaFor } from "@/lib/public-meta";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: publicMetaFor("/features", {
      title: "Features — QUE booking operations platform",
      description: featuresOverviewPage.description,
    }),
  }),
  component: () => <MarketingPageView page={featuresOverviewPage} />,
});
