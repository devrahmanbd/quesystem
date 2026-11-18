/**
 * Competitor comparison definitions for QUE vs alternatives.
 *
 * Claim rule (2026-11-18, codebase investigation): every QUE-side statement
 * here must trace to code that exists. QUE-side statements cover only what
 * the codebase proves: single-transaction admission guarded by advisory
 * locks, per-service buffers, SMS/email reminder waves, Stripe Checkout
 * deposits, the page builder with custom domains, role-based access,
 * Google/Outlook calendar sync, the workline view, and flat pricing with no
 * commission. No competitor prices, speeds, or feature verdicts are asserted:
 * the competitor column of the old matrix carried figures with no source in
 * this repo, so the pages now state what QUE does and where the fit differs.
 * Dated verification from public documentation is a follow-up if the owner
 * wants spec-level competitor cells.
 */

export interface ComparisonCapability {
  feature: string;
  que: string;
  why: string;
  importance: "critical" | "high" | "standard";
}

export interface ComparisonCompetitor {
  slug: string;
  name: string;
  category: string;
  tagline: string;
  positioning: string;
  pricingNote: string;
  capabilities: ComparisonCapability[];
  strengths: string[];
  fitDifferences: string[];
  whenToChooseCompetitor: string;
  faq: Array<{ question: string; answer: string }>;
}

export const COMPARISON_COMPETITORS: Record<string, ComparisonCompetitor> = {
  calendly: {
    slug: "calendly",
    name: "Calendly",
    category: "Meeting schedulers",
    tagline: "Meeting links book a person. QUE books the staffed day.",
    positioning:
      "Calendly is built for scheduling meetings. QUE is built for businesses where the appointment happens in a place, with a member of staff, and a deposit on the booking. If your day is staff schedules, reminders, and deposits, QUE is shaped for it.",
    pricingNote:
      "QUE charges a flat monthly rate starting at $29, with no per-booking fees and no commission on bookings.",
    capabilities: [
      {
        feature: "One booking per slot",
        que: "Availability and booking in one transaction, guarded by advisory locks",
        why: "Two requests for the same slot cannot both succeed.",
        importance: "critical",
      },
      {
        feature: "Deposits at booking time",
        que: "Deposit checkout through Stripe, for the amount you set",
        why: "The booking carries a commitment before the appointment.",
        importance: "critical",
      },
      {
        feature: "Buffers between services",
        que: "Buffer time before and after each service, set per service",
        why: "The schedule holds clean-down time between appointments.",
        importance: "high",
      },
      {
        feature: "Reminders",
        que: "Automated reminders by SMS and email, in scheduled waves",
        why: "Clients are reminded before the appointment, with consent respected.",
        importance: "high",
      },
      {
        feature: "Booking pages on your domain",
        que: "Page builder, hosted on your own domain",
        why: "The booking page reads as your brand, not a platform link.",
        importance: "high",
      },
      {
        feature: "Roles for the team",
        que: "Owners, staff, and reception see only what their role allows",
        why: "Financial data stays with the owner.",
        importance: "high",
      },
    ],
    strengths: [
      "One transaction per booking, guarded by advisory locks",
      "Deposits through Stripe Checkout at booking time",
      "Buffers before and after each service",
      "Reminders by SMS and email, in scheduled waves",
    ],
    fitDifferences: [
      "QUE assumes the appointment has a member of staff, a service, and a time.",
      "QUE assumes the booking carries a deposit and reminders.",
      "QUE assumes the booking page lives on your domain.",
    ],
    whenToChooseCompetitor:
      "Choose Calendly if your work is remote one-on-one calls and you need a meeting link and nothing else.",
    faq: [
      {
        question: "Why do meeting links fall short for a staffed floor?",
        answer:
          "A meeting link checks one person's calendar. QUE checks the staff member and the service together in one transaction, guarded by advisory locks, so two requests for the same slot cannot both succeed.",
      },
      {
        question: "Can I migrate from Calendly without losing calendar sync?",
        answer:
          "QUE syncs with Google Calendar and Microsoft Outlook. Events on those calendars block availability inside QUE.",
      },
      {
        question: "How do deposits work in QUE?",
        answer:
          "QUE collects the deposit you set through Stripe Checkout at booking time, for a flat amount or a percentage of the service price.",
      },
    ],
  },
  "cal-com": {
    slug: "cal-com",
    name: "Cal.com",
    category: "Open-core scheduling",
    tagline: "QUE is the finished floor, not the parts.",
    positioning:
      "Cal.com is scheduling infrastructure for developers building products. QUE is a finished booking product for clinics, salons, and studios: the page builder, the reminders, the deposits, and the staff views are included, not assembled. If you want to run the business rather than build the scheduler, QUE is shaped for it.",
    pricingNote:
      "QUE charges a flat monthly rate starting at $29, with no per-booking fees and no commission on bookings.",
    capabilities: [
      {
        feature: "One booking per slot",
        que: "Availability and booking in one transaction, guarded by advisory locks",
        why: "Two requests for the same slot cannot both succeed.",
        importance: "critical",
      },
      {
        feature: "Deposits at booking time",
        que: "Deposit checkout through Stripe, for the amount you set",
        why: "The booking carries a commitment before the appointment.",
        importance: "critical",
      },
      {
        feature: "Workline view",
        que: "Now, next, and at-risk appointments in one view",
        why: "Reception sees the day as it stands.",
        importance: "high",
      },
      {
        feature: "Reminders",
        que: "Automated reminders by SMS and email, in scheduled waves",
        why: "Clients are reminded before the appointment, with consent respected.",
        importance: "high",
      },
      {
        feature: "Booking pages on your domain",
        que: "Page builder, hosted on your own domain",
        why: "The booking page reads as your brand, not a platform link.",
        importance: "high",
      },
      {
        feature: "Roles for the team",
        que: "Owners, staff, and reception see only what their role allows",
        why: "Financial data stays with the owner.",
        importance: "high",
      },
    ],
    strengths: [
      "One transaction per booking, guarded by advisory locks",
      "A workline view showing now, next, and at-risk appointments",
      "Deposits through Stripe Checkout at booking time",
      "Booking pages in the page builder, on your own domain",
    ],
    fitDifferences: [
      "QUE assumes the booking carries a deposit and reminders.",
      "QUE assumes reception works from one view of the day.",
      "QUE assumes one login covers the whole team.",
    ],
    whenToChooseCompetitor:
      "Choose Cal.com if you are building a product and need scheduling you can embed and extend with code.",
    faq: [
      {
        question: "Is QUE open source like Cal.com?",
        answer:
          "No. QUE is provided as a hosted service. Your data lives in a dedicated database with row-level security, so one business never reads another business's data.",
      },
      {
        question: "How does QUE prevent double-bookings across staff?",
        answer:
          "QUE checks availability and creates the booking inside one database transaction guarded by advisory locks, re-checking the slot immediately before inserting, so two requests for the same slot cannot both succeed.",
      },
    ],
  },
  acuity: {
    slug: "acuity",
    name: "Acuity Scheduling",
    category: "Scheduling for small businesses",
    tagline: "Your booking page, on your domain, under your brand.",
    positioning:
      "Acuity schedules appointments inside the Squarespace account. QUE keeps the booking page on your own domain, with the page builder, deposits, and reminders in one place. If the booking page should read as your brand alone, QUE is shaped for it.",
    pricingNote:
      "QUE charges a flat monthly rate starting at $29, with no per-booking fees and no commission on bookings.",
    capabilities: [
      {
        feature: "One booking per slot",
        que: "Availability and booking in one transaction, guarded by advisory locks",
        why: "Two requests for the same slot cannot both succeed.",
        importance: "critical",
      },
      {
        feature: "Deposits at booking time",
        que: "Deposit checkout through Stripe, for the amount you set",
        why: "The booking carries a commitment before the appointment.",
        importance: "critical",
      },
      {
        feature: "Booking page delivery",
        que: "Server-rendered booking pages on your own domain",
        why: "The page loads as a page, not inside another frame.",
        importance: "high",
      },
      {
        feature: "Calendar sync",
        que: "Sync with Google Calendar and Microsoft Outlook",
        why: "Busy time on those calendars blocks availability.",
        importance: "high",
      },
      {
        feature: "Reminders",
        que: "Automated reminders by SMS and email, in scheduled waves",
        why: "Clients are reminded before the appointment, with consent respected.",
        importance: "high",
      },
      {
        feature: "Roles for the team",
        que: "Owners, staff, and reception see only what their role allows",
        why: "Financial data stays with the owner.",
        importance: "high",
      },
    ],
    strengths: [
      "One transaction per booking, guarded by advisory locks",
      "Server-rendered booking pages on your own domain",
      "Deposits through Stripe Checkout at booking time",
      "Calendar sync with Google Calendar and Microsoft Outlook",
    ],
    fitDifferences: [
      "QUE assumes the booking page lives on your domain.",
      "QUE assumes the booking carries a deposit and reminders.",
      "QUE assumes one login covers the whole team.",
    ],
    whenToChooseCompetitor:
      "Choose Acuity if your website, booking, and billing already live in Squarespace and you want them to stay together.",
    faq: [
      {
        question: "What happens to my booking page when I switch?",
        answer:
          "You rebuild the page in QUE's page builder, on your own domain. The builder needs no code, and the page carries your brand alone.",
      },
      {
        question: "Does QUE connect to Stripe?",
        answer:
          "QUE connects to your Stripe account through Stripe Checkout for deposits. QUE adds no markup on top of Stripe's own processing fees.",
      },
    ],
  },
  fresha: {
    slug: "fresha",
    name: "Fresha",
    category: "Salon marketplaces",
    tagline: "Your clients, your revenue, no marketplace cut.",
    positioning:
      "Fresha pairs salon software with a marketplace that brings new clients. QUE is software only: a flat monthly rate, no commission on bookings, and the client relationship stays with the business. If you already have your clients and want the software without the marketplace, QUE is shaped for it.",
    pricingNote:
      "QUE charges a flat monthly rate starting at $29, with no per-booking fees and no commission on bookings.",
    capabilities: [
      {
        feature: "Flat monthly rate",
        que: "One monthly rate, no commission on bookings",
        why: "The revenue from a booking stays with the business.",
        importance: "critical",
      },
      {
        feature: "One booking per slot",
        que: "Availability and booking in one transaction, guarded by advisory locks",
        why: "Two requests for the same slot cannot both succeed.",
        importance: "critical",
      },
      {
        feature: "Deposits at booking time",
        que: "Deposit checkout through Stripe, for the amount you set",
        why: "The booking carries a commitment before the appointment.",
        importance: "critical",
      },
      {
        feature: "Reminders",
        que: "Automated reminders by SMS and email, in scheduled waves",
        why: "Clients are reminded before the appointment, with consent respected.",
        importance: "high",
      },
      {
        feature: "Booking pages on your domain",
        que: "Page builder, hosted on your own domain",
        why: "The booking page reads as your brand, not a directory listing.",
        importance: "high",
      },
      {
        feature: "Roles for the team",
        que: "Owners, staff, and reception see only what their role allows",
        why: "Financial data stays with the owner.",
        importance: "high",
      },
    ],
    strengths: [
      "Flat monthly rate, no commission on bookings",
      "One transaction per booking, guarded by advisory locks",
      "Deposits through Stripe Checkout at booking time",
      "Booking pages in the page builder, on your own domain",
    ],
    fitDifferences: [
      "QUE assumes you bring your own clients.",
      "QUE assumes the booking page lives on your domain.",
      "QUE assumes the booking carries a deposit and reminders.",
    ],
    whenToChooseCompetitor:
      "Choose Fresha if you want a marketplace to bring you new clients.",
    faq: [
      {
        question: "How much does QUE cost compared with a commission model?",
        answer:
          "QUE charges a flat monthly rate. You keep the booking revenue, and QUE takes no commission on bookings.",
      },
      {
        question: "Will my clients have to download an app to book on QUE?",
        answer:
          "No. Clients book from any phone or browser on your website, without being shown competing businesses.",
      },
    ],
  },
};

export function getCompetitor(slug: string): ComparisonCompetitor | undefined {
  return COMPARISON_COMPETITORS[slug.toLowerCase()];
}

export function listCompetitors(): ComparisonCompetitor[] {
  return Object.values(COMPARISON_COMPETITORS);
}
