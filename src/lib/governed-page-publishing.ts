import { z } from "zod";

import { BlocksSchema, SeoSchema } from "@/cms/blocks/registry";

/**
 * Phase 5 governed content contract: page content is typed data, not raw markup.
 * The database RPC remains the source of authority for capability, tenant, state,
 * version, event, and idempotency checks.
 */

export const GovernedPageStatusSchema = z.enum(["draft", "in_review", "published"]);
export type GovernedPageStatus = z.infer<typeof GovernedPageStatusSchema>;

export const PageTransitionCommandSchema = z.enum([
  "submit_for_review",
  "return_to_draft",
  "publish_reviewed",
]);
export type PageTransitionCommand = z.infer<typeof PageTransitionCommandSchema>;

export const PageSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9][a-z0-9-]*$/, "Use lowercase letters, numbers, and hyphens only.")
  .refine((value) => !["api", "auth", "book"].includes(value), "This slug is reserved.");

export const PageTitleSchema = z.string().trim().min(1).max(120);
export const PageOperationIdSchema = z.string().uuid();
export const PageExpectedVersionSchema = z.number().int().min(1);
export const PageReviewReasonSchema = z.string().trim().min(1).max(500);
export const PageNoteSchema = z.string().trim().max(200);
import { PAYLOAD_CAP_BYTES } from "@/lib/builder-contract";

export const GovernedBlocksSchema = BlocksSchema.refine(
  (blocks) => blocks.every((block) => block.type !== "form" && block.type !== "shortcode"),
  "Form capture and shortcode blocks are not enabled in governed page publishing.",
).refine(
  (blocks) => {
    const size = typeof blocks === "string" ? blocks.length : JSON.stringify(blocks).length;
    return size <= PAYLOAD_CAP_BYTES;
  },
  `Document exceeds maximum payload cap of ${PAYLOAD_CAP_BYTES / 1024}KB.`,
);

export const GovernedPageEnvelopeSchema = z.object({
  id: z.string().uuid(),
  slug: PageSlugSchema,
  title: PageTitleSchema,
  status: GovernedPageStatusSchema,
  operation_version: PageExpectedVersionSchema,
  latest_version_id: z.string().uuid(),
  latest_version_no: z.number().int().min(1),
  published_version_id: z.string().uuid().nullable(),
  published_at: z.string().datetime().nullable(),
  updated_at: z.string().datetime(),
});
export type GovernedPageEnvelope = z.infer<typeof GovernedPageEnvelopeSchema>;

export const CreateGovernedPageInputSchema = z.object({
  companyId: z.string().uuid(),
  slug: PageSlugSchema,
  title: PageTitleSchema,
  blocks: GovernedBlocksSchema,
  seo: SeoSchema.default({}),
  operationId: PageOperationIdSchema,
});

export const SaveGovernedPageInputSchema = z.object({
  pageId: z.string().uuid(),
  expectedVersion: PageExpectedVersionSchema,
  operationId: PageOperationIdSchema,
  title: PageTitleSchema,
  blocks: GovernedBlocksSchema,
  seo: SeoSchema.default({}),
  note: PageNoteSchema.optional(),
  slug: z
    .string()
    .max(120)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "lowercase, numbers, dashes only")
    .optional(),
});

export const TransitionGovernedPageInputSchema = z
  .object({
    pageId: z.string().uuid(),
    expectedVersion: PageExpectedVersionSchema,
    operationId: PageOperationIdSchema,
    command: PageTransitionCommandSchema,
    reason: PageReviewReasonSchema.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.command === "return_to_draft" && !value.reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: "A return reason is required.",
      });
    }
    if (value.command !== "return_to_draft" && value.reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: "Only returning a page requires a reason.",
      });
    }
  });

export function nextGovernedPageActions(status: GovernedPageStatus): PageTransitionCommand[] {
  switch (status) {
    case "draft":
      return ["submit_for_review"];
    case "in_review":
      return ["return_to_draft", "publish_reviewed"];
    case "published":
      return [];
  }
}

export type GovernedPageErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "invalid"
  | "unavailable";

export function classifyGovernedPageError(error: unknown): GovernedPageErrorCode {
  const candidate = error as { code?: unknown; message?: unknown } | null;
  const code = typeof candidate?.code === "string" ? candidate.code : "";
  const message = typeof candidate?.message === "string" ? candidate.message : "";
  if (code === "28000" || /unauthenticated/i.test(message)) return "unauthenticated";
  if (code === "42501" || /forbidden/i.test(message)) return "forbidden";
  if (code === "P0002" || /not found/i.test(message)) return "not_found";
  if (code === "40001" || /version conflict/i.test(message)) return "conflict";
  if (code === "22023" || /invalid/i.test(message)) return "invalid";
  return "unavailable";
}
