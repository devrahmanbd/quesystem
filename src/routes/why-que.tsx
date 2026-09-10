import { QueWhyPage } from "@/components/que-why-page";
import { publicMetaFor } from "@/lib/public-meta";
import { keywordsFor } from "@/lib/seo-keywords";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/why-que")({
  head: () => ({
    meta: publicMetaFor("/why-que", {
        keywords: keywordsFor("/why-que"),
      title: "Why QUE — Stop losing 15 hours a week to manual scheduling chaos",
      description:
        "The true cost of fragmented calendars: no-shows, double-booked rooms, and endless phone tag. Discover how unified floor management transforms your bottom line.",
    }),
  }),
  component: () => <QueWhyPage />,
});
