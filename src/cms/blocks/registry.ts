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
  ctaLabel: z.string().max(40).optional(),
  ctaHref: z.string().max(200).optional(),
  imageUrl: z.string().max(500).optional(),
  align: z.enum(["center", "left"]).optional(),
});

export const RichTextProps = z.object({
  // Rendered as plain text paragraphs (split on \n\n). NOT raw HTML — avoids XSS.
  body: z.string().max(20000),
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
  body: z.string().max(400).optional(),
  ctaLabel: z.string().min(1).max(40),
  ctaHref: z.string().min(1).max(200),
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
export const blockRegistry = {
  hero: {
    schema: HeroProps,
    description: "Large headline with optional subtitle and CTA.",
    default: { title: "Headline" } satisfies z.infer<typeof HeroProps>,
  },
  richText: {
    schema: RichTextProps,
    description: "Plain-text paragraphs.",
    default: { body: "Write something…" } satisfies z.infer<typeof RichTextProps>,
  },
  featureGrid: {
    schema: FeatureGridProps,
    description: "Grid of titled feature cards.",
    default: { features: [] } satisfies z.infer<typeof FeatureGridProps>,
  },
  servicesList: {
    schema: ServicesListProps,
    description: "Renders this tenant's active services.",
    default: { title: "Services" } satisfies z.infer<typeof ServicesListProps>,
  },
  staffList: {
    schema: StaffListProps,
    description: "Renders this tenant's staff members.",
    default: { title: "Our team" } satisfies z.infer<typeof StaffListProps>,
  },
  gallery: {
    schema: GalleryProps,
    description: "Renders this tenant's gallery images.",
    default: { title: "Gallery" } satisfies z.infer<typeof GalleryProps>,
  },
  faq: {
    schema: FAQProps,
    description: "Q&A list.",
    default: { items: [] } satisfies z.infer<typeof FAQProps>,
  },
  cta: {
    schema: CTAProps,
    description: "Call-to-action panel with a button.",
    default: { title: "Ready?", ctaLabel: "Start with QUE", ctaHref: "#" } satisfies z.infer<
      typeof CTAProps
    >,
  },
  bookingWidget: {
    schema: BookingWidgetProps,
    description: "Inline booking entry-point card.",
    default: { title: "Book an appointment" } satisfies z.infer<typeof BookingWidgetProps>,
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
  },
  shortcode: {
    schema: ShortcodeProps,
    description: "Embed widgets via WordPress-style shortcodes ([booking], [services], [faq]…).",
    default: { code: "[booking]" } satisfies z.infer<typeof ShortcodeProps>,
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
