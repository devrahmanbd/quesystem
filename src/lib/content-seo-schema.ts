import { z } from "zod";
import { SEO_SCHEMA_TYPES } from "@/lib/seo-suite-contract";

/**
 * Per-object SEO jsonb schema (TODO.md step 35, 2026-09-04).
 *
 * The canonical validation for the `seo` jsonb column on `pages` and `posts`
 * (and `page_versions`/revisions snapshots). The block registry's `SeoSchema`
 * (src/cms/blocks/registry.ts) remains the editor's UI contract; this module is
 * the persisted-format contract — parity pinned by
 * `tests/unit/phase-c-schema.test.ts`. Storage/robots schema in `seo_meta`
 * (the Rank Math-style per-entity rows) is governed separately by
 * `SEO_SUITE_CONTRACT_VERSION`.
 *
 * Closed sets: schema_type must be one of the suite's schema.org types plus
 * the page-level types the public renderer emits (WebPage/ProfilePage).
 */

export const OBJECT_SEO_SCHEMA_TYPES = [...SEO_SCHEMA_TYPES, "WebPage", "ProfilePage"] as const;
export type ObjectSeoSchemaType = (typeof OBJECT_SEO_SCHEMA_TYPES)[number];

export const ObjectSeoSchema = z.object({
  title: z.string().max(200).optional(),
  description: z.string().max(400).optional(),
  focus_keyword: z.string().max(160).optional(),
  canonical: z
    .string()
    .max(500)
    .refine(
      (v) => v.startsWith("/") || /^https?:\/\//i.test(v),
      "canonical must be a path or absolute URL",
    )
    .optional(),
  robots: z
    .object({
      index: z.boolean().default(true),
      follow: z.boolean().default(true),
    })
    .default({ index: true, follow: true }),
  og: z
    .object({
      title: z.string().max(200).optional(),
      description: z.string().max(400).optional(),
      image: z.string().max(500).optional(),
    })
    .optional(),
  schema_type: z.enum(OBJECT_SEO_SCHEMA_TYPES as unknown as [string, ...string[]]).optional(),
  schema_overrides: z.record(z.string(), z.unknown()).optional(),
  breadcrumb_label: z.string().max(160).optional(),
});

export type ObjectSeo = z.infer<typeof ObjectSeoSchema>;

export const OBJECT_SEO_EMPTY: ObjectSeo = { robots: { index: true, follow: true } };

/** Parse with the empty-object default the column ships with. */
export function parseObjectSeo(input: unknown): ObjectSeo {
  return ObjectSeoSchema.parse(input ?? {});
}
