import { MarketingPageView } from "@/components/marketing-page";
import { whyQuePage } from "@/lib/marketing-overviews";
import { publicMetaFor } from "@/lib/public-meta";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/why-que")({
  head: () => ({
    meta: publicMetaFor("/why-que", {
      title: "Why QUE — a calmer operating layer for booking teams",
      description: whyQuePage.description,
    }),
  }),
  component: () => <MarketingPageView page={whyQuePage} />,
});
