import type { BuilderTree, GlobalStyles } from "@/cms/blocks/builder-contract";
import { BUILDER_TREE_SCHEMA_VERSION } from "@/cms/blocks/builder-contract";

/**
 * Step 117: Theme Presets v2 per §U5 Card Grammar.
 *
 * Rules:
 * 1. Themes are versioned assets with version numbers.
 * 2. Each theme provides both full canonical BuilderTree structures and standalone GlobalStyles.
 * 3. Applying a theme maps tokens across the site (typography roles, colors, button styles, container widths).
 * 4. Content is preserved when applying tokens to an existing page (`applyThemeTokensToTree`).
 * 5. §U5 card grammar: name, industry, tagline, preview gradient, screenshot thumbnail, and hover actions.
 */

export interface BuilderTheme {
  key: string;
  name: string;
  industry: string;
  tagline: string;
  description: string;
  version: number;
  tier: "free" | "pro";
  previewGradient: string;
  accentColor: string;
  globalStyles: GlobalStyles;
  buildTree: (companyName?: string) => BuilderTree;
}

let _uidCounter = 0;
const uid = (prefix: string) =>
  `thm_${prefix}_${Date.now().toString(36)}_${(_uidCounter++).toString(36)}`;

export const BUILDER_THEMES: BuilderTheme[] = [
  {
    key: "coaching",
    name: "Momentum Coaching",
    industry: "Coach / Consultant",
    tagline: "High-impact personal brand with discovery call booking.",
    description:
      "Bold display typography, high-contrast action CTA buttons, and structured discovery consultation modules.",
    version: 1,
    tier: "free",
    previewGradient: "linear-gradient(135deg, #07111f 0%, #1e293b 100%)",
    accentColor: "#2F6BFF",
    globalStyles: {
      typography: {
        headingRole: "display",
        headingColor: "fg",
        bodyRole: "body",
        bodyColor: "fg-muted",
      },
      buttons: {
        bg: "accent",
        fg: "bg",
        radius: "md",
        fontWeight: "semibold",
      },
      layout: {
        containerWidth: "boxed",
        sectionGap: "lg",
      },
    },
    buildTree: (companyName = "Momentum Coaching") => ({
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
      globalStyles: {
        typography: {
          headingRole: "display",
          headingColor: "fg",
          bodyRole: "body",
          bodyColor: "fg-muted",
        },
        buttons: { bg: "accent", fg: "bg", radius: "md", fontWeight: "semibold" },
        layout: { containerWidth: "boxed", sectionGap: "lg" },
      },
      root: [
        {
          id: uid("sec_hero"),
          template: "landing",
          containerWidth: "boxed",
          gap: "lg",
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
                    title: "Get clearer on your next 90 days",
                    subtitle:
                      "Executive coaching for ambitious founders and creators. Clarity in 90 days or your money back.",
                    ctaLabel: "Book a Discovery Call",
                    ctaHref: "#booking",
                  },
                  style: {
                    fontRole: "display",
                    textAlign: "center",
                    paddingBottom: "xl",
                  },
                },
              ],
            },
          ],
        },
        {
          id: uid("sec_content"),
          template: "landing",
          containerWidth: "boxed",
          gap: "md",
          verticalAlign: "top",
          columns: [
            {
              id: uid("col_testim"),
              width: 24,
              depth: 1,
              verticalAlign: "top",
              blocks: [
                {
                  id: uid("blk_testim"),
                  type: "testimonial",
                  props: {
                    quote:
                      "Working with this program doubled our executive team's execution speed in two quarters.",
                    author: "Alex Morgan",
                    role: "Founder & CEO",
                    rating: 5,
                  },
                  style: {
                    radius: "lg",
                    shadow: "md",
                    borderWidth: "sm",
                    borderColor: "border",
                  },
                },
                {
                  id: uid("blk_cta"),
                  type: "cta",
                  props: {
                    title: "Ready to scale your leadership?",
                    body: "Schedule a free 20-minute strategic consultation with our lead partner.",
                    ctaLabel: "Reserve Consultation",
                    ctaHref: "/book",
                  },
                  style: {
                    bg: "bg-muted",
                    radius: "lg",
                    padding: "xl",
                  },
                  anchor: "booking",
                },
              ],
            },
          ],
        },
      ],
      seo: {
        title: `${companyName} | Executive & Leadership Coaching`,
        description: "1:1 executive coaching and strategy sprint for founders.",
      },
    }),
  },
  {
    key: "medspa",
    name: "Luxe Aesthetics & MedSpa",
    industry: "Clinic / MedSpa",
    tagline: "Serene aesthetic clinical site with online service booking.",
    description:
      "Soothing violet accents, refined body typography, and integrated treatment consultation booking.",
    version: 1,
    tier: "pro",
    previewGradient: "linear-gradient(135deg, #2e1065 0%, #0f172a 100%)",
    accentColor: "#7C4DFF",
    globalStyles: {
      typography: {
        headingRole: "display",
        headingColor: "fg",
        bodyRole: "body",
        bodyColor: "fg-muted",
      },
      buttons: {
        bg: "violet",
        fg: "bg",
        radius: "pill",
        fontWeight: "medium",
      },
      layout: {
        containerWidth: "boxed",
        sectionGap: "xl",
      },
    },
    buildTree: (companyName = "Luxe Aesthetics") => ({
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
      globalStyles: {
        typography: {
          headingRole: "display",
          headingColor: "fg",
          bodyRole: "body",
          bodyColor: "fg-muted",
        },
        buttons: { bg: "violet", fg: "bg", radius: "pill", fontWeight: "medium" },
        layout: { containerWidth: "boxed", sectionGap: "xl" },
      },
      root: [
        {
          id: uid("sec_medspa_hero"),
          template: "landing",
          containerWidth: "boxed",
          gap: "xl",
          verticalAlign: "center",
          columns: [
            {
              id: uid("col_medspa_hero"),
              width: 24,
              depth: 1,
              verticalAlign: "center",
              blocks: [
                {
                  id: uid("blk_medspa_hero"),
                  type: "hero",
                  props: {
                    title: "Advanced Medical Aesthetics & Wellness",
                    subtitle:
                      "Physician-led treatments designed to enhance your natural beauty with precision care.",
                    ctaLabel: "Schedule Treatment",
                    ctaHref: "#services",
                  },
                  style: {
                    textAlign: "center",
                    paddingBottom: "lg",
                  },
                },
                {
                  id: uid("blk_medspa_faq"),
                  type: "faq",
                  props: {
                    title: "Common Treatment Questions",
                    items: [
                      {
                        q: "How do I prepare for my first aesthetic consultation?",
                        a: "Arrive makeup-free with a clean skin surface and list of current skincare regimens.",
                      },
                      {
                        q: "What is the expected recovery downtime?",
                        a: "Most non-invasive treatments require zero downtime, allowing immediate resumption of daily activities.",
                      },
                    ],
                  },
                  anchor: "services",
                },
              ],
            },
          ],
        },
      ],
      seo: {
        title: `${companyName} | Medical Aesthetics & Skin Clinic`,
        description: "State-of-the-art medspa treatments and personalized aesthetic consultations.",
      },
    }),
  },
  {
    key: "contractor",
    name: "Apex Trades & Contracting",
    industry: "Contractor / Trades",
    tagline: "Reliable commercial and residential contracting site.",
    description:
      "Monospace detail accents, crisp structural borders, and instant service quote requests.",
    version: 1,
    tier: "free",
    previewGradient: "linear-gradient(135deg, #0b1528 0%, #172554 100%)",
    accentColor: "#F5A524",
    globalStyles: {
      typography: {
        headingRole: "display",
        headingColor: "fg",
        bodyRole: "mono",
        bodyColor: "fg-muted",
      },
      buttons: {
        bg: "accent",
        fg: "bg",
        radius: "sm",
        fontWeight: "bold",
      },
      layout: {
        containerWidth: "boxed",
        sectionGap: "md",
      },
    },
    buildTree: (companyName = "Apex Trades") => ({
      schema_version: BUILDER_TREE_SCHEMA_VERSION,
      globalStyles: {
        typography: {
          headingRole: "display",
          headingColor: "fg",
          bodyRole: "mono",
          bodyColor: "fg-muted",
        },
        buttons: { bg: "accent", fg: "bg", radius: "sm", fontWeight: "bold" },
        layout: { containerWidth: "boxed", sectionGap: "md" },
      },
      root: [
        {
          id: uid("sec_trades_hero"),
          template: "landing",
          containerWidth: "boxed",
          gap: "md",
          verticalAlign: "center",
          columns: [
            {
              id: uid("col_trades_hero"),
              width: 24,
              depth: 1,
              verticalAlign: "center",
              blocks: [
                {
                  id: uid("blk_trades_hero"),
                  type: "hero",
                  props: {
                    title: "Quality Construction. Built to Last.",
                    subtitle:
                      "Licensed & bonded master contractors. Accurate estimates delivered within 24 hours.",
                    ctaLabel: "Request Free Estimate",
                    ctaHref: "/contact",
                  },
                },
              ],
            },
          ],
        },
      ],
      seo: {
        title: `${companyName} | Certified Contractors`,
        description: "Master trades and construction services with free instant estimates.",
      },
    }),
  },
];

/**
 * Retrieve a theme definition by unique key.
 */
export function getBuilderTheme(key: string): BuilderTheme | undefined {
  return BUILDER_THEMES.find((t) => t.key === key);
}

/**
 * Apply a theme's design tokens (typography, button styling, layout width) across an existing BuilderTree
 * without erasing or corrupting any existing blocks.
 */
export function applyThemeTokensToTree(tree: BuilderTree, theme: BuilderTheme): BuilderTree {
  return {
    ...tree,
    globalStyles: {
      ...tree.globalStyles,
      ...theme.globalStyles,
      typography: {
        ...tree.globalStyles?.typography,
        ...theme.globalStyles.typography,
      },
      buttons: {
        ...tree.globalStyles?.buttons,
        ...theme.globalStyles.buttons,
      },
      layout: {
        ...tree.globalStyles?.layout,
        ...theme.globalStyles.layout,
      },
    },
  };
}

/**
 * Instantiate a fresh BuilderTree from a theme preset.
 */
export function instantiateThemeTree(theme: BuilderTheme, companyName?: string): BuilderTree {
  return theme.buildTree(companyName);
}
