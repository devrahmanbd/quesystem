import type { MarketingPage } from "./marketing-content";
import { platformPages, solutionPages } from "./marketing-content";

function mergePages(
  pages: MarketingPage[],
  config: Pick<MarketingPage, "slug" | "eyebrow" | "title" | "lede" | "description">,
): MarketingPage {
  const sections = pages.flatMap((page) => page.sections);
  const features = pages
    .flatMap((page) => page.features)
    .filter((feature, index, all) => {
      return all.findIndex((candidate) => candidate.t === feature.t) === index;
    });
  const deepDive = pages.flatMap((page) => page.deepDive ?? []);
  const useCases = pages.flatMap((page) => page.useCases ?? []);
  const stats = pages
    .flatMap((page) => page.stats ?? [])
    .filter((stat, index, all) => {
      return all.findIndex((candidate) => candidate.label === stat.label) === index;
    });
  const compare = pages
    .flatMap((page) => page.compare ?? [])
    .filter((row, index, all) => {
      return all.findIndex((candidate) => candidate.need === row.need) === index;
    });
  const faqs = pages
    .flatMap((page) => page.faqs ?? [])
    .filter((faq, index, all) => {
      return all.findIndex((candidate) => candidate.q === faq.q) === index;
    });

  return {
    ...config,
    sections,
    features,
    deepDive,
    useCases,
    stats,
    compare,
    faqs,
    metrics: [
      { label: "Evidence library", value: `${pages.length} workflows` },
      { label: "Operational sections", value: `${sections.length}` },
      { label: "Capability details", value: `${features.length}` },
      { label: "Decision questions", value: `${faqs.length}` },
    ],
  };
}

const platformRecords = Object.values(platformPages);
const solutionRecords = Object.values(solutionPages);

export const featuresOverviewPage = mergePages(platformRecords, {
  slug: "features",
  eyebrow: "Product · The operating surface",
  title: "Every part of the booking operation, connected.",
  lede: "QUE brings availability, booking, payments, forms, reminders, calendars, integrations and operational visibility into one system your team can actually run.",
  description:
    "Explore the QUE booking platform across availability, scheduling, payments, forms, reminders, integrations and analytics.",
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
(featuresOverviewPage as any).kind = "platform";

export const solutionsOverviewPage = mergePages(solutionRecords, {
  slug: "solutions",
  eyebrow: "Solutions · Workflows that recognize themselves",
  title: "Whatever your operation looks like, the work behind every booking is connected.",
  lede: "A clinic runs differently from a studio, and a multi-location operator runs differently from both. QUE follows the same connected path in each: booking request to confirmed appointment, owned follow-up and a clearer next action.",
  description:
    "See how QUE supports verified scheduling, booking, payment, form, resource and follow-up workflows across service operations.",
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
(solutionsOverviewPage as any).kind = "solution";

export const whyQuePage: MarketingPage = {
  ...mergePages([...platformRecords.slice(0, 4), ...solutionRecords.slice(0, 3)], {
    slug: "why-que",
    eyebrow: "Why QUE · Less context switching",
    title: "The booking system should carry the operational context.",
    lede: "QUE is designed for the work that starts after someone clicks Book: ownership, capacity, changes, reminders, payment, follow-up and the small decisions that keep a week from becoming a chain of exceptions.",
    description:
      "Why QUE: a connected operating layer for booking-led teams that need clearer ownership, fewer manual handoffs and more resilient schedules.",
  }),
  sections: [
    {
      heading: "A calendar is not an operating system",
      body: "A calendar can show a time. It cannot, by itself, explain who owns the next action, which resource is required, what changed, whether a deposit is held, or what the customer should receive next. QUE connects those states around the booking so the team can act from one context.",
    },
    {
      heading: "The cost is not only the missed slot",
      body: "Fragmented tools create small gaps: a note in chat, a payment in another tab, a form in an inbox and a staff change in a spreadsheet. The operational cost is the repeated reconstruction of context. QUE makes the state visible where the decision happens.",
    },
    {
      heading: "Designed for truthful complexity",
      body: "Real scheduling has buffers, blackout dates, capacity, staff skills, rooms, devices, recurring programs, deposits and exceptions. QUE does not hide that complexity behind a vague promise; it gives the team bounded rules and visible outcomes.",
    },
    {
      heading: "A product your team can test",
      body: "The strongest QUE claims are operational and inspectable: the slot is reserved, the resource is held, the reminder is recorded, the change has an owner and the customer sees the correct next step. That is the standard for evaluating the product.",
    },
  ],
};
