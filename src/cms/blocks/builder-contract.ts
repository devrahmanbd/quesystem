import { z } from "zod";
import {
  BlockSchema,
  BlocksSchema,
  SeoSchema,
  blockRegistry,
  type Block,
  type Seo,
} from "@/cms/blocks/registry";
import { BlockStyleSchema as _RegBlockStyle } from "@/cms/blocks/registry";
import {
  ColorTokenSchema,
  SpacingTokenSchema,
  RadiusTokenSchema,
  ShadowTokenSchema,
  FontSizeTokenSchema,
  FontWeightTokenSchema,
  FontRoleTokenSchema,
  LineHeightTokenSchema,
  LetterSpacingTokenSchema,
  BgGradientTokenSchema,
  BgFocalPointSchema,
  BgSizeSchema,
  BorderWidthTokenSchema,
  BorderStyleTokenSchema,
} from "@/cms/blocks/registry";
// re-export so consumers (and the contract test) have a single import surface
export const BlockStyleSchema = _RegBlockStyle;

/**
 * Builder JSON schema (TODO.md step 78, 2026-09-04).
 *
 * The single persisted format for the §U4 builder. Every block lives in a
 * column inside a section inside a tree; styles ride per-block with per-device
 * responsive overrides; SEO metadata rides the tree-level envelope. The version
 * is monotonic — `schema_version` increments only with new migrations + round-
 * trip tests in the same commit (TODO.md step 121). Arbitrary HTML / script
 * blocks are prohibited by contract: `BLOCK_KINDS` is closed and the editor
 * must pick from it.
 */
export const BUILDER_TREE_SCHEMA_VERSION = 1 as const;
export const MAX_BUILDER_TREE_BYTES = 256 * 1024; // TODO.md step 79

export const SectionContainerWidthSchema = z
  .enum(["boxed", "full-width", "narrow"])
  .default("boxed");
export type SectionContainerWidth = z.infer<typeof SectionContainerWidthSchema>;

export const SectionGapSchema = z.enum(["none", "xs", "sm", "md", "lg", "xl", "2xl"]).default("md");
export type SectionGap = z.infer<typeof SectionGapSchema>;

export const SectionVerticalAlignSchema = z
  .enum(["top", "center", "bottom", "stretch"])
  .default("top");
export type SectionVerticalAlign = z.infer<typeof SectionVerticalAlignSchema>;

export const ColumnVerticalAlignSchema = z
  .enum(["top", "center", "bottom", "space-between"])
  .default("top");
export type ColumnVerticalAlign = z.infer<typeof ColumnVerticalAlignSchema>;

export const TreeColumnSchema = z.object({
  id: z.string().min(1).max(64),
  /** 1..24 (grid-unit columns; 24 == full row width). */
  width: z.number().int().min(1).max(24).default(24),
  /** 1..16 — the depth the canvas inserts into the section grid. */
  depth: z.number().int().min(1).max(4).default(1),
  verticalAlign: ColumnVerticalAlignSchema.removeDefault().optional(),
  blocks: z.array(BlockSchema).max(50),
});
export type TreeColumn = z.infer<typeof TreeColumnSchema>;

export const TreeSectionSchema = z.object({
  id: z.string().min(1).max(64),
  /** Closed template name (DB-side: blank/landing/about/contact/blog_index). */
  template: z.enum(["blank", "landing", "about", "contact", "blog_index"]).default("blank"),
  containerWidth: SectionContainerWidthSchema.removeDefault().optional(),
  maxWidth: z.number().int().min(480).max(2560).optional(),
  gap: SectionGapSchema.removeDefault().optional(),
  verticalAlign: SectionVerticalAlignSchema.removeDefault().optional(),
  columns: z.array(TreeColumnSchema).min(1).max(8),
});
export type TreeSection = z.infer<typeof TreeSectionSchema>;

export const ResponsiveOverridesSchema = z.object({
  desktop: z.record(z.string(), z.unknown()).optional(),
  tablet: z.record(z.string(), z.unknown()).optional(),
  mobile: z.record(z.string(), z.unknown()).optional(),
  visibility: z
    .object({
      hideOnDesktop: z.boolean().optional(),
      hideOnTablet: z.boolean().optional(),
      hideOnMobile: z.boolean().optional(),
    })
    .optional(),
});
export type ResponsiveOverrides = z.infer<typeof ResponsiveOverridesSchema>;

// Styled block = a closed { id, type, props } pair whose `type` comes from the
// block registry (zod discriminatedUnion has no .shape — derive from the
// registry's keys, the single source of truth), plus style/responsive/anchor.
const BLOCK_TYPE_KEYS = Object.keys(blockRegistry) as [Block["type"], ...Block["type"][]];

export const BuilderMotionPresetSchema = z.enum(["none", "fade-in", "slide-up", "scale-in"]);
export type BuilderMotionPreset = z.infer<typeof BuilderMotionPresetSchema>;

const StyledBlockShape = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(BLOCK_TYPE_KEYS),
  props: z.record(z.string(), z.unknown()),
  style: BlockStyleSchema.optional(),
  responsive: ResponsiveOverridesSchema.optional(),
  anchor: z
    .string()
    .max(64)
    .regex(/^[a-z0-9-]+$/, "lowercase, digits, dashes only")
    .optional(),
  customClasses: z
    .array(z.string().regex(/^[a-zA-Z0-9_-]+$/))
    .max(10)
    .optional(),
  motionPreset: z.string().max(64).optional(),
});
export type StyledBlock = z.infer<typeof StyledBlockShape>;
export const StyledBlockSchema = StyledBlockShape;

export const TreeColumnWithStylingSchema = TreeColumnSchema.extend({
  blocks: z.array(StyledBlockSchema).max(50),
});
export const TreeSectionWithStylingSchema = TreeSectionSchema.extend({
  columns: z.array(TreeColumnWithStylingSchema).min(1).max(8),
});

export const GlobalStylesSchema = z.object({
  typography: z
    .object({
      headingRole: FontRoleTokenSchema.default("display"),
      headingColor: ColorTokenSchema.default("fg"),
      bodyRole: FontRoleTokenSchema.default("body"),
      bodyColor: ColorTokenSchema.default("fg-muted"),
    })
    .default({
      headingRole: "display",
      headingColor: "fg",
      bodyRole: "body",
      bodyColor: "fg-muted",
    }),
  buttons: z
    .object({
      bg: ColorTokenSchema.default("accent"),
      fg: ColorTokenSchema.default("bg"),
      radius: RadiusTokenSchema.default("md"),
      fontWeight: FontWeightTokenSchema.default("semibold"),
    })
    .default({
      bg: "accent",
      fg: "bg",
      radius: "md",
      fontWeight: "semibold",
    }),
  layout: z
    .object({
      containerWidth: SectionContainerWidthSchema.default("boxed"),
      maxWidth: z.number().int().min(480).max(2560).default(1152),
      sectionGap: SectionGapSchema.default("md"),
    })
    .default({
      containerWidth: "boxed",
      maxWidth: 1152,
      sectionGap: "md",
    }),
  colors: z
    .object({
      canvasBg: ColorTokenSchema.default("bg"),
      cardBg: ColorTokenSchema.default("bg-elevated"),
      borderColor: ColorTokenSchema.default("border"),
    })
    .default({
      canvasBg: "bg",
      cardBg: "bg-elevated",
      borderColor: "border",
    }),
});
export type GlobalStyles = z.infer<typeof GlobalStylesSchema>;

export function createDefaultGlobalStyles(): GlobalStyles {
  return GlobalStylesSchema.parse({});
}

export const BuilderTreeSchema = z.object({
  schema_version: z.number().int().positive().max(1_000), // migration-only bump; future versions must update the parser
  root: z.array(TreeSectionWithStylingSchema).min(0).max(50),
  seo: SeoSchema.optional(),
  globalStyles: GlobalStylesSchema.optional(),
});
export type BuilderTree = z.infer<typeof BuilderTreeSchema>;

/** Closed widget vocabulary — derived from the registry, never a free string. */
export const BLOCK_KINDS = Object.keys(blockRegistry) as Array<Block["type"]>;

export {
  ColorTokenSchema,
  SpacingTokenSchema,
  RadiusTokenSchema,
  ShadowTokenSchema,
  FontSizeTokenSchema,
  FontWeightTokenSchema,
  FontRoleTokenSchema,
  LineHeightTokenSchema,
  LetterSpacingTokenSchema,
  BgGradientTokenSchema,
  BgFocalPointSchema,
  BgSizeSchema,
  BorderWidthTokenSchema,
  BorderStyleTokenSchema,
};
export type {
  ColorToken,
  SpacingToken,
  RadiusToken,
  ShadowToken,
  FontSizeToken,
  FontWeightToken,
  FontRoleToken,
  LineHeightToken,
  LetterSpacingToken,
  BgGradientToken,
  BgFocalPoint,
  BgSize,
  BorderWidthToken,
  BorderStyleToken,
} from "@/cms/blocks/registry";
