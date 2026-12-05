import type { BuilderTree } from "@/cms/blocks/builder-contract";
import {
  BUILDER_TREE_SCHEMA_VERSION,
  createDefaultGlobalStyles,
} from "@/cms/blocks/builder-contract";

/**
 * Step 129: Starter Template Library per §U3 Pattern-Chooser.
 *
 * Curated, versioned `builder_json` assets seeded per company.
 * Templates: Home, About, Services, Contact, Pricing, Coming-Soon.
 * Each template includes a preview card (mini render + name + description).
 */

export interface StarterTemplate {
  key: string;
  name: string;
  category: "home" | "about" | "services" | "contact" | "pricing" | "coming-soon";
  description: string;
  version: number;
  previewGradient: string;
  buildTree: (companyName?: string) => BuilderTree;
}

let _tplCounter = 0;
const uid = (prefix: string) =>
  `tpl_${prefix}_${Date.now().toString(36)}_${(_tplCounter++).toString(36)}`;

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    key: "starter_home",
    name: "Homepage Standard",
    category: "home",
    description:
      "Full-fidelity landing layout with hero, service highlights, social proof, and booking callout.",
    version: 1,
    previewGradient: "linear-gradient(135deg, #07111f 0%, #1e293b 100%)",
    buildTree: (companyName = "Aura Studio") => ({
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
      globalStyles: createDefaultGlobalStyles(),
      root: [
        {
          id: uid("sec_hero"),
          template: "landing",
          containerWidth: "boxed",
          gap: "md",
          verticalAlign: "center",
          columns: [
            {
              id: uid("col_hero"),
              width: 24,
              depth: 1,
              verticalAlign: "center",
              blocks: [
                {
                  id: uid("blk_hero"),
                  type: "hero",
                  props: {
                    eyebrow: "Welcome",
                    title: `Welcome to ${companyName}`,
                    subtitle:
                      "Experience clinical craftsmanship, tailored care, and verified excellence.",
                    ctaLabel: "Schedule Appointment",
                    ctaHref: "/book",
                  },
                  style: { bg: "bg-muted", color: "fg", paddingTop: "2xl", paddingBottom: "2xl" },
                },
              ],
            },
          ],
        },
        {
          id: uid("sec_services"),
          template: "landing",
          containerWidth: "boxed",
          gap: "md",
          columns: [
            {
              id: uid("col_services"),
              width: 24,
              depth: 1,
              blocks: [
                {
                  id: uid("blk_services"),
                  type: "servicesList",
                  props: {
                    title: "Our Signature Services",
                    eyebrow: "What We Offer",
                  },
                },
              ],
            },
          ],
        },
      ],
      seo: {
        title: `${companyName} | Official Website`,
        description: `Welcome to ${companyName}. Discover signature services and schedule appointments online.`,
      },
    }),
  },
  {
    key: "starter_about",
    name: "About & Team",
    category: "about",
    description: "Editorial narrative section paired with physician and provider staff profiles.",
    version: 1,
    previewGradient: "linear-gradient(135deg, #0f172a 0%, #334155 100%)",
    buildTree: (companyName = "Aura Studio") => ({
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
      globalStyles: createDefaultGlobalStyles(),
      root: [
        {
          id: uid("sec_about_hero"),
          template: "about",
          containerWidth: "boxed",
          gap: "md",
          columns: [
            {
              id: uid("col_about_hero"),
              width: 24,
              depth: 1,
              blocks: [
                {
                  id: uid("blk_about_hero"),
                  type: "hero",
                  props: {
                    eyebrow: "Our Heritage",
                    title: `The Story of ${companyName}`,
                    subtitle:
                      "Built on rigorous scientific foundations and relentless commitment to patient outcomes.",
                  },
                  style: { bg: "bg-muted", color: "fg", paddingTop: "xl", paddingBottom: "xl" },
                },
                {
                  id: uid("blk_about_staff"),
                  type: "staffList",
                  props: {
                    title: "Meet the Specialists",
                    eyebrow: "Clinical Leadership",
                  },
                },
              ],
            },
          ],
        },
      ],
      seo: {
        title: `About Us | ${companyName}`,
        description: `Learn about the clinical team and mission behind ${companyName}.`,
      },
    }),
  },
  {
    key: "starter_services",
    name: "Services & Treatment Menu",
    category: "services",
    description: "Transparent pricing and treatment catalog with booking actions.",
    version: 1,
    previewGradient: "linear-gradient(135deg, #022c22 0%, #064e3b 100%)",
    buildTree: (companyName = "Aura Studio") => ({
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
      globalStyles: createDefaultGlobalStyles(),
      root: [
        {
          id: uid("sec_srv"),
          template: "landing",
          containerWidth: "boxed",
          gap: "md",
          columns: [
            {
              id: uid("col_srv"),
              width: 24,
              depth: 1,
              blocks: [
                {
                  id: uid("blk_srv_hero"),
                  type: "hero",
                  props: {
                    eyebrow: "Treatments",
                    title: "Comprehensive Treatment Offerings",
                    subtitle: "Transparent durations, pricing, and certified clinical providers.",
                  },
                  style: { bg: "bg-muted", color: "fg", paddingTop: "xl", paddingBottom: "xl" },
                },
                {
                  id: uid("blk_srv_list"),
                  type: "servicesList",
                  props: {
                    title: "All Available Services",
                  },
                },
              ],
            },
          ],
        },
      ],
      seo: {
        title: `Services & Menu | ${companyName}`,
        description: `Explore all treatments, service details, and transparent rates at ${companyName}.`,
      },
    }),
  },
  {
    key: "starter_contact",
    name: "Contact & Location",
    category: "contact",
    description: "Inquiry contact form with operating hours, FAQs, and fast booking button.",
    version: 1,
    previewGradient: "linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)",
    buildTree: (companyName = "Aura Studio") => ({
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
      globalStyles: createDefaultGlobalStyles(),
      root: [
        {
          id: uid("sec_contact"),
          template: "contact",
          containerWidth: "boxed",
          gap: "md",
          columns: [
            {
              id: uid("col_contact"),
              width: 24,
              depth: 1,
              blocks: [
                {
                  id: uid("blk_contact_hero"),
                  type: "hero",
                  props: {
                    eyebrow: "Connect",
                    title: "Get in Touch With Our Team",
                    subtitle:
                      "Have questions about our procedures or scheduling? We're here to assist.",
                  },
                  style: { bg: "bg-muted", color: "fg", paddingTop: "xl", paddingBottom: "xl" },
                },
                {
                  id: uid("blk_contact_faq"),
                  type: "faq",
                  props: {
                    title: "Common Inquiries",
                    items: [
                      {
                        q: "What is your cancellation policy?",
                        a: "We ask for 24 hours notice for standard appointment adjustments.",
                      },
                    ],
                  },
                },
              ],
            },
          ],
        },
      ],
      seo: {
        title: `Contact | ${companyName}`,
        description: `Reach the team at ${companyName}. Hours, FAQs, and appointment inquiries.`,
      },
    }),
  },
  {
    key: "starter_pricing",
    name: "Pricing & Memberships",
    category: "pricing",
    description: "Structured comparison of tiers, memberships, or single-session packages.",
    version: 1,
    previewGradient: "linear-gradient(135deg, #3b0764 0%, #581c87 100%)",
    buildTree: (companyName = "Aura Studio") => ({
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
      globalStyles: createDefaultGlobalStyles(),
      root: [
        {
          id: uid("sec_pricing"),
          template: "landing",
          containerWidth: "boxed",
          gap: "md",
          columns: [
            {
              id: uid("col_pricing"),
              width: 24,
              depth: 1,
              blocks: [
                {
                  id: uid("blk_pricing_hero"),
                  type: "hero",
                  props: {
                    eyebrow: "Memberships & Pricing",
                    title: "Transparent Care. No Hidden Fees.",
                    subtitle:
                      "Choose from monthly wellness tiers or pay-as-you-go clinical packages.",
                    ctaLabel: "View All Plans",
                    ctaHref: "#plans",
                  },
                  style: { bg: "bg-muted", color: "fg", paddingTop: "xl", paddingBottom: "xl" },
                },
                {
                  id: uid("blk_pricing_cta"),
                  type: "cta",
                  props: {
                    title: "Schedule your consultation",
                    body: "Book your initial consultation online in less than 2 minutes.",
                    ctaLabel: "Book Now",
                    ctaHref: "/book",
                  },
                  style: { bg: "bg-muted", color: "fg" },
                },
              ],
            },
          ],
        },
      ],
      seo: {
        title: `Pricing & Plans | ${companyName}`,
        description: `View rates, packages, and membership tiers at ${companyName}.`,
      },
    }),
  },
  {
    key: "starter_coming_soon",
    name: "Coming Soon & Pre-Launch",
    category: "coming-soon",
    description:
      "High-impact countdown and announcement layout for new location openings or launches.",
    version: 1,
    previewGradient: "linear-gradient(135deg, #18181b 0%, #27272a 100%)",
    buildTree: (companyName = "Aura Studio") => ({
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
      globalStyles: createDefaultGlobalStyles(),
      root: [
        {
          id: uid("sec_soon"),
          template: "landing",
          containerWidth: "narrow",
          gap: "lg",
          columns: [
            {
              id: uid("col_soon"),
              width: 24,
              depth: 1,
              blocks: [
                {
                  id: uid("blk_soon_hero"),
                  type: "hero",
                  props: {
                    eyebrow: "Opening Soon",
                    title: `Something Exceptional is Coming to ${companyName}`,
                    subtitle:
                      "We are putting the finishing touches on our new clinical sanctuary. Subscribe for early access privileges.",
                    ctaLabel: "Join Waitlist",
                    ctaHref: "/contact",
                  },
                  style: { bg: "bg-muted", color: "fg", paddingTop: "2xl", paddingBottom: "2xl" },
                },
              ],
            },
          ],
        },
      ],
      seo: {
        title: `Coming Soon | ${companyName}`,
        description: `${companyName} is launching soon. Join the priority waitlist.`,
      },
    }),
  },
];

export function getStarterTemplate(keyOrCategory: string): StarterTemplate | undefined {
  return (
    STARTER_TEMPLATES.find((t) => t.key === keyOrCategory) ??
    STARTER_TEMPLATES.find((t) => t.category === keyOrCategory) ??
    STARTER_TEMPLATES.find((t) => t.key === `starter_${keyOrCategory}`)
  );
}
