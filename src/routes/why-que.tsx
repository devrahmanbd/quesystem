import { QueWhyPage } from "@/components/que-why-page";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/why-que")({
  head: () => ({
    meta: publicMetaFor("/why-que", {
        keywords: keywordsFor("/why-que"),
      title: "Why QUE — booking software is only part of the problem",
      description:
        "The booking is the connection point between customers, staff, time, resources and follow-up. What changes when that context finally stays together.",
    }),
  }),
  component: () => <QueWhyPage />,
});
