import { QueFeaturesPage } from "@/components/que-features-page";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: publicMetaFor("/features", {
        keywords: keywordsFor("/features"),
      title: "QUE Features — Everything that keeps a booking moving",
      description:
        "QUE connects people, schedules, customers, resources, payments and communication around every booking into one operational context.",
    }),
  }),
  component: () => <QueFeaturesPage />,
});
