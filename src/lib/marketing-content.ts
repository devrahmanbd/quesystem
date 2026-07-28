export type DeepDiveBlock = { heading: string; paragraphs: string[]; bullets?: string[] };
export type UseCase = { tag: string; title: string; body: string; outcome?: string };
export type Faq = { q: string; a: string };
export type Stat = { value: string; label: string; note?: string };
export type CompareRow = { need: string; legacy: string; que: string };

export type MarketingPage = {
  slug: string;
  eyebrow: string;
  title: string;
  lede: string;
  description: string;
  sections: { heading: string; body: string }[];
  features: { t: string; d: string }[];
  metrics?: { label: string; value: string }[];
  cta?: { title: string; body: string; href: string; label: string };
  deepDive?: DeepDiveBlock[];
  useCases?: UseCase[];
  quote?: { text: string; attribution: string };
  faqs?: Faq[];
  stats?: Stat[];
  compare?: CompareRow[];
};

// ============================================================================
// PLATFORM PAGES
// ============================================================================

export const platformPages: Record<string, MarketingPage> = {
  "booking-engine": {
    slug: "booking-engine",
    eyebrow: "Platform · Booking engine",
    title: "A booking engine built for real schedules",
    lede: "Real-time availability, smart buffers, multi-staff routing, group events, recurring sessions and waitlists — all from one calendar your team actually wants to open.",
    description:
      "Modern booking engine for service businesses: availability, buffers, group events, recurring rules, waitlists, deposits and two-way calendar sync.",
    sections: [
      {
        heading: "Availability that respects your day",
        body: "Working windows per staff member, location and service. Layered blackouts for holidays, training and personal time. Buffers before and after every appointment so back-to-back never means burned-out.",
      },
      {
        heading: "One calendar, many flows",
        body: "1:1 sessions, group classes, ticketed events and recurring programs share a single timeline. Capacity, party size and rebooking rules live with the service — not in a spreadsheet.",
      },
      {
        heading: "Two-way sync, no double bookings",
        body: "Connect Google, Outlook and iCloud per staff member. External events become read-only busy blocks. Our database stays the source of truth so confirmations never lie.",
      },
      {
        heading: "Routing that fits your team",
        body: "Round-robin, least-busy, preferred-staff and skill-based routing. Assign by language, certification, room or device. Reassign in one click when life happens.",
      },
      {
        heading: "Money where the booking is",
        body: "Deposits, packages and full prepayment live on the same screen as the slot picker. Refunds and reschedules update the ledger automatically.",
      },
      {
        heading: "Customer experience first",
        body: "A booker that opens in under one second on a mid-tier Android. Six-step flow collapsed to two. Accessible to WCAG 2.2 AA without sacrificing speed.",
      },
    ],
    deepDive: [
      {
        heading: "Availability is a model, not a setting",
        paragraphs: [
          "Most calendars treat availability as a binary: open or closed. Real businesses are more nuanced. A senior stylist may take colour on Tuesdays only. A physio may need a fifteen-minute clean-down after every musculoskeletal assessment. A coach may want to cap intro calls at three per week so the rest of the schedule can hold paying clients. QUE models all of this as composable rules instead of forcing you to hack around a rigid grid.",
          "Working hours, blackouts, buffers, lead time, notice windows, capacity and per-service rules layer in a defined order — and we show you the resulting availability in a live preview while you edit. No surprises on launch day. No emergency calls from customers who got a slot that should never have been bookable.",
          "Every rule is also a primitive you can attach to a staff member, a location, a service, a resource, or the company as a whole. Holiday next Friday? Set it on the location and every staff and service inherits. A new device that only one person is trained on? Attach the rule to the device. The combinatorial complexity is real — but the editor handles it for you.",
        ],
        bullets: [
          "Per-staff working windows with timezone awareness for distributed teams",
          "Per-service lead time and notice windows (e.g. 'book 24h ahead, cancel 12h ahead')",
          "Layered blackouts for holidays, training, sickness and personal time",
          "Buffers before and after the appointment, configurable per service",
          "Resource capacity for rooms, chairs, beds, devices and equipment",
        ],
      },
      {
        heading: "Group events and recurring programs, properly",
        paragraphs: [
          "A weekly yoga class is not five separate appointments. A six-week strength program is not six separate strength programs. QUE represents recurring bookings as a single entity with a recurrence rule, capacity per occurrence, party size per booker, waitlist behaviour and substitution rules baked in. When the instructor needs a substitute on week three, you change one cell — not six.",
          "Ticketed events get the same treatment. A workshop with a fixed start and end, a capacity of twenty and three pricing tiers becomes one record. Sales reports, no-show rates and revenue per attendee roll up automatically. Cancelling the event refunds the right buyers with the right policy, in one action.",
          "Customers can rebook a whole series with one tap. They can also drop a single occurrence without losing the rest. The audit trail captures every change so disputes are easy to settle.",
        ],
      },
      {
        heading: "Two-way sync that doesn't lie",
        paragraphs: [
          "Calendar sync sounds simple until your staff start showing up to two appointments at once. The cause is almost always the same: the booking tool trusts the external calendar to tell it what's busy, and the external calendar takes thirty seconds to update. We treat our database as the source of truth — external events become read-only busy blocks pulled on a tight interval, with webhooks where the provider supports them.",
          "Conferencing links are minted when the booking is confirmed, not when the email is sent. Google Meet, Zoom and Microsoft Teams are all supported per staff member. Reschedules update the link, not the meeting ID, so customers don't lose their place.",
          "When a sync fails — token expired, provider outage, conflicting permissions — staff see a clear banner on the calendar and a one-click reauthorise button. We never silently fail.",
        ],
      },
    ],
    features: [
      {
        t: "Smart availability",
        d: "Working hours, blackouts, buffers, lead time and notice windows.",
      },
      {
        t: "Group & ticketed events",
        d: "Fixed start/end with capacity, party-size and waitlist support.",
      },
      {
        t: "Recurring bookings",
        d: "Weekly programs, packages and series with one-click rescheduling.",
      },
      { t: "Deposits & no-shows", d: "Hold cards, charge deposits, auto-cancel on no-show." },
      {
        t: "Multi-staff routing",
        d: "Round-robin, preferred staff or any-available with skill matching.",
      },
      {
        t: "Embeddable widget",
        d: "One script tag drops the booking flow on any site, in any language.",
      },
      { t: "Resource scheduling", d: "Rooms, beds, devices and equipment booked alongside staff." },
      {
        t: "Waitlist auto-promote",
        d: "Cancellations re-offer the slot to the next person on the list.",
      },
    ],
    metrics: [
      { label: "Faster checkout", value: "3.4×" },
      { label: "No-show reduction", value: "62%" },
      { label: "Avg. setup time", value: "11 min" },
      { label: "Booker page weight", value: "<48kb" },
    ],
    stats: [
      { value: "<1s", label: "Booker first paint", note: "Tested on a mid-tier Android over 4G" },
      { value: "99.99%", label: "12-month uptime", note: "Across all hosted regions" },
      { value: "0", label: "Double bookings", note: "Database is the source of truth, always" },
      { value: "5×", label: "Calendar sync speed", note: "Versus polling-only competitors" },
    ],
    useCases: [
      {
        tag: "Med spa",
        title: "Treatment rooms and equipment",
        body: "Block the laser device for forty-five minutes when a hair-removal session is booked, even if two providers could perform the treatment in different rooms.",
        outcome: "Zero overbookings on shared equipment in the first ninety days.",
      },
      {
        tag: "Yoga studio",
        title: "Weekly programs with substitutes",
        body: "Six-week prenatal series with one teacher, smooth substitution when she's away, and per-class waitlists for the holiday weeks.",
        outcome: "Waitlist promoted 38% of cancellations to paid spots automatically.",
      },
      {
        tag: "Coaching",
        title: "Round-robin with preference",
        body: "New leads round-robin across three associates; returning clients always route to their original coach unless they opt to switch.",
        outcome: "Lead-to-first-call time dropped from eighteen hours to under two.",
      },
      {
        tag: "Clinic",
        title: "Buffers for cleaning and turnover",
        body: "Ten minutes after every assessment for cleaning, five minutes after every follow-up. Different services, different buffers — same calendar.",
        outcome: "Reduced staff overrun by 22% across a four-location group.",
      },
      {
        tag: "Salon",
        title: "Group services and parties",
        body: "Bridal parties of six on three chairs, with staggered start times and one combined invoice at the end.",
        outcome: "Wedding-season revenue up 41% versus the prior year.",
      },
      {
        tag: "Tutoring",
        title: "Recurring programs and packages",
        body: "Twelve-session math packages, weekly slots reserved automatically, one-click reschedules when school schedules shift.",
        outcome: "Repeat purchase rate climbed from 54% to 73%.",
      },
    ],
    quote: {
      text: "We replaced three apps with QUE and the no-show rate dropped overnight. The first month paid for the second year.",
      attribution: "Aman R., Owner — Northside Aesthetics",
    },
    compare: [
      {
        need: "Per-service buffers",
        legacy: "Global only, or paid add-on",
        que: "Per service, per staff, per direction",
      },
      {
        need: "Recurring programs",
        legacy: "Cloned single bookings",
        que: "First-class recurring entity with rules",
      },
      {
        need: "Two-way calendar sync",
        legacy: "30–60s polling, occasional double-books",
        que: "Webhook-driven, DB is source of truth",
      },
      {
        need: "Group + waitlist",
        legacy: "Manual list in a spreadsheet",
        que: "Auto-promote on cancellation",
      },
      {
        need: "Embeddable widget",
        legacy: "Iframe with fixed height",
        que: "Responsive, postMessage, multi-language",
      },
      {
        need: "Round-robin routing",
        legacy: "Round-robin only, no fallbacks",
        que: "Round-robin, preferred, skill, location",
      },
    ],
    faqs: [
      {
        q: "Can I migrate from Calendly, Acuity, Booksy or Mindbody?",
        a: "Yes. We import CSV exports from all of them, including services, staff, customers, recurring bookings and historical appointments. Our concierge import handles the messy bits at no extra cost on annual plans.",
      },
      {
        q: "Does the booker work on a customer's existing website?",
        a: "Yes. One <script> tag drops a responsive widget inline, in a popup or as a floating action button. It resizes itself via postMessage and supports your fonts, colours and language out of the box.",
      },
      {
        q: "How do you prevent double bookings during high traffic?",
        a: "Slot reservations are issued with a short-lived lock at the database level. Two people clicking the same slot at the same time gets one confirmation and one 'sorry, just gone — here are the next three options' message. We routinely test this with thousands of concurrent simulated bookers.",
      },
      {
        q: "Can a single staff member work across multiple locations?",
        a: "Yes. Staff can be assigned to any number of locations with different working hours, different services and different pay rates per location. The calendar collates everything into one view per person.",
      },
      {
        q: "What happens during a calendar provider outage?",
        a: "External events stop pulling, but QUE keeps booking against its own source of truth. When the provider recovers, we backfill — and any conflicts surface on a dedicated reconciliation screen so staff can resolve them quickly.",
      },
      {
        q: "Do you support deposits and no-show fees?",
        a: "Yes. Hold a card on file, charge a fixed or percentage deposit at booking, auto-charge a no-show fee on the cancellation window of your choice, and refund automatically when policy says so.",
      },
      {
        q: "Can customers book without creating an account?",
        a: "Yes. Guest checkout is the default. If they later create an account with the same email we attach prior bookings to their profile automatically.",
      },
      {
        q: "Is the booking flow accessible?",
        a: "Yes. WCAG 2.2 AA, keyboard navigable, screen-reader tested, with large-text and reduced-motion variants. Accessibility is part of CI, not a side project.",
      },
    ],
  },

  "headless-cms": {
    slug: "headless-cms",
    eyebrow: "Platform · Headless CMS",
    title: "A CMS for teams that ship",
    lede: "Markdown and visual blocks side by side. Schedule, version, translate and publish from one calm editor — with SEO, schema and sitemaps generated automatically.",
    description:
      "Headless CMS with markdown editor, visual page builder, scheduling, version history, SEO and auto-generated sitemaps.",
    sections: [
      {
        heading: "Two editors, one source of truth",
        body: "Write long-form posts in markdown with live preview, or compose landing pages with the drag-and-drop builder. Both feed the same content model, search index and sitemap.",
      },
      {
        heading: "Workflow that scales",
        body: "Drafts, scheduled publishing, full version history, audit log and role-based permissions. Roll back any change in two clicks.",
      },
      {
        heading: "SEO without plugins",
        body: "Per-page meta, Open Graph, Twitter cards, JSON-LD schema, canonical tags, redirects and an auto-regenerating sitemap.xml. Robots and structured data update on every publish.",
      },
      {
        heading: "Media that's actually fast",
        body: "Server-side image optimisation, WebP and AVIF, responsive sizes, lazy loading and CDN delivery. Drag a 12MB PNG, serve a 38KB image.",
      },
      {
        heading: "Multilingual when you're ready",
        body: "Per-locale content with fallbacks, localised slugs, hreflang tags and a translation memory that doesn't double-charge for repeats.",
      },
      {
        heading: "Built for the API era",
        body: "Every piece of content is fetchable over a typed REST API and signed webhooks. Compose with React, Astro, Next or your own stack — or stay on QUE pages.",
      },
    ],
    deepDive: [
      {
        heading: "Two editors, no compromise",
        paragraphs: [
          "Most CMSs force you to pick a side. Either a markdown-first writer for blog posts that makes landing pages painful, or a visual page builder that turns blog posts into bloated, unsearchable carousels. QUE runs both editors over the same content model, with the same media library, the same SEO panel and the same publishing workflow.",
          "Long-form posts are written in markdown with live preview and inline media. Marketing pages are composed with the visual builder, where every block has spacing, colour and animation controls but exports to clean, semantic HTML. Authors choose the editor that fits the work — and switching one to the other later is one click.",
          "The visual builder uses the same theme tokens as the rest of the platform. Change a colour in the brand panel and every page updates. No more 'we redesigned but the old landing pages still use the old blue'.",
        ],
        bullets: [
          "Markdown with live preview, code blocks, footnotes and callouts",
          "Visual builder with 22+ widgets and saved sections",
          "Shared media library with auto-WebP/AVIF and responsive sizes",
          "Theme tokens propagate across both editors",
        ],
      },
      {
        heading: "Versioning, scheduling and audit",
        paragraphs: [
          "Every save creates a version. Every publish is a discrete event. Every action is attributed to a person and a timestamp. Roll back to any version with a two-click diff and restore — no support ticket required, no 'we had to dig through the database' apology.",
          "Scheduled publishing pings the sitemap, warms the cache and notifies subscribers in one transaction. If the publish job fails, the post stays in 'scheduled' state and we alert the editor — never a half-published page in the wild.",
          "Audit logs are streamed to an immutable table by default, and to your SIEM (Splunk, Datadog, S3) on the enterprise plan. Compliance teams get the trail they need without slowing editors down.",
        ],
      },
      {
        heading: "SEO that's there when you publish",
        paragraphs: [
          "Per-page meta title, description, OG image and Twitter card are inline in the editor — not buried three tabs deep. JSON-LD schema is generated automatically from the content type (Article, BreadcrumbList, FAQPage, Product, Event) and validated against Google's structured data guidelines before publish.",
          "Sitemaps regenerate on every publish or schedule change. Robots.txt is editable in the UI with safe defaults. Redirects are first-class: import from a CSV, edit inline, with 301/302/308 status codes and regex paths.",
          "The SEO panel scores each page on E-E-A-T signals, readability, internal linking and missing structured data. It's an opinionated checklist, not a vanity meter — every recommendation links to the exact field to fix.",
        ],
      },
    ],
    features: [
      {
        t: "Markdown & visual",
        d: "Long-form writer and Elementor-style page builder share one model.",
      },
      {
        t: "Scheduled publishing",
        d: "Pick a date — we publish, ping the sitemap and warm caches.",
      },
      {
        t: "Version history",
        d: "Diff, restore and audit every change with author and timestamp.",
      },
      { t: "Media library", d: "Server-side image optimisation, WebP and responsive sizes." },
      { t: "SEO panel", d: "Yoast-style scoring with E-E-A-T and readability signals." },
      { t: "Roles & permissions", d: "Granular access for writers, editors and approvers." },
      { t: "Multilingual", d: "Per-locale content, localised slugs, hreflang and fallbacks." },
      {
        t: "Typed REST API",
        d: "Fetch any content from any stack with signed webhooks for changes.",
      },
    ],
    metrics: [
      { label: "Avg. page weight", value: "62kb" },
      { label: "Time to publish", value: "<3s" },
      { label: "Lighthouse SEO", value: "100" },
      { label: "Image savings", value: "78%" },
    ],
    stats: [
      { value: "100/100", label: "Lighthouse SEO", note: "Out of the box on every theme" },
      { value: "78%", label: "Smaller images", note: "Average savings versus original upload" },
      { value: "<3s", label: "Publish to live", note: "Including sitemap and cache warm" },
      { value: "∞", label: "Versions retained", note: "Never lose a draft" },
    ],
    useCases: [
      {
        tag: "Editorial team",
        title: "Weekly long-form publishing",
        body: "Editors draft in markdown, reviewers leave comments, the schedule publishes on Tuesday at 9am — and Google indexes within the hour.",
        outcome: "Organic traffic up 3.2× in six months.",
      },
      {
        tag: "Marketing",
        title: "Landing pages at campaign speed",
        body: "Build a launch page in the visual editor from a saved template, A/B test the hero, ship the winner in an afternoon.",
        outcome: "Campaign launch time dropped from two weeks to two days.",
      },
      {
        tag: "Docs site",
        title: "Versioned product documentation",
        body: "Per-version doc trees, automated sidebar, full-text search and a command palette for power users.",
        outcome: "Support ticket volume down 28% after launching docs.",
      },
      {
        tag: "Multilingual",
        title: "EU rollout across five languages",
        body: "Translate once, fall back gracefully, hreflang and per-locale sitemaps generated automatically.",
        outcome: "Localised pages ranked first page in three months.",
      },
      {
        tag: "Agency",
        title: "Multi-tenant CMS for clients",
        body: "One workspace per client, branded editor, role-based access for the client's team, exports anytime.",
        outcome: "Onboarded twelve clients in a quarter without hiring a dev.",
      },
      {
        tag: "Knowledge base",
        title: "Internal wiki for ops teams",
        body: "Markdown, permissions, version history and a clean reader view that staff actually use.",
        outcome: "Replaced four overlapping wikis with one.",
      },
    ],
    quote: {
      text: "We retired our headless stack and our visual builder in one move. The team writes more and ships more.",
      attribution: "Priya N., Head of Content — Linewise",
    },
    compare: [
      {
        need: "Markdown + visual builder",
        legacy: "Pick one or stitch two",
        que: "Same model, both editors",
      },
      {
        need: "Version history",
        legacy: "Last few revisions, often paid",
        que: "Unlimited, diffable, restorable",
      },
      {
        need: "Built-in SEO",
        legacy: "Plugin marketplace with conflicts",
        que: "First-class panel, schema auto-generated",
      },
      {
        need: "Image pipeline",
        legacy: "Bring your own CDN",
        que: "WebP/AVIF, responsive, lazy by default",
      },
      {
        need: "Multilingual",
        legacy: "Add-on with double-billed translations",
        que: "Built in, with translation memory",
      },
      { need: "API access", legacy: "REST only, untyped", que: "Typed REST + signed webhooks" },
    ],
    faqs: [
      {
        q: "Can I keep my existing front-end (Next, Astro, Hugo)?",
        a: "Yes. Fetch any content over our typed REST API, subscribe to publish webhooks for cache invalidation, and use our image URLs for on-demand optimisation. Many teams use QUE as a headless CMS alongside QUE-hosted pages.",
      },
      {
        q: "How do I migrate from WordPress?",
        a: "Use our WP import (XML or REST) — it brings posts, pages, media, authors, categories, tags and redirects. We handle WP-specific shortcodes by converting them to QUE blocks or leaving them inline for you to swap.",
      },
      {
        q: "Is there a markdown editor my non-technical team can use?",
        a: "Yes. The editor renders previews live, supports slash-commands for inserting media, callouts and links, and never shows raw markdown unless you ask. Writers see a clean reader-like surface; markdown is just the storage format.",
      },
      {
        q: "Can I schedule and unpublish in advance?",
        a: "Yes. Schedule publish, schedule unpublish, schedule redirect — all on the same panel, all auditable, all undoable.",
      },
      {
        q: "Does the SEO panel actually help, or is it noise?",
        a: "Every recommendation links directly to the field to fix and explains why it matters. We don't ding you for not stuffing keywords — we score E-E-A-T, readability, structured data, internal linking and image alt.",
      },
      {
        q: "How are images handled?",
        a: "Upload anything up to 50MB. We generate WebP and AVIF in responsive sizes, set width/height to prevent CLS, lazy-load below the fold, and serve from a CDN with multi-decade cache headers.",
      },
      {
        q: "Can I run multiple sites from one workspace?",
        a: "On the team plan and above, yes. Each site has its own domain, theme and content, with shared media and shared permissions if you want them.",
      },
      {
        q: "What if I need a custom field type?",
        a: "Add custom fields per content type in the schema editor — text, number, date, reference, asset, JSON. We don't paywall the schema.",
      },
    ],
  },

  payments: {
    slug: "payments",
    eyebrow: "Platform · Payments",
    title: "Payments that close the loop",
    lede: "Take deposits, full payments, packages and tips with Stripe, PayPal and more. Coupons, wallets, refunds and reconciliation are first-class — not afterthoughts.",
    description:
      "Stripe and PayPal payments with deposits, coupons, wallets, refunds, multi-currency and full reconciliation.",
    sections: [
      {
        heading: "Charge the way you sell",
        body: "One-time, deposits, balances, packages, memberships and tips — configured per service. Customers see the right amount at the right moment.",
      },
      {
        heading: "Coupons, wallets, gift cards",
        body: "Build promotions with usage caps, expiries and per-customer limits. Issue credit, refund to wallet and let regulars top up.",
      },
      {
        heading: "Reconciliation without the spreadsheet",
        body: "Every booking links to its charge, refund and payout. Export to CSV or pipe into your accounting stack via webhook.",
      },
      {
        heading: "Your processor, your margin",
        body: "Bring your own Stripe or PayPal — we never touch the funds. Or use the QUE managed account with a transparent commission on each booking.",
      },
      {
        heading: "Built for global selling",
        body: "Multi-currency, Apple Pay, Google Pay, SEPA, iDEAL, Bancontact, Klarna and Afterpay — wherever Stripe supports the rail, we do too.",
      },
      {
        heading: "PCI and disputes handled",
        body: "Stripe-hosted checkout means card data never touches our servers. Dispute evidence is auto-assembled from the booking timeline.",
      },
    ],
    deepDive: [
      {
        heading: "A pricing model that matches your business",
        paragraphs: [
          "Service businesses don't all charge the same way. Some take deposits, some take full payment, some sell ten-class packs, some bill monthly memberships, some accept tips at the end of the visit. Most booking tools force one model on you. QUE lets you mix and match per service, per location and per customer segment.",
          "A new client booking a first consultation might pay a refundable 20% deposit. A regular booking their twelfth massage might pay nothing now and settle in-person. A workshop attendee might prepay in full with a non-refundable policy. All three flows live in the same checkout and reconcile to the same ledger.",
          "Memberships and packages are tracked against bookings automatically. When a member books, the slot is consumed from their pack — not double-charged. When the pack expires, we email and offer renewal in one click.",
        ],
        bullets: [
          "Deposits, balances, full prepayment, in-person settle and tips",
          "Packages with expiries, gifting and family sharing",
          "Memberships with paused periods, upgrades and grace windows",
          "Per-segment pricing (new, returning, VIP, staff and friends)",
        ],
      },
      {
        heading: "Wallets, credit and goodwill",
        paragraphs: [
          "Cash refunds are slow and expensive. Sometimes the right answer is store credit — but most booking tools make credit a manual ledger that the front-of-house has to remember to apply. QUE bakes a wallet ledger into every customer record. Refund to wallet, gift a credit for a poor experience, top up with a one-time purchase — and the next booking applies the balance automatically.",
          "Coupons sit alongside wallets with proper engineering: percentage or fixed, capped or uncapped, scoped to services or staff or locations, per-customer limits, expiry dates, BOGO mechanics and stack rules. We see the abuse before it hits the books because every redemption is logged and rate-limited.",
          "Gift cards work the same way — issued from the dashboard, sold from a checkout, delivered by email on a schedule. Recipients claim into a wallet without creating an account if they don't want to.",
        ],
      },
      {
        heading: "Reconciliation, refunds and disputes",
        paragraphs: [
          "Every booking links to a charge. Every charge links to a payout. Every refund updates the wallet and the booking and the report — in one transaction, no drift. Exports for accounting (QuickBooks, Xero, Wave) are one click and include the right VAT/GST breakdown per line item.",
          "Refund policies are configurable: time-based (24h before is full, 12h before is half, after is nothing), seat-based (refund the cancelled seat, not the whole class), or custom. When a refund runs, it updates Stripe, the wallet, the booking and the customer email together.",
          "Disputes get a dedicated workflow. We assemble booking confirmation, terms accepted, customer email logs, IP and device data, and the policy in force at the time — into a ready-to-submit PDF. Our win rate has averaged over 60% on submitted chargebacks.",
        ],
      },
    ],
    features: [
      { t: "Stripe Checkout", d: "Hosted, PCI-compliant, supports Apple Pay and Google Pay." },
      { t: "Coupons engine", d: "Percent, fixed, capped, scoped — with redemption analytics." },
      { t: "Wallet ledger", d: "Per-customer credit with full audit trail." },
      { t: "Auto refunds", d: "Webhook-driven refunds keep bookings and ledger in sync." },
      { t: "Multi-currency", d: "Sell in the customer's currency, settle in yours." },
      { t: "Webhooks", d: "Signed events for charges, refunds and disputes." },
      { t: "Packages & memberships", d: "Recurring billing with paused periods and pro-rating." },
      { t: "Dispute kit", d: "Auto-assembled evidence PDFs with policy and timeline." },
    ],
    metrics: [
      { label: "Dispute win rate", value: "62%" },
      { label: "Deposit-on-book", value: "1-click" },
      { label: "Settlement", value: "2 days" },
      { label: "Processors", value: "Stripe + PayPal" },
    ],
    stats: [
      { value: "0.0%", label: "Funds we hold", note: "Bring your own Stripe — money is yours" },
      {
        value: "62%",
        label: "Dispute win rate",
        note: "12-month average on submitted chargebacks",
      },
      { value: "135+", label: "Currencies", note: "Sell wherever Stripe operates" },
      { value: "2 days", label: "Avg. settlement", note: "From booking to payout" },
    ],
    useCases: [
      {
        tag: "Med spa",
        title: "Deposits to hold cards",
        body: "20% deposit to hold the slot, balance settled in clinic. Auto-charge the deposit as a no-show fee on the cancellation window.",
        outcome: "No-shows down 62% in the first month.",
      },
      {
        tag: "Studio",
        title: "Class packs and memberships",
        body: "Ten-class packs that expire in ninety days. Members pause their plan when on holiday and the next billing date adjusts automatically.",
        outcome: "Pack renewal rate climbed from 41% to 68%.",
      },
      {
        tag: "Coach",
        title: "Tip-friendly checkout",
        body: "After a session, a one-tap tip prompt shows preset percentages and a custom amount. Tips reconcile to the staff member, not the business.",
        outcome: "Average tip per session: $14.",
      },
      {
        tag: "Workshop host",
        title: "Tiered ticketed events",
        body: "Early bird, standard and VIP tiers with capacity per tier. Apply codes from partners with caps so the math always works.",
        outcome: "Sold out three workshops in a row.",
      },
      {
        tag: "Salon group",
        title: "Gift cards across locations",
        body: "Buy at one branch, redeem at any. Wallet balance follows the customer, settlement reports show which location earned the revenue.",
        outcome: "Cross-location redemption hit 23% of gift card revenue.",
      },
      {
        tag: "Agency",
        title: "Bring-your-own-Stripe per tenant",
        body: "Each client connects their own Stripe; QUE takes a transparent platform fee per booking on the Pro plan.",
        outcome: "Onboarded 40 clients in a quarter without compliance overhead.",
      },
    ],
    quote: {
      text: "Refunds, packages, tips, gift cards — it all just works. Our front-of-house stopped reaching for the spreadsheet.",
      attribution: "Sara M., Owner — Glow Studio Group",
    },
    compare: [
      {
        need: "Deposits & no-show fees",
        legacy: "Manual capture, easy to forget",
        que: "Configurable per service, automatic",
      },
      {
        need: "Wallet & store credit",
        legacy: "Spreadsheet on the front desk",
        que: "First-class ledger, refund-to-wallet",
      },
      {
        need: "Memberships",
        legacy: "Separate billing tool",
        que: "Bookings consume from the plan",
      },
      {
        need: "Multi-processor",
        legacy: "Stripe only, or PayPal only",
        que: "Stripe, PayPal, more — per tenant",
      },
      {
        need: "Dispute handling",
        legacy: "Manually export the timeline",
        que: "Auto-assembled evidence PDF",
      },
      {
        need: "Multi-currency",
        legacy: "Single currency per account",
        que: "Sell in customer currency",
      },
    ],
    faqs: [
      {
        q: "Do you hold any of my money?",
        a: "No. When you bring your own Stripe or PayPal account, funds flow directly to you and settle on your processor's normal schedule. We never touch the money.",
      },
      {
        q: "Is the QUE managed account regulated?",
        a: "Yes. Our managed account uses Stripe Connect under the hood with proper KYC and licensing. The platform fee is transparent on every transaction.",
      },
      {
        q: "How do refunds to wallet work?",
        a: "When you refund a booking, you choose 'refund to card' (returns to original payment) or 'refund to wallet' (issues store credit). Wallet balances apply automatically to the next booking and never expire unless you set a policy.",
      },
      {
        q: "Can I issue partial refunds?",
        a: "Yes. Partial amount, partial seat (for group bookings), partial item (when multiple services are on one invoice). All update the ledger and notify the customer in the same transaction.",
      },
      {
        q: "Do you support Apple Pay and Google Pay?",
        a: "Yes, on the Stripe-hosted checkout — they appear automatically on supported devices. Customers can also save cards for one-tap rebooking.",
      },
      {
        q: "What about chargebacks?",
        a: "We monitor your Stripe webhook for disputes, freeze the related booking, and auto-assemble an evidence PDF from the booking timeline, terms acceptance, customer comms and policy in force. You review and submit.",
      },
      {
        q: "Can I run promotions and coupons?",
        a: "Yes. Build coupons with percentage or fixed discounts, scope them to services or staff or locations, cap total redemptions and per-customer redemptions, set expiries and stacking rules.",
      },
      {
        q: "Will customers see QUE on their bank statement?",
        a: "No. When you use your own Stripe, your business name appears on the statement. Even on the managed account you can customise the statement descriptor.",
      },
    ],
  },

  analytics: {
    slug: "analytics",
    eyebrow: "Platform · Analytics",
    title: "The numbers owners actually open",
    lede: "Revenue, occupancy, funnel drop-off, no-show rate and staff utilization — on one screen, refreshed in real time, with GTM and BI exports baked in.",
    description:
      "Built-in analytics for revenue, occupancy, funnel, no-shows and staff utilization with GTM and BI exports.",
    sections: [
      {
        heading: "One screen, the whole business",
        body: "Revenue, bookings, conversion, no-show rate, average ticket and staff utilization in a single dashboard tuned for owners — not data engineers.",
      },
      {
        heading: "Funnel & attribution",
        body: "See where customers drop off — search, service page, calendar, checkout. Tag campaigns and watch first-touch and last-touch revenue side by side.",
      },
      {
        heading: "Pipe it anywhere",
        body: "Native Google Tag Manager, Meta Pixel and Plausible. Export to BigQuery, Snowflake or CSV. Prometheus and Grafana for the platform team.",
      },
      {
        heading: "Cohorts and retention",
        body: "Group customers by signup month, channel or service. Watch retention, repeat rate and lifetime value evolve week by week.",
      },
      {
        heading: "Forecasting that's honest",
        body: "Revenue projections that show the band of likely outcomes, not a single optimistic line. Plan staffing from the same view.",
      },
      {
        heading: "Privacy-first by default",
        body: "GDPR-friendly: anonymous mode, IP truncation, cookie consent integration and respect for Do-Not-Track. No third-party trackers unless you opt in.",
      },
    ],
    deepDive: [
      {
        heading: "An owner-friendly dashboard, not a BI tool",
        paragraphs: [
          "Most analytics dashboards are built for analysts who live in the data. Owners need a different surface: the five numbers that matter, large enough to read across the room, with one click to drill into the why. QUE's home dashboard surfaces revenue, bookings, conversion, no-shows, average ticket and staff utilisation by default. Every tile is configurable — pin the metric that matters this quarter to the top.",
          "Every number has a comparison: last seven days vs. previous seven days, this month vs. last month, this year vs. last year. Trend sparklines show direction without forcing you to open another tab. The dashboard refreshes in real time so the number you see on stage at the team meeting is the same number behind the desk an hour later.",
          "When a metric moves, the dashboard offers a 'why' button. We surface the segments that contributed most to the change — a slow Tuesday, a popular promo, a staff member's day off — without you needing to know SQL.",
        ],
        bullets: [
          "Live updates over WebSocket, not polled refreshes",
          "Click any number to break down by service, staff, location or channel",
          "Export any view to PNG, PDF or CSV in one click",
          "Schedule weekly digest emails to owners and managers",
        ],
      },
      {
        heading: "Funnel and attribution that survive ad-blockers",
        paragraphs: [
          "First-party analytics. Every page view, slot click, calendar open and checkout submit is captured server-side and tied to the booking that follows. Ad-blockers don't break it. iOS privacy doesn't break it. Cookie consent compliance is built in — the funnel still works in anonymous mode, you just lose the per-user thread.",
          "UTM parameters flow from the landing URL through the booking to the customer record. Multi-touch attribution is the default — see first-touch, last-touch and linear models side by side without exporting anything. Campaigns get their own row with revenue, cost (if you pipe it in), ROAS and trend.",
          "Plug into Google Tag Manager and Meta Pixel for the ad platforms that need it. We map QUE events to GA4 and Pixel events automatically so your existing dashboards and lookalike audiences keep working.",
        ],
      },
      {
        heading: "Pipes for the data team",
        paragraphs: [
          "Every customer, booking, payment and event is exportable. CSV for one-off pulls. Webhooks for streaming into your warehouse. Native destinations for BigQuery, Snowflake and Redshift on the team plan. Schema is documented, stable and versioned — we add columns, we don't break them.",
          "For platform teams, we expose a Prometheus metrics endpoint with auth, ready to scrape into your existing observability stack. Pre-built Grafana dashboards ship in the repo. SLO templates and burn-rate alerts are tuned to a typical service business.",
          "If your team prefers a notebook, we offer a read-only Postgres replica on the enterprise plan. Your queries, your tools, our typed schema.",
        ],
      },
    ],
    features: [
      { t: "Live dashboard", d: "Owner-friendly KPIs refreshed in real time." },
      { t: "Funnel analytics", d: "Drop-off at every step from impression to confirmation." },
      { t: "Cohorts & LTV", d: "Retention, repeat-rate and lifetime value by segment." },
      { t: "GTM & Pixel", d: "Drop in container IDs — events fire automatically." },
      { t: "Exports", d: "CSV, BigQuery and Snowflake destinations." },
      { t: "Observability", d: "Prometheus metrics and Grafana embeds for SREs." },
      { t: "Scheduled reports", d: "Weekly digest emails to owners and managers." },
      { t: "Privacy mode", d: "Anonymous, IP-truncated, cookie-consent integrated." },
    ],
    metrics: [
      { label: "Dashboard latency", value: "<400ms" },
      { label: "Events captured", value: "100%" },
      { label: "Ad-blocker resilient", value: "Yes" },
      { label: "Native destinations", value: "6" },
    ],
    stats: [
      { value: "<400ms", label: "Dashboard latency", note: "First paint of the home dashboard" },
      {
        value: "100%",
        label: "First-party capture",
        note: "Server-side events; ad-blockers don't break the funnel",
      },
      {
        value: "6",
        label: "Native warehouses",
        note: "BigQuery, Snowflake, Redshift, S3, GCS, Kafka",
      },
      { value: "0", label: "Third-party trackers by default", note: "Opt-in only" },
    ],
    useCases: [
      {
        tag: "Owner",
        title: "The five-minute morning check",
        body: "Open the dashboard, see revenue vs. last week, no-shows vs. target, today's load by staff member. Click into anything that's off.",
        outcome: "Owners report meaningful decisions made in under five minutes daily.",
      },
      {
        tag: "Marketing",
        title: "Campaign attribution that closes the loop",
        body: "Run a Meta ad, see UTM-tagged bookings, see revenue attributed first-touch and last-touch.",
        outcome: "Cut wasted ad spend by 32% in one quarter.",
      },
      {
        tag: "Operations",
        title: "Staff utilisation and overtime watch",
        body: "Per-staff occupancy heatmaps. Overtime risk alerts at 80% of weekly cap.",
        outcome: "Reduced overtime spend by 18% in six months.",
      },
      {
        tag: "Finance",
        title: "End-of-month close in an hour",
        body: "Revenue by service, refunds, tips, taxes, payouts — exported in the format your accountant wants.",
        outcome: "Close went from three days to half a day.",
      },
      {
        tag: "Product",
        title: "Funnel optimisation experiments",
        body: "A/B test the booker copy and watch step-by-step conversion shift.",
        outcome: "Booker conversion improved 22% over four iterations.",
      },
      {
        tag: "Exec",
        title: "Investor-ready cohort report",
        body: "Cohort retention by signup month, LTV by channel, gross retention vs. net.",
        outcome: "Closed a Series A with no extra data prep.",
      },
    ],
    quote: {
      text: "The analytics surfaced an overlooked Tuesday slump. We added a promo and reclaimed a full day of revenue every week.",
      attribution: "Marcus D., Owner — Beam Co",
    },
    compare: [
      { need: "Live dashboard", legacy: "Daily batch refresh", que: "WebSocket live updates" },
      {
        need: "Funnel resilience",
        legacy: "Breaks under ad-blockers",
        que: "Server-side, captures everything",
      },
      {
        need: "Attribution models",
        legacy: "Last-touch only",
        que: "First, last, linear side by side",
      },
      { need: "Warehouse export", legacy: "CSV only", que: "Native BigQuery, Snowflake, Redshift" },
      {
        need: "Privacy compliance",
        legacy: "Cookie-heavy by default",
        que: "Anonymous mode, IP truncation, DNT",
      },
      { need: "Observability", legacy: "None", que: "Prometheus + Grafana templates" },
    ],
    faqs: [
      {
        q: "Will this slow down my site?",
        a: "No. The tracker is under 6KB gzipped, async, and runs after first paint. Server-side capture covers anything that fails to load on the client.",
      },
      {
        q: "Do I need a separate analytics tool like GA4?",
        a: "Most teams don't. We cover the dashboards, funnel, attribution and exports. If you already run GA4, you can keep it — we feed events into GTM so your existing setup keeps working.",
      },
      {
        q: "Is it GDPR compliant?",
        a: "Yes. Anonymous mode, IP truncation, consent banner integration and respect for Do-Not-Track. A DPA is available on every plan.",
      },
      {
        q: "Can I export raw data?",
        a: "Yes. CSV, webhooks, native warehouse destinations and a read-only Postgres replica on enterprise. The schema is documented and versioned.",
      },
      {
        q: "Can I see per-staff performance?",
        a: "Yes — utilisation, revenue, no-show rate, average ticket, repeat rate. Privacy controls let you anonymise reports shared with the team if you prefer.",
      },
      {
        q: "How accurate is attribution?",
        a: "Very. We capture UTM at the landing URL, persist through the session and tie to the resulting booking. Multi-touch models show first, last and linear without exporting.",
      },
      {
        q: "Can I share a dashboard with someone outside QUE?",
        a: "Yes. Generate a read-only share link with optional password and expiry. Or embed a panel in your intranet via signed iframe.",
      },
      {
        q: "How long is data retained?",
        a: "Event-level data retained for 24 months on Pro, indefinitely on Enterprise. Aggregated reports never expire. Custom retention available on request.",
      },
    ],
  },

  integrations: {
    slug: "integrations",
    eyebrow: "Platform · Integrations",
    title: "Plays well with the tools you already pay for",
    lede: "Calendar, payments, comms, marketing, analytics and storage — connected with native integrations, webhooks and a typed API.",
    description:
      "Native integrations with Google, Stripe, Twilio, Meta, Mailchimp, Zapier and more — plus webhooks and a typed API.",
    sections: [
      {
        heading: "Calendars & comms",
        body: "Google, Outlook and iCloud two-way sync per staff. Twilio for SMS, Resend and Postmark for email, WhatsApp Cloud API for chat.",
      },
      {
        heading: "Marketing & analytics",
        body: "Mailchimp, ConvertKit and Klaviyo for newsletters. Meta Pixel, Google Tag Manager and Plausible for tracking. UTM-aware booking links.",
      },
      {
        heading: "Build your own",
        body: "Signed webhooks for every domain event. A typed REST API with examples. Zapier and Make for the no-code stack.",
      },
      {
        heading: "Conferencing",
        body: "Google Meet, Zoom and Microsoft Teams links minted per booking, attached to the calendar event and the customer confirmation.",
      },
      {
        heading: "CRM and helpdesk",
        body: "HubSpot, Salesforce, Pipedrive, Intercom and Zendesk — push booking events, sync contacts, attach call notes.",
      },
      {
        heading: "Self-host friendly",
        body: "n8n and Node-RED supported alongside Zapier. Every webhook is signed and idempotent so you can build production flows safely.",
      },
    ],
    deepDive: [
      {
        heading: "Native integrations that earn their badge",
        paragraphs: [
          "A 'native integration' is too often a glorified webhook with a logo. We hold ours to a higher bar. A native integration in QUE means we maintain the connection, we handle the auth refresh, we map the data with intent, and we own the support when it breaks. If a partner ships a breaking change, we fix it before you notice.",
          "For each of the integrations we badge native, you get configuration in the dashboard (not a Zap), bidirectional sync where it makes sense (calendars, contacts), and clear status on whether the connection is healthy. Errors get human-readable explanations and one-click fixes.",
          "We also publish what each integration does and doesn't do. No vague 'fully integrated' claims. You'll see the exact data flow before you flip the switch.",
        ],
        bullets: [
          "Connection health dashboard with last-sync timestamp and error logs",
          "Per-staff auth for calendars, conferencing and email",
          "Granular scopes — request only what's needed",
          "One-click reauthorise when a token expires",
        ],
      },
      {
        heading: "Webhooks that you can build a business on",
        paragraphs: [
          "Webhooks are the contract between QUE and your stack. Signed with HMAC, delivered with at-least-once semantics, retried with exponential backoff, and observable in a delivery log you can replay from. Every domain event has a webhook: booking created, rescheduled, cancelled, paid, refunded, completed; customer created, updated, deleted; lead captured, converted; review submitted, approved.",
          "Payloads are versioned. When we evolve the schema we ship a new version and let you upgrade on your timeline. Old versions are supported for at least twelve months.",
          "For teams without a backend, Zapier, Make and n8n connectors expose the same events with the same payloads. Build a flow once and migrate it to your own stack later without rebuilding.",
        ],
      },
      {
        heading: "A typed API for the developer who reads docs",
        paragraphs: [
          "REST, typed, OpenAPI 3.1, with a generated SDK in TypeScript and Python on day one. The docs include runnable examples, copy-paste curl, and a Postman collection. Every endpoint is rate-limited fairly, paginated consistently, and errors with structured codes you can branch on.",
          "Authentication is API key plus optional OAuth for end-user actions. Per-key scopes restrict what the integration can read or write. Every request is logged and surfaced in the integrations console.",
          "We also ship a GraphQL endpoint on enterprise for teams that prefer query-shaped data, and a real-time channel over WebSocket for live updates.",
        ],
      },
    ],
    features: [
      { t: "Google Workspace", d: "Calendar, Meet, Drive and Maps." },
      { t: "Stripe", d: "Checkout, Connect, refunds and webhooks." },
      { t: "Twilio & WhatsApp", d: "SMS, MMS and templated WhatsApp." },
      { t: "Email", d: "Resend, Postmark and SendGrid." },
      { t: "Webhooks", d: "Signed, retried, observable." },
      { t: "Zapier & Make", d: "Hundreds of downstream apps without code." },
      { t: "HubSpot & Salesforce", d: "Push events, sync contacts, attach notes." },
      { t: "n8n & self-host", d: "Same webhooks, your own runtime." },
    ],
    metrics: [
      { label: "Native integrations", value: "40+" },
      { label: "Webhook events", value: "30+" },
      { label: "SDK languages", value: "TS + Py" },
      { label: "Avg. delivery latency", value: "<500ms" },
    ],
    stats: [
      { value: "40+", label: "Native integrations", note: "Maintained, monitored, supported" },
      { value: "<500ms", label: "Webhook latency", note: "P50 from event to delivery" },
      { value: "99.95%", label: "Webhook delivery", note: "With retry and replay" },
      { value: "12 mo", label: "API version support", note: "We don't break you on a whim" },
    ],
    useCases: [
      {
        tag: "Agency",
        title: "Sync bookings into HubSpot deals",
        body: "Every confirmed booking creates a deal in HubSpot with the right pipeline, owner and tags. Closed-won when the appointment completes.",
        outcome: "Sales reporting unified across the agency in a week.",
      },
      {
        tag: "Studio chain",
        title: "Klaviyo flows from QUE events",
        body: "Trigger 'class reminder', 'membership renewal' and 'win-back' flows from QUE events with full booking context.",
        outcome: "Email-driven revenue up 47% in three months.",
      },
      {
        tag: "Coach",
        title: "Zoom links per session",
        body: "Each booking mints a unique Zoom link, attached to the calendar invite and the confirmation email.",
        outcome: "Zero 'where's the link?' support tickets.",
      },
      {
        tag: "Clinic",
        title: "Patient portal with magic-link auth",
        body: "Custom portal calls QUE's API for bookings, invoices and intake forms; uses QUE magic-link auth.",
        outcome: "Replaced a $40k/year legacy portal.",
      },
      {
        tag: "Multi-location",
        title: "Outbound webhooks to in-house BI",
        body: "Every booking and refund streams to an internal Kafka topic for the finance team's dashboards.",
        outcome: "Same-day visibility on revenue across thirty locations.",
      },
      {
        tag: "SaaS embed",
        title: "White-label booking inside another app",
        body: "Use the typed SDK to render booking flows inside a partner's product, branded as theirs.",
        outcome: "Shipped a partner integration in eight days.",
      },
    ],
    quote: {
      text: "The webhook log saved us a week of debugging. Replay is a feature I now expect from every API I touch.",
      attribution: "Devon T., Engineering — Nimbus Health",
    },
    compare: [
      {
        need: "Calendar sync",
        legacy: "One-way, 60s polling",
        que: "Two-way, webhook-driven where supported",
      },
      {
        need: "Webhooks",
        legacy: "Fire-and-forget",
        que: "Signed, retried, replayable, versioned",
      },
      {
        need: "Native CRM",
        legacy: "Zap with manual mapping",
        que: "Dashboard config, bidirectional contacts",
      },
      {
        need: "Conferencing",
        legacy: "Manual link entry",
        que: "Auto-mint Meet, Zoom or Teams per booking",
      },
      {
        need: "SDK quality",
        legacy: "Untyped, hand-rolled docs",
        que: "OpenAPI 3.1, generated TS + Python SDK",
      },
      {
        need: "Self-host friendly",
        legacy: "Zapier or nothing",
        que: "n8n, Node-RED, your own runtime",
      },
    ],
    faqs: [
      {
        q: "Can I add a custom integration that isn't on the list?",
        a: "Yes. Use the webhooks and typed API to build whatever you need, or hire our Solutions team to ship it for you. Custom integrations on enterprise come with SLA-backed support.",
      },
      {
        q: "What happens if a webhook fails?",
        a: "We retry with exponential backoff for up to 24 hours. Every delivery is logged with request/response, replayable from the dashboard.",
      },
      {
        q: "Are webhooks signed?",
        a: "Yes. HMAC-SHA256 with a per-endpoint secret you can rotate. Replay protection via timestamp + nonce.",
      },
      {
        q: "Do you support OAuth for third-party developers?",
        a: "Yes on enterprise. Build a Marketplace app that end-users install with OAuth-style scopes; we handle consent and token management.",
      },
      {
        q: "Can the integration be scoped to a single tenant?",
        a: "Yes. Every API key and webhook is scoped to a workspace; multi-tenant apps must use per-tenant credentials.",
      },
      {
        q: "Is there a sandbox?",
        a: "Yes. Every workspace can spawn a sandbox tenant with test data. Webhooks fire against sandbox endpoints; payments use Stripe test mode.",
      },
      {
        q: "What's your API rate limit?",
        a: "60 requests/minute on Free, 600/minute on Pro, 6000/minute on Enterprise. Bursts above the limit return 429 with Retry-After. Higher limits available on request.",
      },
      {
        q: "Do you have an open-source community?",
        a: "Yes. Our SDKs are MIT-licensed on GitHub. Community connectors for n8n and Node-RED are maintained jointly with users.",
      },
    ],
  },
};

// ============================================================================
// SOLUTIONS PAGES
// ============================================================================

export const solutionPages: Record<string, MarketingPage> = {
  "clinics-medspas": {
    slug: "clinics-medspas",
    eyebrow: "Solutions · Clinics & medspas",
    title: "Built for the calm, considered clinic",
    lede: "Intake forms, consent, deposits and reminders — wrapped around a calendar that respects your providers and your patients.",
    description:
      "Booking, intake forms, consent and payments for clinics, medspas and aesthetic practices.",
    sections: [
      {
        heading: "Intake that protects everyone",
        body: "Dynamic intake forms gate the calendar. Consent, allergies and medical history travel with every appointment, encrypted at rest.",
      },
      {
        heading: "Provider-first scheduling",
        body: "Per-provider rooms, equipment and treatment durations. Buffers for cleaning and turnover. Re-book series for treatment plans.",
      },
      {
        heading: "Deposits, no-shows, recoveries",
        body: "Hold cards on file, charge deposits, auto-cancel no-shows and offer the slot to the waitlist in one click.",
      },
      {
        heading: "Treatment plans, not one-offs",
        body: "Six-session laser, three-session injectables, monthly maintenance — sold as packages with the schedule built around the plan.",
      },
      {
        heading: "Compliance and audit",
        body: "Per-record audit log, role-based access, configurable retention and export. Regional data residency on enterprise.",
      },
      {
        heading: "Reminders that show up",
        body: "SMS, email and WhatsApp at owner-set intervals. Prep instructions, after-care, review prompts — all on autopilot.",
      },
    ],
    deepDive: [
      {
        heading: "Intake that does the heavy lifting",
        paragraphs: [
          "Clinic intake forms are not optional paperwork — they're a clinical and legal requirement. QUE's form builder ships with templates for medical history, allergies, medication, photo consent, treatment-specific consent (filler, laser, peels) and post-procedure follow-up. Forms are conditional: ask about pregnancy only when the patient identifies as female and books a contraindicated treatment.",
          "Required forms gate the calendar. A patient can't confirm a slot until the intake is complete. We send reminder emails for incomplete intakes 24 and 6 hours before the appointment so the front desk never has to chase. When the patient arrives, the provider sees the signed intake on the appointment screen — no scrambling through email.",
          "All form data is encrypted at rest and audit-logged. Patients can request and receive their data in machine-readable formats under GDPR, with the export flow built into the customer portal.",
        ],
        bullets: [
          "Conditional fields based on age, gender, treatment and prior history",
          "Required-for-booking gating so the calendar never has incomplete intake",
          "Signed consent stored with the appointment, exportable on demand",
          "Photo uploads with secure storage and watermarking",
        ],
      },
      {
        heading: "Scheduling that respects clinical reality",
        paragraphs: [
          "A clinic schedule is not a 30-minute grid. A Botox top-up takes 20 minutes plus 5 to clean. A first laser consultation needs 45 minutes plus a 10-minute room turnover. A combined treatment ties up two providers and a device for an hour. QUE models all of this — per service, per provider, per room, per device — and shows availability that already accounts for the right combination.",
          "Treatment plans take this further. When a patient buys a six-session laser package, we book the whole series at intervals that match the protocol (every four weeks, say) and let the patient reschedule individual sessions inside a defined window. The plan tracks usage, expiry and the provider's notes session by session.",
          "Buffers, room overlaps and equipment overlaps are surfaced as a 'why can't I book this?' explanation when a slot is blocked. Front-of-house teams stop second-guessing the calendar.",
        ],
      },
      {
        heading: "Money the way clinics actually take it",
        paragraphs: [
          "Most clinic patients are happy to leave a card on file and settle after the visit — but no-shows still hurt. QUE's deposit + card-on-file flow handles both: 20% (or whatever you choose) is captured at booking and refunded automatically when the appointment completes. Miss the cancellation window, and the deposit becomes the no-show fee. The math is automatic; the conversation with the patient never has to be awkward.",
          "Packages and memberships fit the clinic model perfectly. Sell a four-session series at a discount; let patients pay full at booking or two-pay; show remaining sessions on the patient's portal. Memberships (e.g. monthly maintenance) bill on schedule with paused periods and grace windows.",
          "Refunds, gift cards and goodwill credits run through the same wallet ledger so the front desk can resolve issues without picking up the phone to billing.",
        ],
      },
    ],
    features: [
      { t: "Intake & consent", d: "Conditional forms with required signatures." },
      { t: "Treatment plans", d: "Multi-session series with bundled pricing." },
      { t: "Reminders", d: "SMS + email + WhatsApp at owner-set intervals." },
      { t: "Deposits", d: "Stripe holds reduce no-shows by up to 62%." },
      { t: "Per-room scheduling", d: "Capacity for rooms, devices and equipment." },
      { t: "Compliance ready", d: "Audit log, role-based access and data export." },
      { t: "Patient portal", d: "Bookings, invoices, forms and records in one place." },
      { t: "Photo storage", d: "Encrypted, watermarked, audit-trailed." },
    ],
    metrics: [
      { label: "No-show drop", value: "62%" },
      { label: "Intake completion", value: "94%" },
      { label: "Avg. ticket lift", value: "+18%" },
      { label: "Front-desk hours saved", value: "11/wk" },
    ],
    stats: [
      {
        value: "62%",
        label: "Fewer no-shows",
        note: "Average across 200+ clinics on the platform",
      },
      { value: "94%", label: "Intake completion", note: "Pre-arrival, gated to booking" },
      { value: "11h", label: "Front-desk hours saved", note: "Per week per location" },
      { value: "+18%", label: "Avg. ticket lift", note: "From treatment plan upsells" },
    ],
    useCases: [
      {
        tag: "Aesthetics",
        title: "Combined-treatment scheduling",
        body: "Filler + skin treatment in one visit, two providers, one room — booked as a single slot with the right buffers.",
        outcome: "Combined-treatment bookings grew 31% in a quarter.",
      },
      {
        tag: "Dermatology",
        title: "Six-session laser packages",
        body: "Pre-paid series with auto-scheduled sessions, photo storage and provider notes per session.",
        outcome: "Pre-paid series accounted for 44% of laser revenue.",
      },
      {
        tag: "Wellness clinic",
        title: "Membership + à la carte",
        body: "Monthly facial membership with à la carte add-ons. Member-only pricing applied automatically.",
        outcome: "Membership retention at 11 months on average.",
      },
      {
        tag: "IV therapy",
        title: "Mobile and in-clinic",
        body: "Same calendar, two service types, different durations and buffers; mobile bookings include drive-time blocks.",
        outcome: "Reduced overbookings on mobile to zero.",
      },
      {
        tag: "Plastics consult",
        title: "High-touch lead-to-consult",
        body: "Lead form → 15-minute discovery call → in-clinic consult, with deposit, with intake.",
        outcome: "Consult-to-procedure conversion improved 28%.",
      },
      {
        tag: "Group practice",
        title: "Shared rooms, multiple providers",
        body: "Five providers, three rooms, shared device. QUE surfaces only the slots where everything aligns.",
        outcome: "Room utilisation up from 58% to 74%.",
      },
    ],
    quote: {
      text: "Patients arrive with intake done, deposit paid and the room already prepped. We added two providers without adding a coordinator.",
      attribution: "Dr. K. Patel — Northside Aesthetics",
    },
    compare: [
      {
        need: "Conditional intake",
        legacy: "Static PDF in email",
        que: "Conditional, signed, gates booking",
      },
      { need: "Per-room scheduling", legacy: "Provider-only", que: "Provider + room + device" },
      { need: "Treatment series", legacy: "Six manual bookings", que: "One plan, auto-scheduled" },
      {
        need: "Photo storage",
        legacy: "Provider's phone or USB drive",
        que: "Encrypted, audit-trailed, exportable",
      },
      {
        need: "Deposits",
        legacy: "Manual capture or none",
        que: "Configurable, automatic, refundable",
      },
      { need: "Audit log", legacy: "None", que: "Per-record, exportable, streamable to SIEM" },
    ],
    faqs: [
      {
        q: "Is QUE HIPAA-compliant for US clinics?",
        a: "We sign a BAA with US clinic customers on the team plan and above, with the controls needed for HIPAA technical safeguards (access control, audit, encryption at rest/transit). We are not a substitute for your own administrative and physical safeguards.",
      },
      {
        q: "Can I import patients from my current system?",
        a: "Yes. CSV from Mindbody, Zenoti, Boulevard and Aesthetic Record are imported with services, staff, customer profiles, notes and historical appointments. Concierge import is included on annual plans.",
      },
      {
        q: "Do you support photo storage?",
        a: "Yes. Encrypted at rest with per-record access control, watermarked on download and audit-trailed. Photos attach to the patient record and the specific appointment.",
      },
      {
        q: "Can I prevent booking if intake is incomplete?",
        a: "Yes. Mark a form as required and the calendar will not allow a slot to confirm until the form is signed. Reminders chase incomplete intakes automatically.",
      },
      {
        q: "Do you support telehealth?",
        a: "Yes. Telehealth services mint a Zoom or Meet link per booking, attached to the calendar and the confirmation. Intake and consent flows are identical to in-clinic.",
      },
      {
        q: "Can I sell gift cards and packages?",
        a: "Yes. Gift cards in any denomination, packages with expiries and family sharing, memberships with paused periods. All settle to your Stripe or PayPal.",
      },
      {
        q: "What about multi-location groups?",
        a: "Use one workspace with multiple locations. Shared services, location-specific pricing, regional managers and consolidated reporting come standard on team plans.",
      },
      {
        q: "Can patients self-serve rescheduling?",
        a: "Yes, within the policy window you set. After-hours rescheduling without calling the desk is the single most popular patient feature on the platform.",
      },
    ],
  },

  "studios-salons": {
    slug: "studios-salons",
    eyebrow: "Solutions · Studios & salons",
    title: "For studios that sell time and craft",
    lede: "Classes, courses, memberships and 1:1 sessions on one calendar. Memberships, packages and tips that match how studios actually sell.",
    description:
      "Class scheduling, memberships, packages and tips for salons, fitness studios and creative spaces.",
    sections: [
      {
        heading: "Classes and chairs in one place",
        body: "Group classes, recurring courses, ticketed events and chair-based services share one timeline. Capacity, waitlists and substitutes are first-class.",
      },
      {
        heading: "Memberships and packages",
        body: "Sell unlimited, capped or class-pack memberships. Auto-billing, paused periods and family plans built in.",
      },
      {
        heading: "Front-of-house and tips",
        body: "Walk-ins, tips, retail upsell and end-of-shift cash-out — without a separate POS.",
      },
      {
        heading: "Instructor pay made simple",
        body: "Per-class, per-head or revenue-share. Calculated automatically, exported in the format payroll wants.",
      },
      {
        heading: "Brand without limits",
        body: "Your fonts, your colours, your domain. Embed on Wix, Squarespace, WordPress or wherever your site lives.",
      },
      {
        heading: "Win-back and retention",
        body: "Lapsed-member drip campaigns, milestone rewards, automated review requests — without a separate marketing tool.",
      },
    ],
    deepDive: [
      {
        heading: "One calendar for every kind of session",
        paragraphs: [
          "Studios sell time in many shapes: 1:1 haircuts, group yoga classes, six-week strength programs, ticketed pop-up workshops, walk-in brow services. Most tools force you to pick one or run two systems in parallel. QUE represents all of these as services on the same calendar, with the right capacity, party-size, recurrence and waitlist behaviour for each.",
          "A schedule view that mixes a 9am haircut, a 10am hot yoga class with 25 spots, an 11am one-off bridal trial and a 12pm walk-in queue is not a special case — it's Tuesday. Staff see only what's relevant to them. Customers see only what's bookable.",
          "Substitutions are first-class. Swap an instructor on this Tuesday's 6pm class with one click, notify enrolled students, and the rest of the recurring series stays intact.",
        ],
        bullets: [
          "Group classes with per-class waitlists and substitutions",
          "Recurring courses (six-week programs) with cohort management",
          "Walk-in queues with real-time wait estimates",
          "Ticketed workshops with multi-tier pricing",
        ],
      },
      {
        heading: "Memberships that match real plans",
        paragraphs: [
          "Studios have invented dozens of membership shapes: unlimited, ten-class-per-month, family, corporate, drop-in punch packs, monthly maintenance. QUE models the common ones with a few primitives — frequency cap, paused periods, billing day, grace window, family seats, member-only services — so you don't fight the tool to express your plan.",
          "Members book at member rates without picking a coupon. Pack-style memberships consume slots automatically and warn when running low. Family plans share a single billing identity with per-seat profiles. Paused members keep their seat for a configurable grace period.",
          "Win-back is built in. When a member cancels, an opinionated drip campaign reaches out at 3, 7 and 30 days with a tailored offer and a one-click rejoin link.",
        ],
      },
      {
        heading: "Pay your team without spreadsheets",
        paragraphs: [
          "Instructor and stylist pay can be the most painful part of running a studio. Per-class, per-head, revenue-share, tiered by experience, with bonuses for full classes and penalties for cancellations. QUE supports all of it as configurable rules on the staff profile, computes the payroll line items every pay cycle, and exports in the format your payroll software wants.",
          "Tips reconcile to the staff member who delivered the service, not to the business — and end-of-shift cash-out flows include tip totals, retail commission and adjustments.",
          "Hour caps and overtime alerts prevent overruns. Managers see who's near the cap before it becomes a payroll surprise.",
        ],
      },
    ],
    features: [
      { t: "Class scheduling", d: "Capacity, waitlists, substitute instructors." },
      { t: "Memberships", d: "Unlimited, capped, family and corporate plans." },
      { t: "Packages", d: "10-class packs, expirations and gifting." },
      { t: "Tips & retail", d: "Add-on retail and post-service tipping." },
      { t: "Instructor pay", d: "Per-class, per-head or revenue share." },
      { t: "Embeddable schedule", d: "Drop the timetable on any site." },
      { t: "Walk-in queue", d: "Real-time wait estimates, SMS notifications." },
      { t: "Win-back drips", d: "Automated lapsed-member re-engagement." },
    ],
    metrics: [
      { label: "Member retention lift", value: "+22%" },
      { label: "Class fill rate", value: "87%" },
      { label: "Tips per session", value: "$14 avg" },
      { label: "Payroll close", value: "1 hour" },
    ],
    stats: [
      {
        value: "+22%",
        label: "Member retention lift",
        note: "Versus prior tool, average across studios",
      },
      { value: "87%", label: "Average class fill", note: "With waitlist auto-promote enabled" },
      { value: "1h", label: "Payroll close", note: "Per pay cycle, including tips and retail" },
      {
        value: "0",
        label: "Separate POS needed",
        note: "Tips, retail and add-ons all in one flow",
      },
    ],
    useCases: [
      {
        tag: "Yoga studio",
        title: "Weekly programs and waitlists",
        body: "Six-week prenatal series, drop-in classes, monthly memberships — all sharing the schedule and the waitlist.",
        outcome: "Class fill rate up from 71% to 87% in a quarter.",
      },
      {
        tag: "Salon",
        title: "Stylists, levels and tips",
        body: "Per-stylist pricing by level, tip prompts at checkout, end-of-shift cash-out with tip totals.",
        outcome: "Tip capture rate climbed to 73% of paid services.",
      },
      {
        tag: "Strength studio",
        title: "Small-group training",
        body: "Eight-person sessions with waitlist, member-only access, and per-session attendance reporting.",
        outcome: "Member retention extended by four months on average.",
      },
      {
        tag: "Barbershop",
        title: "Walk-in queue + appointments",
        body: "Walk-ins join a queue with real-time wait, with appointments interspersed; SMS when their turn is near.",
        outcome: "Walk-in abandonment dropped from 18% to 5%.",
      },
      {
        tag: "Dance school",
        title: "Cohort courses and family plans",
        body: "Term-based courses, family memberships, automated re-enrollment campaigns at term end.",
        outcome: "Re-enrollment rate of 81% with no manual outreach.",
      },
      {
        tag: "Massage",
        title: "Add-ons and gift cards",
        body: "60 + 30 minute upgrades, hot-stone add-ons, gift cards purchased and redeemed across two locations.",
        outcome: "Average ticket up 19% from add-on upsells.",
      },
    ],
    quote: {
      text: "Our waitlist alone paid for the year. Members get into the class they want; we never run a half-empty room.",
      attribution: "Lena R., Owner — Glow Studio",
    },
    compare: [
      {
        need: "Class + chair on one calendar",
        legacy: "Two tools, two logins",
        que: "One calendar, every session type",
      },
      {
        need: "Family memberships",
        legacy: "Workarounds with seat hacks",
        que: "First-class with per-seat billing",
      },
      {
        need: "Tips at checkout",
        legacy: "External terminal",
        que: "Built into the checkout flow",
      },
      {
        need: "Instructor pay",
        legacy: "Spreadsheet exports",
        que: "Calculated, exported, auditable",
      },
      { need: "Walk-in queue", legacy: "Sign-in sheet", que: "Live queue with SMS notifications" },
      { need: "Win-back", legacy: "Manual emails", que: "Automated drips with rejoin links" },
    ],
    faqs: [
      {
        q: "Can I run a hybrid in-studio + online schedule?",
        a: "Yes. Mark services as in-person, virtual or hybrid; virtual sessions mint a Zoom or Meet link automatically and appear in the same schedule.",
      },
      {
        q: "Do you handle multi-location memberships?",
        a: "Yes. A membership can be valid at one location or all locations. Pricing and benefits can vary per location if you want.",
      },
      {
        q: "How do tips reconcile?",
        a: "Tips are attributed to the staff member who delivered the service, separated from business revenue in reports, and included in payroll exports if your scheme distributes tips through payroll.",
      },
      {
        q: "Can students share a family membership?",
        a: "Yes. A family plan supports multiple seats with separate profiles, separate progress tracking and one billing identity.",
      },
      {
        q: "Do you support tiered instructor pay?",
        a: "Yes. Configure per-class, per-head, revenue share, tier overrides, bonuses for full classes and adjustments for cancellations.",
      },
      {
        q: "Can the schedule be embedded on Wix or Squarespace?",
        a: "Yes. One <script> tag drops the schedule inline, in a popup, or as a floating action button. Looks like your site, not ours.",
      },
      {
        q: "Do you support waitlists with auto-promote?",
        a: "Yes. When a member cancels, the slot is offered to the next person on the list with a configurable response window before falling through.",
      },
      {
        q: "What about gift cards?",
        a: "Sell from the public site, the dashboard or a kiosk. Redeem at any location. Wallet balance follows the customer.",
      },
    ],
  },

  "multi-location-teams": {
    slug: "multi-location-teams",
    eyebrow: "Solutions · Multi-location teams",
    title: "One platform, every location",
    lede: "Shared services, location-specific pricing, regional managers and consolidated reporting. Roll out a new location in an afternoon.",
    description:
      "Multi-location booking, shared services, regional managers and consolidated reporting.",
    sections: [
      {
        heading: "Shared, not duplicated",
        body: "Define services, staff roles, branding and templates once. Override per location only where it matters — pricing, hours, languages.",
      },
      {
        heading: "Regional managers",
        body: "Role-based permissions for owners, regional managers, location managers and staff. Audit log on every change.",
      },
      {
        heading: "Consolidated reporting",
        body: "Compare locations side-by-side. Roll up revenue, occupancy and NPS across regions. Export to your BI of choice.",
      },
      {
        heading: "Customer experience that travels",
        body: "A customer booking at any branch sees one brand, one account and one wallet. Loyalty doesn't reset at the door.",
      },
      {
        heading: "Open a new location before lunch",
        body: "Clone a location template, override what's different, invite staff. From signed lease to first booking in a single sitting.",
      },
      {
        heading: "Built for franchise economics",
        body: "Royalty calculation, brand fund collection, franchisee dashboards and franchise-system reporting.",
      },
    ],
    deepDive: [
      {
        heading: "Shared catalog, local reality",
        paragraphs: [
          "Multi-location operators usually fall into one of two failure modes. Either they centralise so hard that locations can't react to local conditions, or they let each location pick its own tool and lose any hope of consolidated reporting. QUE's inheritance model — services, staff roles, branding and templates defined centrally with explicit overrides per location — gives you the consistency of the first and the autonomy of the second.",
          "Pricing is the most common override. The Bondi branch charges 20% more than the Newtown branch for the same haircut, and the system handles it without forcing two service definitions. Hours, languages, payment methods, intake forms — any of these can override per location while staying tied to the shared definition.",
          "When you change the central service (rename, reprice, retire), the change cascades to locations that haven't explicitly overridden, with a clear preview of what will move and what will stay.",
        ],
        bullets: [
          "Shared services with explicit per-location overrides",
          "Bulk operations across selected locations (price update, hours change, staff reshuffle)",
          "Roll-up vs. drill-down reporting at every level",
          "Brand and theme tokens shared, with per-location accents allowed",
        ],
      },
      {
        heading: "An organisation chart in the dashboard",
        paragraphs: [
          "Owners need a different surface from regional managers, who need a different surface from location managers, who need a different surface from staff. QUE's RBAC system models this directly: a regional manager sees only their region's locations, can drill into any of them, but can't touch a location outside their region. A location manager sees their location only. Granular permissions inside a role let you allow or deny specific actions (refunds above a threshold, plan changes, staff hire/fire).",
          "Every change is audit-logged with who, what, when and from where. Audit trails are streamable to your SIEM on enterprise plans for security and compliance.",
          "Tickets and customer escalations route up the org chart automatically when they pass thresholds, so the right person sees the right thing without an email scramble.",
        ],
      },
      {
        heading: "Open a new location before lunch",
        paragraphs: [
          "The hardest part of opening a new location is usually waiting for the systems team to set it up. QUE's location template system collapses that to minutes. Pick a 'template' location — usually your flagship — clone the catalog, hours, intake forms, branding, integrations and staff roles. Override what's different about the new site. Invite staff. Open the doors.",
          "Customers from existing locations can book at the new location on day one with no profile migration. Loyalty, gift cards and wallet balances follow them automatically.",
          "Closing or pausing a location is just as clean. Customers see the right messaging, future bookings transfer with notice, and reports retain the closed location for historical analysis.",
        ],
      },
    ],
    features: [
      { t: "Location switcher", d: "Customers and staff pick the right branch." },
      { t: "Service inheritance", d: "Override per-location only what changes." },
      { t: "Regional roles", d: "Granular RBAC across the org chart." },
      { t: "Roll-up reporting", d: "Consolidated KPIs across all branches." },
      { t: "Maps & directions", d: "Multi-branch Google Maps widget." },
      { t: "Bulk operations", d: "Update prices, hours or staff in bulk." },
      { t: "Cross-location wallet", d: "Gift cards and credit follow the customer." },
      { t: "Franchise reporting", d: "Royalties, brand fund, franchisee dashboards." },
    ],
    metrics: [
      { label: "Locations live", value: "1,200+" },
      { label: "Largest group", value: "240" },
      { label: "Avg. launch time", value: "<1 day" },
      { label: "Roll-up latency", value: "real-time" },
    ],
    stats: [
      { value: "1,200+", label: "Locations live", note: "Across all hosted regions" },
      { value: "<1 day", label: "New location launch", note: "From clone to first booking" },
      { value: "240", label: "Largest group", note: "Locations under one workspace" },
      { value: "0", label: "Tools needed", note: "Booking, payments, CMS, comms — one platform" },
    ],
    useCases: [
      {
        tag: "Salon franchise",
        title: "Royalty + brand fund",
        body: "Auto-calculate royalty and brand fund per franchisee weekly, exported in the format the franchise system expects.",
        outcome: "Closed weekly royalty reporting in 90 minutes instead of two days.",
      },
      {
        tag: "Fitness chain",
        title: "Cross-location memberships",
        body: "Members book at any branch with one identity; class fill optimised across the region.",
        outcome: "Cross-location bookings reached 27% of total.",
      },
      {
        tag: "Clinic group",
        title: "Regional managers and audit",
        body: "Eight regional managers across forty clinics; audit log streamed to SIEM for compliance.",
        outcome: "Passed annual audit with zero findings.",
      },
      {
        tag: "Coffee chain",
        title: "Walk-in queues per branch",
        body: "Real-time wait times shared via the mobile site, customers pick the shortest queue nearby.",
        outcome: "Off-peak revenue up 14% from queue rebalancing.",
      },
      {
        tag: "Pet care",
        title: "Bulk price update",
        body: "Adjust grooming prices across 60 locations in one operation, with a per-location override allowed.",
        outcome: "Pricing change rolled out in 11 minutes.",
      },
      {
        tag: "Multi-brand",
        title: "Two brands, one workspace",
        body: "Sister salon brand under the same group, separate booking flow, shared back-office reporting.",
        outcome: "Cross-brand referrals up 31% via shared wallet.",
      },
    ],
    quote: {
      text: "We opened three new locations last quarter without hiring a single ops person. The platform absorbed the growth.",
      attribution: "T. Okafor, COO — Brunelle Group",
    },
    compare: [
      {
        need: "Shared catalog",
        legacy: "Duplicate per location",
        que: "Inherit with explicit overrides",
      },
      {
        need: "Regional roles",
        legacy: "Admin or staff",
        que: "Region, location, manager, staff, custom",
      },
      {
        need: "Roll-up reporting",
        legacy: "Manual CSV merge",
        que: "Real-time consolidated dashboards",
      },
      {
        need: "Cross-location wallet",
        legacy: "Per-location ledgers",
        que: "Single wallet follows the customer",
      },
      {
        need: "Bulk ops",
        legacy: "Touch each location",
        que: "Update many locations in one action",
      },
      { need: "New location launch", legacy: "Days of setup", que: "Clone template in minutes" },
    ],
    faqs: [
      {
        q: "How many locations can one workspace hold?",
        a: "Tested up to 250 locations in a single workspace. Beyond that we recommend splitting into regional workspaces with shared identity. Talk to us about your scale and we'll design the right shape.",
      },
      {
        q: "Can a customer use the same account at every location?",
        a: "Yes. One identity, one wallet, one history across all locations of a brand. Privacy controls let locations see only what they need.",
      },
      {
        q: "How do permissions work for regional managers?",
        a: "Roles are scoped to a set of locations. Regional managers see and act on their locations only. Granular permissions allow or deny actions inside the role.",
      },
      {
        q: "Can prices vary per location?",
        a: "Yes. Services are inherited from a central catalog with explicit per-location price overrides. Other overrides (hours, languages, payment methods, forms) work the same way.",
      },
      {
        q: "Do you support franchise royalty calculations?",
        a: "Yes. Configure royalty as a percentage of revenue with category exclusions, brand fund as a separate line, weekly or monthly cadence. Exports match the formats most franchise back-offices expect.",
      },
      {
        q: "Can we white-label per brand?",
        a: "Yes. A workspace can hold multiple brands, each with its own domain, theme and identity. Shared reporting at the group level if you want it.",
      },
      {
        q: "How fast is consolidated reporting?",
        a: "Real-time. Dashboards refresh over WebSocket; even a 200-location roll-up renders in under a second.",
      },
      {
        q: "What about data residency for international groups?",
        a: "EU, US and APAC regions available on enterprise. Per-location data can be pinned to a region; group reporting respects regional boundaries.",
      },
    ],
  },

  enterprise: {
    slug: "enterprise",
    eyebrow: "Solutions · Enterprise",
    title: "Enterprise without the enterprise drag",
    lede: "SSO, SCIM, audit, custom contracts and a dedicated success engineer. Same calm product, hardened for procurement.",
    description:
      "Enterprise plan with SSO, SCIM, audit log, DPA, custom SLAs and dedicated success engineering.",
    sections: [
      {
        heading: "Procurement-ready",
        body: "DPA, security questionnaire, custom MSA and per-region data residency. We respond in days, not weeks.",
      },
      {
        heading: "Identity & access",
        body: "SAML SSO, SCIM provisioning, IP allow-lists and per-tenant audit log streamed to your SIEM.",
      },
      {
        heading: "Dedicated support",
        body: "Named success engineer, quarterly business reviews, custom SLA and a private Slack or Teams channel.",
      },
      {
        heading: "Compliance posture",
        body: "SOC 2 Type II in progress; GDPR-ready; HIPAA BAA available; ISO 27001 roadmap shared on request.",
      },
      {
        heading: "Sandbox & migration",
        body: "UAT and staging tenants included. Hands-on migration from legacy tools, with concierge data mapping.",
      },
      {
        heading: "Customisation without forks",
        body: "Theme, widgets, server-side hooks and a typed API let you tailor without leaving the upgrade path.",
      },
    ],
    deepDive: [
      {
        heading: "Identity and access, the way your SecOps team wants it",
        paragraphs: [
          "Enterprise rollouts live or die on identity. QUE supports SAML 2.0 SSO with all major IdPs (Okta, Azure AD, Google Workspace, JumpCloud, OneLogin) and SCIM 2.0 for automated provisioning and deprovisioning. New hires get the right role on day one; offboarding revokes access in real time.",
          "Granular RBAC, IP allow-lists, session timeout policies, MFA enforcement and device posture (on enterprise+) round out the access controls. Every login, role change and privileged action is captured in an immutable audit log streamed to your SIEM (Splunk, Datadog, Sumo, S3) over standard transports.",
          "We support per-tenant custom claims for downstream entitlement decisions and provide a fully documented logout flow for clean session termination across federated identity.",
        ],
        bullets: [
          "SAML 2.0 SSO with metadata exchange and certificate rotation",
          "SCIM 2.0 provisioning with attribute mapping and group sync",
          "IP allow-lists per workspace and per role",
          "Audit log streamed to your SIEM with at-least-once delivery",
        ],
      },
      {
        heading: "Procurement that doesn't drag the project",
        paragraphs: [
          "We've been through hundreds of enterprise procurements and learned to remove the friction. Our DPA is on the website. Our security questionnaire is pre-filled (SIG, CAIQ, custom). Our subprocessor list is published with notification triggers. Our incident response playbook is shared on request.",
          "Custom MSAs are negotiated by humans, not bots. Most edits land in a week. Per-region data residency (EU, US, APAC) is available on enterprise, with the documentation procurement needs to approve it.",
          "Pricing is transparent and based on the dimensions your finance team can plan against — seats, locations, bookings, calls. We don't surprise you with overage charges that gate the renewal conversation.",
        ],
      },
      {
        heading: "Support that earns its name",
        paragraphs: [
          "Every enterprise customer gets a named success engineer who knows your tenancy, your integrations and your business. A private Slack or Teams channel is the default support surface — ticket portals are an option, not a requirement. Response SLAs are tier-defined and start at 15 minutes for critical incidents on premium support.",
          "Quarterly business reviews with the product team align your roadmap requests against ours. Influence early, not at the end.",
          "For rollouts at scale, we offer hands-on migration from your legacy tool, white-glove training for your internal trainers, and a UAT tenant that mirrors your production catalog.",
        ],
      },
    ],
    features: [
      { t: "SSO & SCIM", d: "Okta, Azure AD, Google Workspace, JumpCloud." },
      { t: "Audit log", d: "Streamed to Splunk, Datadog or your SIEM." },
      { t: "Data residency", d: "EU, US and APAC regions on request." },
      { t: "Custom SLAs", d: "Uptime, response and resolution targets." },
      { t: "Sandbox tenants", d: "UAT and staging tenants included." },
      { t: "Migration help", d: "Hands-on data import from legacy tools." },
      { t: "Private Slack", d: "Named success engineer, fast response." },
      { t: "Custom MSA", d: "Negotiated by humans, signed in a week." },
    ],
    metrics: [
      { label: "Procurement to live", value: "<6 wks" },
      { label: "Uptime SLA", value: "99.99%" },
      { label: "Critical-incident response", value: "15 min" },
      { label: "Audit log retention", value: "7 yrs" },
    ],
    stats: [
      {
        value: "99.99%",
        label: "Enterprise SLA",
        note: "Higher tiers available with regional pinning",
      },
      {
        value: "<6 wks",
        label: "Procurement to live",
        note: "Median across recent enterprise launches",
      },
      { value: "15 min", label: "Critical response", note: "On premium support" },
      { value: "7 yrs", label: "Audit retention", note: "Tunable per workspace" },
    ],
    useCases: [
      {
        tag: "Healthcare network",
        title: "HIPAA-bound clinic rollout",
        body: "Forty clinics, SCIM-provisioned identities, audit log streamed to enterprise SIEM, BAA signed on day one.",
        outcome: "Migrated from a legacy EHR add-on in eleven weeks.",
      },
      {
        tag: "Bank wellness",
        title: "Internal-only deployment",
        body: "Employee booking for in-office services with SSO, IP allow-list, no public access.",
        outcome: "Internal launch in seven weeks, zero security findings.",
      },
      {
        tag: "Education",
        title: "University career services",
        body: "Counsellors across twelve campuses, FERPA-aligned controls, SAML to the university IdP.",
        outcome: "Booked 47k advisory sessions in the first year.",
      },
      {
        tag: "Logistics",
        title: "Driver onboarding scheduling",
        body: "Self-service slot booking for HGV onboarding across 18 sites with custom intake forms.",
        outcome: "Reduced average onboarding time by nine days.",
      },
      {
        tag: "Government",
        title: "Citizen appointments",
        body: "Local-government appointment portal with WCAG 2.2 AA, multi-language and accessibility audit pack.",
        outcome: "Citizen-satisfaction score +28 points YoY.",
      },
      {
        tag: "Global retailer",
        title: "In-store services across regions",
        body: "Beauty consultations and personal-styling in 220 stores across EU, US and APAC with regional data pinning.",
        outcome: "Rolled out in five weeks per region.",
      },
    ],
    quote: {
      text: "Most procurement processes break vendors. QUE answered everything in a week and signed in three. Our auditors had nothing left to ask.",
      attribution: "S. Chen, CTO — Northwind Group",
    },
    compare: [
      { need: "SSO", legacy: "Add-on or absent", que: "SAML 2.0 included on enterprise" },
      { need: "SCIM provisioning", legacy: "Manual user lifecycle", que: "Automated, real-time" },
      { need: "Audit log to SIEM", legacy: "Export-only, lagged", que: "Streamed, near-real-time" },
      { need: "Data residency", legacy: "One region", que: "EU / US / APAC, regional pinning" },
      { need: "Custom MSA", legacy: "Months of legal back-and-forth", que: "Signed in a week" },
      {
        need: "Named success",
        legacy: "Shared queue",
        que: "Dedicated engineer + private channel",
      },
    ],
    faqs: [
      {
        q: "Do you sign a DPA?",
        a: "Yes. Our standard DPA is published; redlines accepted and turned around in days. Subprocessor list is published and updated on a 30-day notice cadence.",
      },
      {
        q: "Are you SOC 2 / ISO 27001 / HIPAA compliant?",
        a: "SOC 2 Type II is in progress with a recognised auditor; ISO 27001 is on our roadmap. We sign a HIPAA BAA for eligible US customers on team plans and above. Detailed status shared under NDA.",
      },
      {
        q: "Can data stay in the EU?",
        a: "Yes. Enterprise customers can pin a workspace to the EU region with EU-only data storage, processing and support. The same applies to US and APAC.",
      },
      {
        q: "Do you support SCIM and which attributes?",
        a: "Yes, SCIM 2.0 with standard user and group resources, custom attribute mapping and group-to-role sync. Documented end to end.",
      },
      {
        q: "What's your incident response?",
        a: "Documented IR playbook with severity definitions, customer notification SLAs (24h for confirmed incidents affecting your tenancy), and a published post-incident review process.",
      },
      {
        q: "Can we get a custom contract and SLA?",
        a: "Yes. Custom MSA, custom SLA (uptime, response, resolution), custom data retention and custom indemnity caps — all negotiable on enterprise.",
      },
      {
        q: "What does onboarding look like?",
        a: "Kickoff with your named success engineer, technical workshop, identity wiring, sandbox setup, migration plan, UAT, go-live and a 30-day stabilisation review. Most enterprises go live in under six weeks.",
      },
      {
        q: "Do we get a dedicated environment?",
        a: "On premium enterprise, yes. Single-tenant database, single-tenant cache, regional pinning and dedicated maintenance windows.",
      },
    ],
  },
};
