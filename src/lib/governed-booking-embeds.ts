import { z } from "zod";

/**
 * Phase 6 contract: embeds are explicit, opaque publication records. The browser
 * may use these schemas for ergonomics, but RPC/RLS remains authoritative.
 */

export const BookingEmbedOriginSchema = z
  .string()
  .trim()
  .max(253)
  .transform((origin) => origin.toLowerCase())
  .refine(
    (origin) =>
      /^https:\/\/([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,61}$/.test(origin) &&
      !origin.endsWith(".localhost") &&
      !origin.endsWith(".local"),
    "Enter an exact public HTTPS origin, such as https://www.example.com.",
  );

export const BookingEmbedOperationIdSchema = z.string().uuid();
export const BookingEmbedExpectedVersionSchema = z.number().int().min(1).max(2_147_483_647);

export const CreateBookingEmbedPublicationInputSchema = z.object({
  companyId: z.string().uuid(),
  bookingSlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{1,64}$/),
  origin: BookingEmbedOriginSchema,
  operationId: BookingEmbedOperationIdSchema,
});

export const ChangeBookingEmbedOriginInputSchema = z.object({
  publicationId: z.string().uuid(),
  expectedVersion: BookingEmbedExpectedVersionSchema,
  operationId: BookingEmbedOperationIdSchema,
  command: z.enum(["add", "retire"]),
  origin: BookingEmbedOriginSchema,
});

export const RevokeBookingEmbedPublicationInputSchema = z.object({
  publicationId: z.string().uuid(),
  expectedVersion: BookingEmbedExpectedVersionSchema,
  operationId: BookingEmbedOperationIdSchema,
  reason: z.string().trim().min(1).max(500),
});

export const BookingEmbedPublicationEnvelopeSchema = z.object({
  publication_id: z.string().uuid(),
  company_id: z.string().uuid(),
  booking_slug: z.string(),
  status: z.enum(["active", "revoked"]),
  operation_version: z.number().int().min(1),
  primary_origin: BookingEmbedOriginSchema,
  revoked_at: z.string().nullable(),
});

export type BookingEmbedPublicationEnvelope = z.infer<typeof BookingEmbedPublicationEnvelopeSchema>;

export type GovernedBookingEmbedError =
  "unauthenticated" | "forbidden" | "not_found" | "conflict" | "invalid" | "unavailable";

export function classifyGovernedBookingEmbedError(error: unknown): GovernedBookingEmbedError {
  const candidate = error as { code?: string; message?: string } | null;
  const code = candidate?.code;
  if (code === "28000") return "unauthenticated";
  if (code === "42501") return "forbidden";
  if (code === "P0002") return "not_found";
  if (code === "40001" || code === "23505") return "conflict";
  if (code === "22023" || code === "23514") return "invalid";
  return "unavailable";
}

export function governedEmbedFrameUrl(bookingSlug: string, publicationId: string) {
  return `/u/${encodeURIComponent(bookingSlug)}/book?embed=1&publication=${encodeURIComponent(publicationId)}`;
}

export function governedEmbedSnippet(
  platformOrigin: string,
  bookingSlug: string,
  publicationId: string,
) {
  const platformUrl = new URL(platformOrigin);
  if (!/^https?:$/.test(platformUrl.protocol) || platformUrl.origin === "null") {
    throw new Error("A valid QUE platform origin is required to create an embed snippet.");
  }
  const loader = new URL("/embed/que-embed/v2", platformUrl.origin);
  loader.searchParams.set("booking", bookingSlug);
  loader.searchParams.set("publication", publicationId);
  return `<div data-que-booking-publication="${publicationId}" aria-busy="true"></div><script async src="${loader.toString()}"></script>`;
}
