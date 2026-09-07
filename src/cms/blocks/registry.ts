import { z } from "zod";

// =============================================================================
// Block prop schemas — locked contract for SSR renderer, future builder, future AI.
// Add a new block kind by adding an entry to `blockRegistry` and a variant to
// `BlockSchema` below. Every existing call site picks it up automatically.
// =============================================================================

export const HeroProps = z.object({
  eyebrow: z.string().max(80).optional(),
  title: z.string().min(1).max(200),
  subtitle: z.string().max(400).optional(),
  headingLevel: z.enum(["h1", "h2", "h3", "h4", "h5", "h6"]).default("h1").optional(),
  ctaLabel: z.string().max(40).optional(),
  ctaHref: z.string().max(200).optional(),
  linkTarget: z.enum(["_self", "_blank"]).optional(),
  imageUrl: z.string().max(500).optional(),
  imageAlt: z.string().max(200).optional(),
  mediaId: z.string().uuid().optional(),
  videoUrl: z.string().max(500).optional(),
  align: z.enum(["center", "left"]).optional(),
});

export const RichTextProps = z.object({
  // Rendered as plain text paragraphs (split on \n\n). NOT raw HTML — avoids XSS.
  body: z.string().max(20000),
  format: z.enum(["plain", "markdown", "rich"]).optional(),
});

export const FeatureGridProps = z.object({
  title: z.string().max(120).optional(),
  eyebrow: z.string().max(80).optional(),
  features: z
    .array(z.object({ title: z.string().min(1).max(120), description: z.string().max(400) }))
    .max(12),
});

export const ServicesListProps = z.object({
  title: z.string().max(120).optional(),
  eyebrow: z.string().max(80).optional(),
});

export const StaffListProps = z.object({
  title: z.string().max(120).optional(),
  eyebrow: z.string().max(80).optional(),
});

export const GalleryProps = z.object({
  title: z.string().max(120).optional(),
  eyebrow: z.string().max(80).optional(),
});

export const FAQProps = z.object({
  title: z.string().max(120).optional(),
  eyebrow: z.string().max(80).optional(),
  items: z
    .array(z.object({ q: z.string().min(1).max(200), a: z.string().min(1).max(2000) }))
    .max(30),
});

export const CTAProps = z.object({
  title: z.string().min(1).max(200),
  headingLevel: z.enum(["h1", "h2", "h3", "h4", "h5", "h6"]).default("h2").optional(),
  body: z.string().max(400).optional(),
  ctaLabel: z.string().min(1).max(40),
  ctaHref: z.string().max(200),
  linkTarget: z.enum(["_self", "_blank"]).optional(),
  imageUrl: z.string().max(500).optional(),
  imageAlt: z.string().max(200).optional(),
  mediaId: z.string().uuid().optional(),
});

export const BookingWidgetProps = z.object({
  title: z.string().max(120).optional(),
  body: z.string().max(400).optional(),
});

export const FormFieldSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(40)
    .regex(/^[a-z][a-z0-9_]*$/i, "letters, numbers, underscore"),
  label: z.string().min(1).max(80),
  type: z.enum(["text", "email", "tel", "textarea"]),
  required: z.boolean().optional(),
  placeholder: z.string().max(120).optional(),
});
export type FormField = z.infer<typeof FormFieldSchema>;

export const FormBlockProps = z.object({
  title: z.string().max(120).optional(),
  eyebrow: z.string().max(80).optional(),
  description: z.string().max(400).optional(),
  submitLabel: z.string().min(1).max(40).default("Send"),
  successMessage: z.string().max(200).default("Thanks — we'll be in touch shortly."),
  formName: z.string().max(60).optional(),
  fields: z.array(FormFieldSchema).min(1).max(12),
});

export const ShortcodeProps = z.object({
  // One shortcode per line, e.g. [booking], [services title="Menu"], [faq],
  // [staff], [gallery], [cta label="Book" href="/book"], [html]<div/>[/html]
  code: z.string().min(1).max(4000),
});

// Closed registry. AI/builder must pick from this map.

// =============================================================================
// Design tokens + categories (TODO.md step 77, §U4 panel contract).
// Step 77: closed design-token vocabulary for style overrides; the inspector
// can offer a controlled palette; anything outside the set is rejected at
// parse time and surfaced in the rejection reason (Step 79).
// =============================================================================

export const ColorTokenSchema = z.enum([
  "fg",
  "fg-muted",
  "fg-subtle",
  "bg",
  "bg-elevated",
  "bg-overlay",
  "accent",
  "accent-soft",
  "accent-strong",
  "success",
  "warning",
  "danger",
]);
export type ColorToken = z.infer<typeof ColorTokenSchema>;

export const SpacingTokenSchema = z.enum(["xs", "sm", "md", "lg", "xl", "2xl", "3xl"]);
export type SpacingToken = z.infer<typeof SpacingTokenSchema>;

export const RadiusTokenSchema = z.enum(["none", "sm", "md", "lg", "xl", "pill"]);
export type RadiusToken = z.infer<typeof RadiusTokenSchema>;

export const ShadowTokenSchema = z.enum(["none", "sm", "md", "lg", "xl", "inner"]);
export type ShadowToken = z.infer<typeof ShadowTokenSchema>;

export const BlockStyleSchema = z.object({
  bg: ColorTokenSchema.optional(),
  fg: ColorTokenSchema.optional(),
  padding: SpacingTokenSchema.optional(),
  margin: SpacingTokenSchema.optional(),
  radius: RadiusTokenSchema.optional(),
  shadow: ShadowTokenSchema.optional(),
  align: z.enum(["start", "center", "end"]).optional(),
});
export type BlockStyle = z.infer<typeof BlockStyleSchema>;

export type BlockCategory = "Layout" | "Basic" | "Media" | "Content" | "Booking";
export const BLOCK_CATEGORY_ORDER: BlockCategory[] = [
  "Layout",
  "Basic",
  "Media",
  "Content",
  "Booking",
];

export const blockRegistry = {
  hero: {
    schema: HeroProps,
    description: "Large headline with optional subtitle and CTA.",
    default: { title: "Headline" } satisfies z.infer<typeof HeroProps>,
    category: "Basic",
    icon: "home",
  },
  richText: {
    schema: RichTextProps,
    description: "Plain-text paragraphs.",
    default: { body: "Write something…" } satisfies z.infer<typeof RichTextProps>,
    category: "Content",
    icon: "file-text",
  },
  featureGrid: {
    schema: FeatureGridProps,
    description: "Grid of titled feature cards.",
    default: { features: [] } satisfies z.infer<typeof FeatureGridProps>,
    category: "Content",
    icon: "layout-grid",
  },
  servicesList: {
    schema: ServicesListProps,
    description: "Renders this tenant's active services.",
    default: { title: "Services" } satisfies z.infer<typeof ServicesListProps>,
    category: "Content",
    icon: "list-todo",
  },
  staffList: {
    schema: StaffListProps,
    description: "Renders this tenant's staff members.",
    default: { title: "Our team" } satisfies z.infer<typeof StaffListProps>,
    category: "Content",
    icon: "users",
  },
  gallery: {
    schema: GalleryProps,
    description: "Renders this tenant's gallery images.",
    default: { title: "Gallery" } satisfies z.infer<typeof GalleryProps>,
    category: "Media",
    icon: "layers",
  },
  faq: {
    schema: FAQProps,
    description: "Q&A list.",
    default: { items: [] } satisfies z.infer<typeof FAQProps>,
    category: "Content",
    icon: "message-quote",
  },
  cta: {
    schema: CTAProps,
    description: "Call-to-action panel with a button.",
    default: { title: "Ready?", ctaLabel: "Start with QUE", ctaHref: "#" } satisfies z.infer<
      typeof CTAProps
    >,
    category: "Basic",
    icon: "zap",
  },
  bookingWidget: {
    schema: BookingWidgetProps,
    description: "Inline booking entry-point card.",
    default: { title: "Book an appointment" } satisfies z.infer<typeof BookingWidgetProps>,
    category: "Booking",
    icon: "calendar",
  },
  form: {
    schema: FormBlockProps,
    description: "Contact form. Submissions land in your dashboard inbox.",
    default: {
      title: "Get in touch",
      submitLabel: "Send",
      successMessage: "Thanks — we'll be in touch shortly.",
      fields: [
        { name: "name", label: "Your name", type: "text", required: true },
        { name: "email", label: "Email", type: "email", required: true },
        { name: "message", label: "Message", type: "textarea", required: true },
      ],
    } satisfies z.infer<typeof FormBlockProps>,
    category: "Content",
    icon: "clipboard-list",
  },
  shortcode: {
    schema: ShortcodeProps,
    description: "Embed widgets via WordPress-style shortcodes ([booking], [services], [faq]…).",
    default: { code: "[booking]" } satisfies z.infer<typeof ShortcodeProps>,
    category: "Basic",
    icon: "external-link",
  },
} as const;

export type BlockKind = keyof typeof blockRegistry;

export const BlockSchema = z.discriminatedUnion("type", [
  z.object({ id: z.string().min(1), type: z.literal("hero"), props: HeroProps }),
  z.object({ id: z.string().min(1), type: z.literal("richText"), props: RichTextProps }),
  z.object({ id: z.string().min(1), type: z.literal("featureGrid"), props: FeatureGridProps }),
  z.object({ id: z.string().min(1), type: z.literal("servicesList"), props: ServicesListProps }),
  z.object({ id: z.string().min(1), type: z.literal("staffList"), props: StaffListProps }),
  z.object({ id: z.string().min(1), type: z.literal("gallery"), props: GalleryProps }),
  z.object({ id: z.string().min(1), type: z.literal("faq"), props: FAQProps }),
  z.object({ id: z.string().min(1), type: z.literal("cta"), props: CTAProps }),
  z.object({ id: z.string().min(1), type: z.literal("bookingWidget"), props: BookingWidgetProps }),
  z.object({ id: z.string().min(1), type: z.literal("form"), props: FormBlockProps }),
  z.object({ id: z.string().min(1), type: z.literal("shortcode"), props: ShortcodeProps }),
]);

export type Block = z.infer<typeof BlockSchema>;
export const BlocksSchema = z.array(BlockSchema).max(200);

export const SeoSchema = z.object({
  title: z.string().max(120).optional(),
  description: z.string().max(300).optional(),
  ogImage: z.string().max(500).optional(),
});
export type Seo = z.infer<typeof SeoSchema>;

// Block kinds that need ambient tenant data fetched alongside the page.
export function blocksNeed(blocks: Block[]) {
  const kinds = new Set(blocks.map((b) => b.type));
  const sc = blocks
    .filter((b): b is Extract<Block, { type: "shortcode" }> => b.type === "shortcode")
    .map((b) => b.props.code)
    .join(" ");
  return {
    services: kinds.has("servicesList") || /\[services\b/i.test(sc),
    staff: kinds.has("staffList") || /\[staff\b/i.test(sc),
    gallery: kinds.has("gallery") || /\[gallery\b/i.test(sc),
  };
}
