import { QueFeaturesPage } from "@/components/que-features-page";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: publicMetaFor("/features", {
        keywords: keywordsFor("/features"),
      title: "QUE Features — Floor management, calendar sync, and deposit locks",
      description:
        "Everything your business needs to eliminate no-shows, stop double-bookings, and automate client intake, deposits, and SMS reminders in one unified floor view.",
    }),
  }),
  component: () => <QueFeaturesPage />,
});
