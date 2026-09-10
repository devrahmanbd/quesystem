import { QueSolutionsPage } from "@/components/que-solutions-page";
import { solutionsOverviewPage } from "@/lib/marketing-overviews";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/solutions/")({
  head: () => ({
    meta: publicMetaFor("/solutions", {
        keywords: keywordsFor("/solutions"),
      title: "Industry Solutions — Booking for Clinics & Studios — QUE",
      description:
        "Explore how clinics, medspas, fitness studios, salons, and multi-location practices eliminate operational leaks and automate client scheduling with QUE.",
    }),
  }),
  component: () => <QueSolutionsPage />,
});
