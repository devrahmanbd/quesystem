/** Governed editorial data for the Resources library (no components). */

export type TopicId = "all" | "productivity" | "studios" | "clinics" | "multi-location";

export interface ResourceGuide {
  slug: string;
  title: string;
  excerpt: string;
  topic: TopicId;
  topicLabel: string;
  format: "Guide" | "Playbook" | "Checklist";
  formatAccent: "lime" | "aqua" | "violet";
  minutes: number;
  image: string;
  imageAlt: string;
  featured: boolean;
  outcome: string;
}

/** The governed editorial guides that power the library. Every slug is a
 *  real, existing /blog article — library cards are pointers, never fiction. */

export const RESOURCE_GUIDES: ResourceGuide[] = [
  {
    slug: "appointment-management-productivity",
    title: "How appointment management quietly decides your productivity",
    excerpt:
      "The silent failures inside a booking system, and the weekly loop that turns appointment management into a productivity engine.",
    topic: "productivity",
    topicLabel: "Productivity systems",
    format: "Guide",
    formatAccent: "lime",
    minutes: 19,
    image: "/marketing/og-appointment-management-productivity.png",
    imageAlt:
      "A week running as a four-part machine: enquiries answered, appointments confirmed, days delivered, evidence written.",
    featured: true,
    outcome: "Understand why the schedule — not the staff — sets the pace of the week",
  },
  {
    slug: "ten-minute-weekly-review",
    title: "The ten-minute weekly review: the smallest ritual that compounds",
    excerpt:
      "Five reads of the record, one written change, thirteen weeks. The smallest ritual a time-based business can run.",
    topic: "productivity",
    topicLabel: "Productivity systems",
    format: "Playbook",
    formatAccent: "aqua",
    minutes: 14,
    image: "/marketing/og-ten-minute-weekly-review.png",
    imageAlt: "A narrow weekly rhythm: five reads of the record ending in one written change.",
    featured: true,
    outcome: "Run a weekly operating ritual that turns evidence into policy",
  },
  {
    slug: "manual-scheduling-productivity-cost",
    title: "The productivity cost of manual scheduling, and how to remove it",
    excerpt:
      "A toll ledger for the hours manual scheduling leaks — and the removal path that closes them.",
    topic: "productivity",
    topicLabel: "Productivity systems",
    format: "Guide",
    formatAccent: "lime",
    minutes: 17,
    image: "/marketing/og-manual-scheduling-productivity-cost.png",
    imageAlt:
      "A tangle of interrupted signals narrowing through a calm rail into one kept promise.",
    featured: true,
    outcome: "Put a number on the hours the schedule leaks and see where they go",
  },
  {
    slug: "appointment-management-salons-studios",
    title: "Appointment management for salons and studios: a productivity playbook",
    excerpt:
      "Availability, buffers and turnovers, group bookings, and the no-show question — for the chair-and-room business.",
    topic: "studios",
    topicLabel: "Studios & salons",
    format: "Playbook",
    formatAccent: "aqua",
    minutes: 16,
    image: "/marketing/og-appointment-management-salons-studios.png",
    imageAlt: "A lattice of chairs, rooms and practitioners resolving into honest bookable slots.",
    featured: false,
    outcome: "Model chair and room capacity so every slot on the board is honest",
  },
  {
    slug: "appointment-management-clinics-medspas",
    title: "Appointment management for clinics and med spas: less admin, more care",
    excerpt:
      "Eligibility, room and equipment constraints, prep chains, and multi-step programs — scheduling as part of the care.",
    topic: "clinics",
    topicLabel: "Clinics & med spas",
    format: "Playbook",
    formatAccent: "aqua",
    minutes: 16,
    image: "/marketing/og-appointment-management-clinics-medspas.png",
    imageAlt:
      "Consultation states flowing into treatment eligibility, with the booking record as evidence.",
    featured: false,
    outcome: "Make the booking record part of the care pathway, not a sidebar",
  },
  {
    slug: "multi-location-appointment-control",
    title: "Multi-location appointment control: one standard, many fronts",
    excerpt:
      "Availability, policy versus exception, mobile staff, and the rollout sequence that keeps one standard alive.",
    topic: "multi-location",
    topicLabel: "Multi-location teams",
    format: "Guide",
    formatAccent: "lime",
    minutes: 15,
    image: "/marketing/og-multi-location-appointment-control.png",
    imageAlt: "Several site fronts resolving into one central computed model with a shared read.",
    featured: false,
    outcome: "Keep one operating standard readable across every location",
  },
];

export const FAQS = [
  {
    q: "What should I read first if I'm new to appointment management?",
    a: "Start with \u201cHow appointment management quietly decides your productivity\u201d. It defines the four-part weekly machine (enquiries, confirmations, delivery, evidence) that the rest of the library builds on, and it costs nineteen minutes.",
  },
  {
    q: "Are these resources specific to one industry?",
    a: "The core guides are industry-neutral, and the playbooks are written for specific operating shapes: studios and salons, clinics and med spas, and multi-location teams. Each playbook stays inside its business's real constraints rather than generic advice.",
  },
  {
    q: "Is there content for technical evaluators, not just operators?",
    a: "Yes. \u201cThe productivity cost of manual scheduling\u201d reads like a toll ledger an evaluator can use, and the /docs and /security surfaces carry the technical and trust material that a procurement review needs.",
  },
  {
    q: "How do the resources relate to the blog and the documentation?",
    a: "The Resources library points at governed editorial guides published on the Journal (/blog). Documentation (/docs) explains how the product works; resources help you prepare, compare, and decide before you configure.",
  },
  {
    q: "How often is the library updated?",
    a: "New guides land when there is a real operating question worth answering — the library is curated, not inflated. Every piece carries an author, a review date, and an evidence boundary, so stale material never pretends to be current.",
  },
];
