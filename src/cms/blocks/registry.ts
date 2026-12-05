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

export const GalleryImageItemSchema = z.object({
  id: z.string().optional(),
  url: z.string().min(1).max(500),
  alt: z.string().max(200).default(""),
  caption: z.string().max(300).optional(),
  mediaId: z.string().uuid().optional(),
  aspectRatio: z.enum(["1:1", "4:3", "16:9", "auto"]).default("auto").optional(),
});
export type GalleryImageItem = z.infer<typeof GalleryImageItemSchema>;

export const GalleryProps = z.object({
  title: z.string().max(120).optional(),
  eyebrow: z.string().max(80).optional(),
  images: z.array(GalleryImageItemSchema).max(48).default([]).optional(),
  columns: z.enum(["2", "3", "4", "auto"]).default("3").optional(),
  gap: z.enum(["sm", "md", "lg"]).default("md").optional(),
});

export const VideoProps = z.object({
  url: z.string().min(1).max(500),
  title: z.string().max(120).optional(),
  aspectRatio: z.enum(["16:9", "4:3", "1:1", "21:9"]).default("16:9").optional(),
  autoplay: z.boolean().default(false).optional(),
  loop: z.boolean().default(false).optional(),
  controls: z.boolean().default(true).optional(),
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
  eyebrow: z.string().max(80).optional(),
  body: z.string().max(400).optional(),
  ctaLabel: z.string().min(1).max(40),
  ctaHref: z.string().max(200),
  secondaryLabel: z.string().max(40).optional(),
  secondaryHref: z.string().max(200).optional(),
  linkTarget: z.enum(["_self", "_blank"]).optional(),
  imageUrl: z.string().max(500).optional(),
  imageAlt: z.string().max(200).optional(),
  mediaId: z.string().uuid().optional(),
  variant: z.enum(["boxed", "gradient", "minimal"]).default("boxed").optional(),
  align: z.enum(["left", "center", "right"]).default("center").optional(),
});

export const BookingWidgetProps = z.object({
  title: z.string().max(120).optional(),
  body: z.string().max(400).optional(),
  mode: z.enum(["servicePicker", "link", "embed"]).default("servicePicker").optional(),
  selectedServiceId: z.string().uuid().optional(),
  buttonLabel: z.string().max(60).default("Book an appointment").optional(),
  publicationId: z.string().uuid().optional(),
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
  formId: z.string().uuid().optional(),
  formSlug: z.string().max(80).optional(),
  consentLabel: z.string().max(240).optional(),
  consentRequired: z.boolean().default(false).optional(),
  fields: z.array(FormFieldSchema).min(1).max(12),
});

export const PostsProps = z.object({
  title: z.string().max(120).optional(),
  eyebrow: z.string().max(80).optional(),
  layout: z.enum(["grid", "list"]).default("grid").optional(),
  columns: z.enum(["2", "3", "4"]).default("3").optional(),
  count: z.number().int().min(1).max(20).default(6).optional(),
  category: z.string().max(60).optional(),
  showExcerpt: z.boolean().default(true).optional(),
  showDate: z.boolean().default(true).optional(),
  readMoreLabel: z.string().max(40).default("Read article →").optional(),
});

export const TestimonialProps = z.object({
  quote: z.string().min(1).max(1000),
  author: z.string().min(1).max(100),
  role: z.string().max(100).optional(),
  company: z.string().max(100).optional(),
  avatarUrl: z.string().max(500).optional(),
  rating: z.number().int().min(1).max(5).optional(),
  layout: z.enum(["card", "quote", "minimal"]).default("card").optional(),
});

export const AccordionItemSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(1).max(200),
  content: z.string().min(1).max(4000),
});
export type AccordionItem = z.infer<typeof AccordionItemSchema>;

export const AccordionProps = z.object({
  title: z.string().max(120).optional(),
  eyebrow: z.string().max(80).optional(),
  items: z.array(AccordionItemSchema).min(1).max(20),
  allowMultiple: z.boolean().default(false).optional(),
});

export const TabItemSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(60),
  content: z.string().min(1).max(4000),
  icon: z.string().max(40).optional(),
});
export type TabItem = z.infer<typeof TabItemSchema>;

export const TabsProps = z.object({
  items: z.array(TabItemSchema).min(1).max(8),
  defaultTab: z.string().max(64).optional(),
  align: z.enum(["left", "center", "right"]).default("left").optional(),
});

export const ShortcodeProps = z.object({
  // One shortcode per line, e.g. [booking], [services title="Menu"], [faq],
  // [staff], [gallery], [cta label="Book" href="/book"], [html]<div/>[/html]
  code: z.string().min(1).max(4000),
});

// ── Step 105: Core elemental widgets ──────────────────────────────────────────

export const HeadingProps = z.object({
  text: z.string().min(1).max(300),
  level: z.enum(["h1", "h2", "h3", "h4", "h5", "h6"]).default("h2"),
  align: z.enum(["left", "center", "right"]).default("left").optional(),
  link: z.string().max(300).optional(),
});

export const ImageProps = z.object({
  url: z.string().min(1).max(500),
  alt: z.string().max(200).default(""),
  caption: z.string().max(200).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  aspectRatio: z.enum(["auto", "1:1", "16:9", "4:3", "3:2"]).default("auto").optional(),
  fit: z.enum(["cover", "contain", "fill"]).default("cover").optional(),
  link: z.string().max(300).optional(),
  linkTarget: z.enum(["_self", "_blank"]).default("_self").optional(),
  lazy: z.boolean().default(true).optional(),
});

export const ButtonProps = z.object({
  label: z.string().min(1).max(60),
  href: z.string().min(1).max(300),
  variant: z
    .enum(["primary", "secondary", "outline", "ghost", "link"])
    .default("primary")
    .optional(),
  size: z.enum(["sm", "md", "lg"]).default("md").optional(),
  icon: z.string().max(40).optional(),
  iconPosition: z.enum(["left", "right"]).default("left").optional(),
  target: z.enum(["_self", "_blank"]).default("_self").optional(),
  fullWidth: z.boolean().default(false).optional(),
});

export const DividerProps = z.object({
  style: z.enum(["solid", "dashed", "dotted"]).default("solid").optional(),
  weight: z.number().min(1).max(10).default(1).optional(),
  width: z.enum(["full", "threeQuarters", "half", "quarter"]).default("full").optional(),
  align: z.enum(["left", "center", "right"]).default("center").optional(),
  color: z.string().optional(),
});

export const SpacerProps = z.object({
  height: z.number().int().min(4).max(300).default(32),
  heightTablet: z.number().int().min(4).max(300).optional(),
  heightMobile: z.number().int().min(4).max(300).optional(),
});

export const IconProps = z.object({
  name: z.string().min(1).max(40),
  size: z.number().int().min(12).max(120).default(24).optional(),
  color: z.string().optional(),
  link: z.string().max(300).optional(),
  linkTarget: z.enum(["_self", "_blank"]).default("_self").optional(),
  label: z.string().max(80).optional(),
});

export const SocialPlatformSchema = z.enum([
  "twitter",
  "facebook",
  "instagram",
  "linkedin",
  "youtube",
  "github",
  "tiktok",
  "whatsapp",
]);

export const SocialIconsProps = z.object({
  icons: z
    .array(
      z.object({
        platform: SocialPlatformSchema,
        url: z.string().min(1).max(300),
        label: z.string().max(40).optional(),
      }),
    )
    .min(1)
    .max(12),
  size: z.enum(["sm", "md", "lg"]).default("md").optional(),
  shape: z.enum(["circle", "square", "rounded"]).default("circle").optional(),
  align: z.enum(["left", "center", "right"]).default("center").optional(),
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
  "bg-muted",
  "bg-subtle",
  "bg-elevated",
  "bg-overlay",
  "accent",
  "accent-soft",
  "accent-strong",
  "success",
  "warning",
  "danger",
  "transparent",
  "ink",
  "muted",
  "subtle",
  "aqua",
  "violet",
  "coral",
  "border",
  "border-strong",
]);
export type ColorToken = z.infer<typeof ColorTokenSchema>;

export const SpacingTokenSchema = z.enum(["none", "xs", "sm", "md", "lg", "xl", "2xl", "3xl"]);
export type SpacingToken = z.infer<typeof SpacingTokenSchema>;

export const RadiusTokenSchema = z.enum(["none", "sm", "md", "lg", "xl", "pill", "full"]);
export type RadiusToken = z.infer<typeof RadiusTokenSchema>;

export const ShadowTokenSchema = z.enum(["none", "sm", "md", "lg", "xl", "inner"]);
export type ShadowToken = z.infer<typeof ShadowTokenSchema>;

export const FontSizeTokenSchema = z.enum([
  "xs",
  "sm",
  "base",
  "lg",
  "xl",
  "2xl",
  "3xl",
  "4xl",
  "5xl",
]);
export type FontSizeToken = z.infer<typeof FontSizeTokenSchema>;

export const FontWeightTokenSchema = z.enum([
  "300",
  "400",
  "500",
  "600",
  "700",
  "800",
  "light",
  "normal",
  "medium",
  "semibold",
  "bold",
  "extrabold",
]);
export type FontWeightToken = z.infer<typeof FontWeightTokenSchema>;

export const FontRoleTokenSchema = z.enum(["display", "body", "mono"]);
export type FontRoleToken = z.infer<typeof FontRoleTokenSchema>;

export const LineHeightTokenSchema = z.enum([
  "none",
  "tight",
  "snug",
  "normal",
  "relaxed",
  "loose",
]);
export type LineHeightToken = z.infer<typeof LineHeightTokenSchema>;

export const LetterSpacingTokenSchema = z.enum([
  "tighter",
  "tight",
  "normal",
  "wide",
  "wider",
  "widest",
]);
export type LetterSpacingToken = z.infer<typeof LetterSpacingTokenSchema>;

export const BgGradientTokenSchema = z.enum([
  "none",
  "aurora-drift",
  "aurora-glow",
  "mineral-dark",
  "signal-fade",
  "subtle-surface",
]);
export type BgGradientToken = z.infer<typeof BgGradientTokenSchema>;

export const BgFocalPointSchema = z.enum([
  "center",
  "top",
  "bottom",
  "left",
  "right",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
]);
export type BgFocalPoint = z.infer<typeof BgFocalPointSchema>;

export const BgSizeSchema = z.enum(["cover", "contain", "auto"]);
export type BgSize = z.infer<typeof BgSizeSchema>;

export const BorderWidthTokenSchema = z.enum(["none", "thin", "medium", "thick", "sm", "md", "lg"]);
export type BorderWidthToken = z.infer<typeof BorderWidthTokenSchema>;

export const BorderStyleTokenSchema = z.enum(["none", "solid", "dashed", "dotted"]);
export type BorderStyleToken = z.infer<typeof BorderStyleTokenSchema>;

export const BlockStyleSchema = z.object({
  bg: ColorTokenSchema.optional(),
  fg: ColorTokenSchema.optional(),
  padding: SpacingTokenSchema.optional(),
  paddingTop: SpacingTokenSchema.optional(),
  paddingRight: SpacingTokenSchema.optional(),
  paddingBottom: SpacingTokenSchema.optional(),
  paddingLeft: SpacingTokenSchema.optional(),
  margin: SpacingTokenSchema.optional(),
  marginTop: SpacingTokenSchema.optional(),
  marginRight: SpacingTokenSchema.optional(),
  marginBottom: SpacingTokenSchema.optional(),
  marginLeft: SpacingTokenSchema.optional(),
  radius: RadiusTokenSchema.optional(),
  shadow: ShadowTokenSchema.optional(),
  align: z.enum(["start", "center", "end"]).optional(),
  fontRole: FontRoleTokenSchema.optional(),
  fontSize: FontSizeTokenSchema.optional(),
  fontWeight: FontWeightTokenSchema.optional(),
  lineHeight: LineHeightTokenSchema.optional(),
  letterSpacing: LetterSpacingTokenSchema.optional(),
  textAlign: z.enum(["left", "center", "right", "justify"]).optional(),
  borderWidth: BorderWidthTokenSchema.optional(),
  borderStyle: BorderStyleTokenSchema.optional(),
  borderColor: ColorTokenSchema.optional(),
  bgGradient: BgGradientTokenSchema.optional(),
  bgImageUrl: z
    .string()
    .max(500)
    .regex(/^(https?:\/\/|\/)[^\s"'>]+$/, "Must be a valid HTTP/HTTPS or absolute path URL")
    .optional(),
  bgFocalPoint: BgFocalPointSchema.optional(),
  bgSize: BgSizeSchema.optional(),
  bgOverlayOpacity: z.number().min(0).max(100).optional(),
  bgOverlayColor: ColorTokenSchema.optional(),
  opacity: z.number().min(0).max(100).optional(),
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
  heading: {
    schema: HeadingProps,
    description: "Stand-alone heading (H1–H6) with typography controls.",
    default: { text: "Heading Text", level: "h2", align: "left" } satisfies z.infer<
      typeof HeadingProps
    >,
    category: "Basic",
    icon: "file-text",
  },
  image: {
    schema: ImageProps,
    description: "Responsive image with aspect ratio, fit, and caption options.",
    default: {
      url: "https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=800&q=80",
      alt: "Image description",
    } satisfies z.infer<typeof ImageProps>,
    category: "Media",
    icon: "layers",
  },
  button: {
    schema: ButtonProps,
    description: "Interactive button linking to actions or booking routes.",
    default: { label: "Click here", href: "#", variant: "primary", size: "md" } satisfies z.infer<
      typeof ButtonProps
    >,
    category: "Basic",
    icon: "send",
  },
  divider: {
    schema: DividerProps,
    description: "Visual separator line between sections or elements.",
    default: { style: "solid", weight: 1, width: "full", align: "center" } satisfies z.infer<
      typeof DividerProps
    >,
    category: "Layout",
    icon: "minus",
  },
  spacer: {
    schema: SpacerProps,
    description: "Adjustable vertical spacing block.",
    default: { height: 32 } satisfies z.infer<typeof SpacerProps>,
    category: "Layout",
    icon: "grip-horizontal",
  },
  icon: {
    schema: IconProps,
    description: "Single icon glyph with background, padding, and link options.",
    default: { name: "star", size: 24 } satisfies z.infer<typeof IconProps>,
    category: "Basic",
    icon: "star",
  },
  socialIcons: {
    schema: SocialIconsProps,
    description: "Row of social network profile links.",
    default: {
      icons: [
        { platform: "twitter", url: "https://twitter.com" },
        { platform: "linkedin", url: "https://linkedin.com" },
      ],
      size: "md",
      shape: "circle",
      align: "center",
    } satisfies z.infer<typeof SocialIconsProps>,
    category: "Basic",
    icon: "globe",
  },
  video: {
    schema: VideoProps,
    description: "Privacy-enhanced video player for YouTube and Vimeo.",
    default: {
      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      title: "Video player",
      aspectRatio: "16:9",
      controls: true,
    } satisfies z.infer<typeof VideoProps>,
    category: "Media",
    icon: "video",
  },
  posts: {
    schema: PostsProps,
    description: "Dynamic list of published company posts and articles.",
    default: {
      title: "Latest Posts",
      layout: "grid",
      columns: "3",
      count: 6,
      showExcerpt: true,
      showDate: true,
      readMoreLabel: "Read article →",
    } satisfies z.infer<typeof PostsProps>,
    category: "Content",
    icon: "file-text",
  },
  testimonial: {
    schema: TestimonialProps,
    description: "Customer quote, testimonial, and star rating showcase.",
    default: {
      quote: "QUE transformed how we manage client bookings and publishing.",
      author: "Jane Doe",
      role: "Founder",
      company: "Studio Q",
      rating: 5,
      layout: "card",
    } satisfies z.infer<typeof TestimonialProps>,
    category: "Content",
    icon: "message-quote",
  },
  accordion: {
    schema: AccordionProps,
    description: "Accessible collapsible content panels with keyboard navigation.",
    default: {
      title: "Frequently Asked Questions",
      items: [
        {
          id: "item-1",
          title: "How does online booking work?",
          content: "Clients pick a service and time slot directly from your schedule.",
        },
        {
          id: "item-2",
          title: "Can I customize the design?",
          content: "Yes, you have full styling and layout controls powered by Signal Atlas.",
        },
      ],
      allowMultiple: false,
    } satisfies z.infer<typeof AccordionProps>,
    category: "Content",
    icon: "chevron-down",
  },
  tabs: {
    schema: TabsProps,
    description: "Tabbed content switcher adhering to WAI-ARIA tablist standards.",
    default: {
      items: [
        {
          id: "tab-1",
          label: "Overview",
          content: "Explore the core features and capabilities of our platform.",
        },
        {
          id: "tab-2",
          label: "Details",
          content: "In-depth technical specifications, integrations, and guarantees.",
        },
      ],
      align: "left",
    } satisfies z.infer<typeof TabsProps>,
    category: "Layout",
    icon: "layout-grid",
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
  z.object({ id: z.string().min(1), type: z.literal("heading"), props: HeadingProps }),
  z.object({ id: z.string().min(1), type: z.literal("image"), props: ImageProps }),
  z.object({ id: z.string().min(1), type: z.literal("button"), props: ButtonProps }),
  z.object({ id: z.string().min(1), type: z.literal("divider"), props: DividerProps }),
  z.object({ id: z.string().min(1), type: z.literal("spacer"), props: SpacerProps }),
  z.object({ id: z.string().min(1), type: z.literal("icon"), props: IconProps }),
  z.object({ id: z.string().min(1), type: z.literal("socialIcons"), props: SocialIconsProps }),
  z.object({ id: z.string().min(1), type: z.literal("video"), props: VideoProps }),
  z.object({ id: z.string().min(1), type: z.literal("posts"), props: PostsProps }),
  z.object({ id: z.string().min(1), type: z.literal("testimonial"), props: TestimonialProps }),
  z.object({ id: z.string().min(1), type: z.literal("accordion"), props: AccordionProps }),
  z.object({ id: z.string().min(1), type: z.literal("tabs"), props: TabsProps }),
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
    posts: kinds.has("posts") || /\[posts\b/i.test(sc),
  };
}
