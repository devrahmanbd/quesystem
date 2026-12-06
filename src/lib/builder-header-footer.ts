import { z } from "zod";
import type { BuilderTree } from "@/cms/blocks/builder-contract";
import {
  BUILDER_TREE_SCHEMA_VERSION,
  createDefaultGlobalStyles,
} from "@/cms/blocks/builder-contract";

/**
 * Step 132: Global Header & Footer builder documents.
 * Special builder documents rendered on every public page with sensible defaults when unset.
 */

export const HeaderConfigSchema = z.object({
  logoText: z.string().default("QUE"),
  logoUrl: z.string().nullable().optional(),
  sticky: z.boolean().default(true),
  showCta: z.boolean().default(true),
  ctaLabel: z.string().default("Book Appointment"),
  ctaHref: z.string().default("/book"),
  menuSlug: z.string().default("main"),
});
export type HeaderConfig = z.infer<typeof HeaderConfigSchema>;

export const FooterConfigSchema = z.object({
  companyName: z.string().default("Que Sanctuary"),
  tagline: z.string().nullable().optional(),
  copyrightText: z.string().optional(),
  showPoweredBy: z.boolean().default(true),
  columns: z
    .array(
      z.object({
        title: z.string(),
        links: z.array(z.object({ label: z.string(), href: z.string() })),
      }),
    )
    .default([]),
});
export type FooterConfig = z.infer<typeof FooterConfigSchema>;

/**
 * Build default header BuilderTree if none exists or custom document is unset.
 */
export function buildDefaultHeaderTree(companyName = "Aura Studio"): BuilderTree {
  return {
    schema_version: BUILDER_TREE_SCHEMA_VERSION,
    globalStyles: createDefaultGlobalStyles(),
    root: [
      {
        id: "sec_global_header",
        template: "landing",
        containerWidth: "boxed",
        gap: "none",
        columns: [
          {
            id: "col_global_header",
            width: 24,
            depth: 1,
            blocks: [
              {
                id: "blk_global_header_nav",
                type: "hero",
                props: {
                  eyebrow: "",
                  title: companyName,
                  subtitle: "",
                  ctaLabel: "Book Now",
                  ctaHref: "/book",
                },
                style: {
                  bg: "bg",
                  color: "fg",
                  paddingTop: "sm",
                  paddingBottom: "sm",
                },
              },
            ],
          },
        ],
      },
    ],
  };
}

/**
 * Build default footer BuilderTree if none exists or custom document is unset.
 */
export function buildDefaultFooterTree(companyName = "Aura Studio"): BuilderTree {
  const year = new Date().getFullYear();
  return {
    schema_version: BUILDER_TREE_SCHEMA_VERSION,
    globalStyles: createDefaultGlobalStyles(),
    root: [
      {
        id: "sec_global_footer",
        template: "landing",
        containerWidth: "boxed",
        gap: "none",
        columns: [
          {
            id: "col_global_footer",
            width: 24,
            depth: 1,
            blocks: [
              {
                id: "blk_global_footer_info",
                type: "richText",
                props: {
                  body: `© ${year} ${companyName}. All rights reserved. Powered by Que.`,
                },
                style: {
                  bg: "bg-muted",
                  color: "fg-muted",
                  paddingTop: "xl",
                  paddingBottom: "xl",
                },
              },
            ],
          },
        ],
      },
    ],
  };
}
