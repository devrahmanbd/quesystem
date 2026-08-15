// Industry themes for the page builder. Each theme is a flat list of blocks
// matching the Block union in src/routes/_authenticated/dashboard/builder/$id.tsx.
// Blocks intentionally use only the existing widget palette so they render today.

let _i = 0;
const uid = () => `b_${Date.now().toString(36)}_${(_i++).toString(36)}`;

type Block = any;
type Tree = { sections: Block[] };

function hero(title: string, sub: string, cta: string = "Start with QUE") {
  return [
    { id: uid(), type: "heading", text: title, level: 1 },
    { id: uid(), type: "text", text: sub },
    { id: uid(), type: "button", label: cta, href: "#contact", variant: "primary" },
    { id: uid(), type: "spacer", height: 48 },
  ];
}
function services(heading: string, items: { q: string; a: string }[]) {
  return [
    { id: uid(), type: "heading", text: heading, level: 2 },
    { id: uid(), type: "faq", items },
    { id: uid(), type: "spacer", height: 32 },
  ];
}
function testimonialsBlock(quotes: { quote: string; author: string; role?: string }[]) {
  return [
    { id: uid(), type: "heading", text: "What people say", level: 2 },
    ...quotes.map((q) => ({ id: uid(), type: "testimonial", rating: 5, ...q })),
    { id: uid(), type: "spacer", height: 32 },
  ];
}
function contactBlock(formTitle = "Book a free consultation") {
  return [
    { id: uid(), type: "heading", text: "Get in touch", level: 2 },
    { id: uid(), type: "lead_form", title: formTitle },
    { id: uid(), type: "newsletter", title: "Subscribe for updates", cta: "Subscribe" },
  ];
}
function footerBlock(brand: string) {
  return [
    {
      id: uid(),
      type: "footer",
      columns: [
        {
          heading: "Company",
          links: [
            { label: "About", href: "/about" },
            { label: "Contact", href: "#contact" },
          ],
        },
        {
          heading: "Legal",
          links: [
            { label: "Privacy", href: "/legal/privacy" },
            { label: "Terms", href: "/legal/terms" },
          ],
        },
      ],
    },
    {
      id: uid(),
      type: "social_links",
      links: [
        { network: "Instagram", url: "" },
        { network: "LinkedIn", url: "" },
        { network: "Facebook", url: "" },
      ],
    },
    {
      id: uid(),
      type: "copyright",
      text: `© ${new Date().getFullYear()} ${brand}. All rights reserved.`,
    },
  ];
}

export type BuilderTheme = {
  key: string;
  name: string;
  industry: string;
  tagline: string;
  tier?: "free" | "pro";
  build: () => Tree;
};

export const BUILDER_THEMES: BuilderTheme[] = [
  {
    key: "coaching",
    name: "Momentum Coaching",
    industry: "Coach / Consultant",
    tagline: "Personal brand site with discovery call booking.",
    build: () => ({
      sections: [
        ...hero(
          "Get clearer on your next 90 days",
          "1:1 coaching for founders, leaders, and ambitious creators. Clarity in 90 days or your money back.",
          "Book a discovery call",
        ),
        ...services("Programs", [
          {
            q: "Clarity Sprint (4 weeks)",
            a: "Cut through noise, define a 90-day plan, and ship your first wins.",
          },
          {
            q: "Leadership Accelerator (12 weeks)",
            a: "Manager → executive. Frameworks, role-plays, accountability.",
          },
          {
            q: "VIP Day",
            a: "One intensive day. Strategy, audit, deliverables you can use Monday.",
          },
        ]),
        ...testimonialsBlock([
          { quote: "Doubled my revenue in two quarters.", author: "Alex P.", role: "Founder" },
          {
            quote: "The accountability changed everything.",
            author: "Maya R.",
            role: "VP Product",
          },
        ]),
        ...contactBlock("Book a free 20-min call"),
        ...footerBlock("Momentum Coaching"),
      ],
    }),
  },
  {
    key: "roofer",
    name: "Apex Roofing Co.",
    industry: "Roofer / Trades",
    tagline: "Local contractor site with instant quote requests.",
    build: () => ({
      sections: [
        ...hero(
          "Roofs done right. The first time.",
          "Licensed & insured roofing across the region. Free inspections within 24 hours.",
          "Request free quote",
        ),
        ...services("What we do", [
          { q: "Roof replacement", a: "Asphalt, metal, tile. 25-year workmanship warranty." },
          {
            q: "Storm & leak repair",
            a: "Emergency tarping, insurance claim help, same-week repair.",
          },
          {
            q: "Inspections & maintenance",
            a: "Annual checks, gutter cleaning, preventative care.",
          },
        ]),
        ...testimonialsBlock([
          {
            quote: "Showed up on time and finished early. Spotless.",
            author: "Dan M.",
            role: "Homeowner",
          },
          {
            quote: "Handled the insurance paperwork for us.",
            author: "Sara L.",
            role: "Homeowner",
          },
        ]),
        {
          id: uid(),
          type: "map",
          branches: [
            { label: "HQ — Springfield", address: "123 Main St, Springfield" },
            { label: "Service: 50-mile radius", address: "" },
          ],
        },
        ...contactBlock("Request a free roof inspection"),
        ...footerBlock("Apex Roofing"),
      ],
    }),
  },
  {
    key: "cleaner",
    name: "Sparkle Cleaning",
    industry: "Cleaning service",
    tagline: "Recurring residential & commercial cleaning bookings.",
    build: () => ({
      sections: [
        ...hero(
          "A spotless home, on your schedule",
          "Trusted, background-checked cleaners. Weekly, biweekly, or one-time deep cleans.",
          "Book a clean",
        ),
        ...services("Our services", [
          { q: "Standard clean", a: "Dust, vacuum, mop, kitchens, bathrooms." },
          { q: "Deep clean", a: "Inside appliances, baseboards, blinds, detailed scrub." },
          { q: "Move-in / move-out", a: "Top-to-bottom prep, walls wiped, ready-for-keys finish." },
          { q: "Commercial", a: "Offices, retail, after-hours nightly service." },
        ]),
        ...testimonialsBlock([
          { quote: "My place has never looked this good.", author: "Priya K." },
          { quote: "Friendly, fast, fair pricing.", author: "Tom B." },
        ]),
        ...contactBlock("Book your first clean"),
        ...footerBlock("Sparkle Cleaning"),
      ],
    }),
  },
  {
    key: "event",
    name: "Skyline Events",
    industry: "Event organizer",
    tagline: "Ticketed event landing page with RSVP capture.",
    build: () => ({
      sections: [
        ...hero(
          "Skyline Summit 2026",
          "Two days. Twelve speakers. One unforgettable city rooftop. October 10–11.",
          "Reserve your seat",
        ),
        ...services("Agenda highlights", [
          { q: "Day 1 — Keynotes", a: "Industry leaders share what's next." },
          { q: "Day 1 — Workshops", a: "Hands-on small-group sessions." },
          { q: "Day 2 — Networking", a: "Curated 1:1 intros and rooftop reception." },
        ]),
        {
          id: uid(),
          type: "archive",
          source: "events",
          limit: 6,
          title: "Other upcoming events",
        },
        ...testimonialsBlock([
          {
            quote: "Best industry event I attended this year.",
            author: "Jamie W.",
            role: "Attendee 2025",
          },
          { quote: "Worth every minute.", author: "Carlos D.", role: "Speaker 2025" },
        ]),
        ...contactBlock("Save my spot"),
        ...footerBlock("Skyline Events"),
      ],
    }),
  },
  {
    key: "hospital",
    name: "Northgate Health",
    industry: "Hospital / Clinic",
    tagline: "Multi-department clinic site with appointment booking.",
    tier: "pro",

    build: () => ({
      sections: [
        ...hero(
          "Care that puts you first",
          "Compassionate, evidence-based medicine across 14 specialties. Same-day appointments available.",
          "Book appointment",
        ),
        ...services("Departments", [
          { q: "Family medicine", a: "Primary care for every age." },
          { q: "Pediatrics", a: "Newborn to teen — well visits and urgent care." },
          { q: "Cardiology", a: "Diagnostics, imaging, and ongoing heart care." },
          { q: "Women's health", a: "OB/GYN, screening, and prenatal care." },
        ]),
        {
          id: uid(),
          type: "faq",
          items: [
            {
              q: "Do you accept my insurance?",
              a: "We accept most major plans. Call us to verify.",
            },
            { q: "How fast can I be seen?", a: "Same-day urgent slots; routine within 48 hours." },
            { q: "Is telehealth available?", a: "Yes — most specialties offer virtual visits." },
          ],
        },
        {
          id: uid(),
          type: "map",
          branches: [
            { label: "Northgate Main Campus", address: "500 Health Way" },
            { label: "Westside Clinic", address: "22 Oak Ave" },
            { label: "Eastside Pediatrics", address: "9 Elm St" },
          ],
        },
        ...contactBlock("Request appointment"),
        ...footerBlock("Northgate Health"),
      ],
    }),
  },
  {
    key: "lawyer",
    name: "Hartwell & Associates",
    industry: "Law firm",
    tagline: "Trusted, conservative law-firm site with consultation booking.",
    tier: "pro",

    build: () => ({
      sections: [
        ...hero(
          "Trusted counsel. Decisive results.",
          "Three decades defending businesses and families across corporate, family, and immigration law.",
          "Schedule a consultation",
        ),
        ...services("Practice areas", [
          { q: "Corporate & contracts", a: "Formation, M&A, contracts, disputes." },
          { q: "Family law", a: "Divorce, custody, estate planning." },
          { q: "Immigration", a: "Visas, green cards, naturalization." },
          { q: "Real estate", a: "Closings, leasing, zoning, title disputes." },
        ]),
        ...testimonialsBlock([
          { quote: "Steady hand through a difficult case.", author: "R. Okafor", role: "Client" },
          { quote: "Clear communication start to finish.", author: "L. Tanaka", role: "Client" },
        ]),
        {
          id: uid(),
          type: "faq",
          items: [
            { q: "Do you offer free consultations?", a: "Yes — 30 minutes, no obligation." },
            {
              q: "How are fees structured?",
              a: "Hourly, flat fee, or contingency depending on matter.",
            },
          ],
        },
        ...contactBlock("Request a confidential consultation"),
        ...footerBlock("Hartwell & Associates"),
      ],
    }),
  },
];

export function getBuilderTheme(key: string): BuilderTheme | undefined {
  return BUILDER_THEMES.find((t) => t.key === key);
}
