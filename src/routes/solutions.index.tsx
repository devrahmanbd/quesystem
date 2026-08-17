import { MarketingPageView } from "@/components/marketing-page";
import { solutionsOverviewPage } from "@/lib/marketing-overviews";
import { publicMetaFor } from "@/lib/public-meta";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/solutions/")({
  head: () => ({
    meta: publicMetaFor("/solutions", {
      title: "Solutions — QUE booking workflows for service teams",
      description: solutionsOverviewPage.description,
    }),
  }),
  component: () => <MarketingPageView page={solutionsOverviewPage} />,
});
