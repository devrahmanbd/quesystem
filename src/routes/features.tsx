import { QueFeaturesPage } from "@/components/que-features-page";
import { publicMetaFor } from "@/lib/public-meta";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: publicMetaFor("/features", {
      title: "QUE Features — Everything that keeps a booking moving",
      description:
        "QUE connects the people, schedules, customers, resources, payments and communication around every booking — so your team runs the day on one operational context instead of memory.",
    }),
  }),
  component: () => <QueFeaturesPage />,
});
