/**
 * Competitor comparison definitions and feature matrix for QUE vs alternatives.
 * Governed by SEO/10-DEDICATED-COMPARISON-ROUTES-PLAN.md and seo-competitor-pages skill.
 */

export interface ComparisonCompetitor {
  slug: string;
  name: string;
  category: string;
  tagline: string;
  verdict: string;
  marketShareAngle: string;
  pricingSummary: string;
  matrix: Array<{
    feature: string;
    que: string | boolean;
    competitor: string | boolean;
    importance: "critical" | "high" | "standard";
    note?: string;
  }>;
  prosQue: string[];
  consCompetitor: string[];
  whenToChooseCompetitor: string;
  faq: Array<{ question: string; answer: string }>;
}

export const COMPARISON_COMPETITORS: Record<string, ComparisonCompetitor> = {
  calendly: {
    slug: "calendly",
    name: "Calendly",
    category: "Generic 1-on-1 Meeting Schedulers",
    tagline: "Single-person meeting links vs. Atomic compound floor capacity",
    verdict:
      "Calendly is effective for basic 1-on-1 video calls between knowledge workers, but it completely breaks in clinics, salons, and physical practices because it cannot model rooms, medical devices, or staff sanitization buffers simultaneously.",
    marketShareAngle: "Calendly books a person. QUE coordinates the person, the room, and the equipment in one atomic transaction.",
    pricingSummary: "Calendly charges $12-$20/user/month for team features. QUE offers a flat sovereign subscription with 0% booking fees.",
    matrix: [
      {
        feature: "3-Way Compound Capacity (Staff ∩ Room ∩ Machine)",
        que: "✅ Native Atomic Join",
        competitor: "❌ Single Person Only",
        importance: "critical",
        note: "Prevents physical room and laser collisions permanently",
      },
      {
        feature: "Pre-Authorized Stripe Card Holds",
        que: "✅ Native Zero-Friction",
        competitor: "⚠️ Stripe Add-on (Charge Only)",
        importance: "critical",
        note: "Holds funds without charging full balance upfront",
      },
      {
        feature: "Sanitization & Clean-Down Buffers",
        que: "✅ Dynamic per Service",
        competitor: "⚠️ Static Meeting Buffer",
        importance: "high",
        note: "Automatically blocks room for sanitization between procedures",
      },
      {
        feature: "Model Context Protocol (MCP) AI Tooling",
        que: "✅ Native Built-in Server",
        competitor: "❌ None",
        importance: "high",
        note: "Allows AI agents to safely check capacity and schedule",
      },
      {
        feature: "White-Label Brand Storefront (Visual CMS)",
        que: "✅ Sub-300KB SSR CMS",
        competitor: "❌ Calendly Branded URL",
        importance: "high",
        note: "Custom domain C2 lifecycle with zero vendor iframe jank",
      },
      {
        feature: "Role-Gated Staff Portals (Shield Payroll)",
        que: "✅ Owner / Staff / Reception",
        competitor: "❌ Team Admin Only",
        importance: "high",
        note: "Staff view their chairs; gross financials stay strictly locked",
      },
      {
        feature: "Self-Hosting / Data Sovereignty",
        que: "✅ Blue-Green Docker",
        competitor: "❌ Closed Multi-Tenant SaaS",
        importance: "standard",
        note: "Postgres RLS with automated WAL gap tracking",
      },
    ],
    prosQue: [
      "Atomic 3-way resource constraint eliminates double-booked rooms",
      "Stripe pre-auth card holds cut no-shows by up to 85%",
      "Native MCP server connects directly to local AI agents",
      "Editorial visual builder on your own sovereign domain",
      "Direct carrier SMS notifications without third-party markup",
    ],
    consCompetitor: [
      "Cannot reserve equipment or rooms alongside staff",
      "Traps clients on Calendly-branded domain links",
      "Requires complex Zapier workarounds for deposits and forms",
      "No role-gated floor view for clinical receptionists",
    ],
    whenToChooseCompetitor:
      "Choose Calendly if you only need a quick zoom link for remote 1-on-1 sales calls with zero physical equipment, no rooms, and no clinical intake requirements.",
    faq: [
      {
        question: "Why does Calendly fail for multi-doctor clinics?",
        answer:
          "Calendly only checks whether an individual practitioner is free on Google Calendar. If two doctors schedule procedures requiring the same laser console or ultrasound room at 2 PM, Calendly allows both bookings, causing embarrassing hallway collisions and patient delays. QUE calculates availability across staff, room, and equipment simultaneously.",
      },
      {
        question: "Can I migrate from Calendly to QUE without losing my calendar sync?",
        answer:
          "Yes. QUE features two-way instant synchronization with Google Calendar, Apple Calendar, and Microsoft Outlook. Your existing external calendar events immediately block availability inside QUE.",
      },
      {
        question: "How does QUE handle no-show deposits compared to Calendly?",
        answer:
          "Calendly requires charging the full payment immediately through an integration. QUE supports tokenized card holds via Stripe, pre-authorizing client cards without charging them upfront, and charging only if the client violates your 24-hour cancellation terms.",
      },
    ],
  },
  "cal-com": {
    slug: "cal-com",
    name: "Cal.com",
    category: "Open-Core Meeting Infrastructure",
    tagline: "Developer calendar infrastructure vs. Complete service floor operations",
    verdict:
      "Cal.com is exceptional developer infrastructure for remote software teams, but QUE is engineered specifically for physical service operations—delivering out-of-the-box clinical intake, physical room/machine locking, and role-governed floor views without custom code.",
    marketShareAngle: "Cal.com built developer meeting infrastructure. QUE built the operating system for time-based physical businesses.",
    pricingSummary: "Cal.com charges $15/user/month for teams. QUE provides a complete multi-tenant visual CMS and floor scheduler at a flat rate.",
    matrix: [
      {
        feature: "Physical Floor Operations & Reception Workline",
        que: "✅ Now / Next / At-Risk View",
        competitor: "❌ Meeting List Only",
        importance: "critical",
        note: "Live floor coordination for reception desks and practitioners",
      },
      {
        feature: "3-Way Multi-Resource Locking",
        que: "✅ Native Compound Constraints",
        competitor: "❌ Complex API Hacks",
        importance: "critical",
        note: "Atomic staff + room + device availability evaluation",
      },
      {
        feature: "Digital Medical Intake & Waiver Forms",
        que: "✅ Gated Prior to Confirmation",
        competitor: "⚠️ Basic Form Questions",
        importance: "high",
        note: "Signed waivers and clinical history attached to appointment record",
      },
      {
        feature: "Native Model Context Protocol (MCP) Server",
        que: "✅ Built-in Zero-Config",
        competitor: "⚠️ API / Webhook Layer Only",
        importance: "high",
        note: "Allows local LLMs to query capacity and schedule securely",
      },
      {
        feature: "Multi-Tenant RLS & Sub-Second PITR",
        que: "✅ 100% Table RLS Coverage",
        competitor: "⚠️ Application-level isolation",
        importance: "standard",
        note: "Enterprise disaster recovery and automated WAL gap tracking",
      },
      {
        feature: "Visual Document CMS (Sub-300KB SSR)",
        que: "✅ Built-in Governed Builder",
        competitor: "❌ Routing Forms Only",
        importance: "high",
        note: "Publish custom booking storefronts and blogs on own domain",
      },
    ],
    prosQue: [
      "Zero-code setup for physical clinics, medspas, and salons",
      "Atomic staff ∩ room ∩ machine constraint solver",
      "Pre-built reception floor views with live status tracking",
      "Native MCP server for agentic AI scheduling",
      "Integrated visual CMS for high-converting landing pages",
    ],
    consCompetitor: [
      "Requires heavy engineering to adapt to physical clinics",
      "No native concept of treatment rooms or shared laser consoles",
      "Lacks clinical intake waivers and sanitization buffers",
      "Floor staff can see administrative data without custom ACLs",
    ],
    whenToChooseCompetitor:
      "Choose Cal.com if you are building an engineering-first SaaS product that needs embedded developer meeting links inside an existing application stack.",
    faq: [
      {
        question: "Is QUE open source like Cal.com?",
        answer:
          "QUE provides self-hosted blue-green Docker deployments with complete data sovereignty and PostgreSQL Row-Level Security, giving you 100% data ownership while providing enterprise physical floor management out of the box.",
      },
      {
        question: "How does QUE's Model Context Protocol (MCP) server work?",
        answer:
          "QUE includes a native MCP server that exposes tools like check_capacity and create_booking directly to Claude, ChatGPT, or local LLM agents, allowing AI assistants to act as autonomous personal receptionists without secret leakage.",
      },
    ],
  },
  acuity: {
    slug: "acuity",
    name: "Acuity Scheduling",
    category: "Legacy Small Business Schedulers",
    tagline: "Legacy Squarespace subsidiary vs. Sub-400ms high-speed Cloud CMS",
    verdict:
      "Acuity Scheduling is a legacy platform burdened by outdated desktop UI, sluggish mobile client loading, and Squarespace ecosystem lock-in. QUE delivers sub-second mobile bookings, sanitization buffer management, and complete visual freedom on your own domain.",
    marketShareAngle: "Escape legacy Squarespace bloat with a modern, high-speed appointment CMS engineered for physical practices.",
    pricingSummary: "Acuity ranges from $20 to $61/month with strict tier limitations. QUE provides enterprise features on a transparent flat model.",
    matrix: [
      {
        feature: "Mobile Booking Speed & Latency",
        que: "⚡ Sub-400ms Native SSR",
        competitor: "🐢 2.5s+ Legacy iFrame Load",
        importance: "critical",
        note: "Eliminates mobile checkout bounce rate",
      },
      {
        feature: "3-Way Machine & Room Collision Prevention",
        que: "✅ Atomic Compound Check",
        competitor: "⚠️ Basic Room Add-on",
        importance: "critical",
        note: "Acuity cannot check equipment availability concurrently",
      },
      {
        feature: "Custom Domain Sovereignty",
        que: "✅ Direct C2 Gated Domain",
        competitor: "⚠️ Squarespace Hosted Subdomain",
        importance: "high",
        note: "Zero third-party branding or forced platform headers",
      },
      {
        feature: "AI Citability & MCP Integration",
        que: "✅ Native MCP Server",
        competitor: "❌ None",
        importance: "high",
        note: "Autonomous scheduling assistance via AI agents",
      },
      {
        feature: "Zero Marketplace Fee Guarantee",
        que: "✅ 0% Marketplace Cut",
        competitor: "✅ 0% (Closed SaaS)",
        importance: "standard",
        note: "Both charge 0% marketplace commission",
      },
    ],
    prosQue: [
      "Sub-second mobile booking flow without third-party iframe friction",
      "True multi-resource availability (Doctor + Consult Room + Laser)",
      "Automated sanitization buffers between intensive procedures",
      "Sovereign data hosting with sub-second PITR",
      "Modern editorial visual CMS built into the booking engine",
    ],
    consCompetitor: [
      "Sluggish legacy UI that causes mobile drop-offs",
      "Tightly coupled to Squarespace's billing and account system",
      "Limited physical equipment constraint logic",
      "No developer SDK or Model Context Protocol tooling",
    ],
    whenToChooseCompetitor:
      "Choose Acuity if you are already deeply entrenched in the Squarespace website ecosystem and don't require high-speed mobile checkouts or multi-resource room constraints.",
    faq: [
      {
        question: "Why do clients drop off during Acuity checkout?",
        answer:
          "Acuity relies on legacy iframes and multi-step forms that can take over 2.5 seconds to render on mobile devices. QUE's booking surface is server-rendered in under 400ms, providing instant tap response that increases mobile conversion by up to 34%.",
      },
      {
        question: "Does QUE integrate with Stripe like Acuity?",
        answer:
          "Yes. QUE connects directly to your Stripe account, supporting full payments, percentage deposits, and tokenized card pre-authorizations with zero platform markups.",
      },
    ],
  },
  fresha: {
    slug: "fresha",
    name: "Fresha",
    category: "Salon & Spa Marketplace Aggregators",
    tagline: "20% marketplace middleman tax vs. 100% sovereign client relationships",
    verdict:
      "Fresha advertises 'free' salon software, but charges a predatory 20% commission on any client finding you through their app and cross-sells rival salons next door. QUE is a 100% sovereign appointment platform with 0% commissions, direct Stripe payouts, and complete client privacy.",
    marketShareAngle: "Your salon. Your clients. Stop paying a 20% marketplace tax on appointments you earned.",
    pricingSummary: "Fresha takes 20% on new client bookings plus payment fees. QUE charges a flat predictable SaaS subscription with 0% commission.",
    matrix: [
      {
        feature: "Marketplace Commission Tax",
        que: "💰 0% Always (Flat SaaS)",
        competitor: "💸 20% on New Client Bookings",
        importance: "critical",
        note: "Fresha takes 1/5th of your service fee on discovered clients",
      },
      {
        feature: "Client Privacy & Rival Cross-Promotion",
        que: "🔒 100% Private (No Competitors)",
        competitor: "❌ Promotes Rival Salons Nearby",
        importance: "critical",
        note: "Fresha consumer app recommends neighboring salons to your clients",
      },
      {
        feature: "Direct Payment Processor Choice",
        que: "✅ Connect Your Own Stripe",
        competitor: "❌ Forced Fresha Pay Monopoly",
        importance: "high",
        note: "Payouts arrive directly in your bank with your merchant terms",
      },
      {
        feature: "Carrier-Direct Telephony",
        que: "✅ Direct Unbranded SMS",
        competitor: "⚠️ Fresha Branded Marketing SMS",
        importance: "high",
        note: "Clients see your salon brand, not a third-party app logo",
      },
      {
        feature: "Custom Domain Storefront",
        que: "✅ Fully Brand-Governed CMS",
        competitor: "❌ Fresha Directory Listing Only",
        importance: "high",
        note: "You own the SEO equity on your own custom domain",
      },
    ],
    prosQue: [
      "Keep 100% of your earnings with zero marketplace commissions",
      "Clients are never shown competing salons or aesthetic clinics",
      "Direct Stripe connection with transparent transaction fees",
      "Custom domain booking site that builds your salon's Google ranking",
      "Automated card holds cut missed appointments without awkward phone tag",
    ],
    consCompetitor: [
      "Takes a 20% commission on first-time client bookings",
      "Forces you onto Fresha Pay with non-negotiable processing fees",
      "Actively markets competing salons to your existing client base",
      "You don't own your web domain or search engine topical authority",
    ],
    whenToChooseCompetitor:
      "Choose Fresha only if you are brand new with zero clients, zero marketing budget, and are willing to pay 20% of your revenue to acquire walk-in appointments from an aggregator directory.",
    faq: [
      {
        question: "How much does Fresha really cost a busy salon?",
        answer:
          "While Fresha markets itself as free, their 20% fee on new client bookings means a salon doing $10,000/month in new bookings pays $2,000 every single month to Fresha. With QUE, you pay a flat predictable software subscription and keep 100% of your hard-earned client revenue.",
      },
      {
        question: "Will my clients have to download an app to book on QUE?",
        answer:
          "Never. Clients book in 45 seconds from any phone or browser directly on your website or Instagram link without creating app accounts or being shown competing businesses.",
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
