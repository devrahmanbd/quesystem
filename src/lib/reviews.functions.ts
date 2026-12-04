import { createServerFn } from "@tanstack/react-start";
import { createPublicClient } from "@/integrations/supabase/shared-client";
import { z } from "zod";

import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCompanyAccess, requireCompanyOwner } from "./company-access";
import { mergeCustomerBookingRows } from "./customer.functions";
import { resolveVerifiedEmail } from "./verified-email";

function publicClient() {
  return createPublicClient();
}

// --- PUBLIC: list published reviews for a company by slug ---
// Deliberately unauthenticated: visitors read published reviews on the
// public booking page. No membership check belongs here — adding one
// would break public display. G5 leaves this fn exactly as it is.
export const listPublicReviews = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z
      .object({
        slug: z.string().min(1).max(64),
        limit: z.number().int().min(1).max(50).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const sb = publicClient();
    const { data: company } = await sb
      .from("companies")
      .select("id")
      .eq("slug", data.slug)
      .eq("is_published", true)
      .maybeSingle();
    if (!company) return { reviews: [], avg: 0, count: 0 };
    const { data: rows } = await sb
      .from("reviews")
      .select("id, rating, title, body, owner_reply, owner_replied_at, created_at")
      .eq("company_id", company.id)
      .eq("is_published", true)
      .order("created_at", { ascending: false })
      .limit(data.limit ?? 20);
    const list = rows ?? [];
    const count = list.length;
    const avg = count ? list.reduce((s, r) => s + (r.rating ?? 0), 0) / count : 0;
    return { reviews: list, avg, count };
  });

/** One row of the reviewable-bookings select, as the account page reads it. */
type ReviewableBookingRow = {
  id: string;
  scheduled_at: string;
  status: string;
  company_id: string;
  service_id: string;
  companies: { name: string | null; slug: string | null } | null;
  services: { name: string | null } | null;
};

// --- AUTHENTICATED: list reviewable bookings (confirmed/completed, not yet reviewed) ---
// G4: mirrors the listMyCustomerBookings identity pattern — the caller's
// own customer_accounts rows first, and the email branch only when the
// caller's email is verified (resolved from the user record — the JWT
// never carries a verified-email claim). An unverified email matches
// nothing, so a fresh sign-up cannot see (or review) someone else's
// bookings.
export const listMyReviewableBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const claims = context.claims as { email?: string } | null;
    // Verified email comes from the user record, not the JWT (the JWT
    // never carries a verified-email claim).
    const { email, emailVerified } = await resolveVerifiedEmail(context.supabase, claims?.email);
    const { data: accts } = await context.supabase
      .from("customer_accounts")
      .select("id")
      .eq("user_id", context.userId);
    const acctIds = (accts ?? []).map((a) => a.id);
    if (!acctIds.length && !(email && emailVerified)) return [];

    const select =
      "id, scheduled_at, status, company_id, service_id, companies(name, slug), services(name)";
    const lookups = [];
    if (acctIds.length) {
      lookups.push(
        context.supabase
          .from("bookings")
          .select(select)
          .in("customer_account_id", acctIds)
          .in("status", ["confirmed", "completed"])
          .order("scheduled_at", { ascending: false })
          .limit(50),
      );
    }
    if (email && emailVerified) {
      lookups.push(
        context.supabase
          .from("bookings")
          .select(select)
          .ilike("customer_email", email)
          .in("status", ["confirmed", "completed"])
          .order("scheduled_at", { ascending: false })
          .limit(50),
      );
    }
    const results = await Promise.all(lookups);
    for (const result of results) {
      if (result.error) throw result.error;
    }
    const bookings = mergeCustomerBookingRows(
      results.flatMap((result) => result.data ?? []) as ReviewableBookingRow[],
      { limit: 50 },
    );
    if (!bookings.length) return [];
    const ids = bookings.map((b) => b.id);
    const { data: reviewed } = await context.supabase
      .from("reviews")
      .select("booking_id")
      .in("booking_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
    const reviewedSet = new Set((reviewed ?? []).map((r) => r.booking_id));
    return bookings.filter((b) => !reviewedSet.has(b.id));
  });

// --- AUTHENTICATED: customer creates a review ---
export const createReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        bookingId: z.string().uuid(),
        companyId: z.string().uuid(),
        rating: z.number().int().min(1).max(5),
        title: z.string().max(120).optional(),
        body: z.string().max(2000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("reviews").insert({
      booking_id: data.bookingId,
      company_id: data.companyId,
      customer_id: context.userId,
      rating: data.rating,
      title: data.title ?? null,
      body: data.body ?? null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// --- AUTHENTICATED: owner lists reviews for a company ---
// Operator-only: the sole caller is the authenticated dashboard reviews
// page (public display uses listPublicReviews above). G5 adds a
// membership check so a client-supplied companyId cannot read another
// tenant's reviews; RLS stays as the backstop. Staff members may read
// (the page itself is owner-gated today via getMyCompany); only the
// mutation below is owner-only.
export const listCompanyReviews = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireCompanyAccess(context.supabase, context.userId, data.companyId);
    const { data: rows, error } = await context.supabase
      .from("reviews")
      .select(
        "id, rating, title, body, is_published, owner_reply, owner_replied_at, created_at, booking_id",
      )
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

// --- AUTHENTICATED: owner replies / toggles publication ---
// G5: previously any company member could publish/unpublish/reply to
// any review — the update ran with no server-side authorization at
// all. Now the review's company is resolved first, the caller must
// own that company (or be super admin), and the update itself is
// scoped to that company, so a review id from another tenant cannot
// be touched even if the lookup were bypassed.
export const updateReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        ownerReply: z.string().max(2000).nullable().optional(),
        isPublished: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: review, error: lookupError } = await context.supabase
      .from("reviews")
      .select("company_id")
      .eq("id", data.id)
      .maybeSingle();
    if (lookupError) throw new Error(lookupError.message);
    if (!review?.company_id) throw new Error("Review not found");
    const companyId = review.company_id as string;
    await requireCompanyOwner(context.supabase, context.userId, companyId);
    const patch: Database["public"]["Tables"]["reviews"]["Update"] = {};
    if (data.ownerReply !== undefined) {
      patch.owner_reply = data.ownerReply;
      patch.owner_replied_at = data.ownerReply ? new Date().toISOString() : null;
    }
    if (data.isPublished !== undefined) patch.is_published = data.isPublished;
    const { error } = await context.supabase
      .from("reviews")
      .update(patch)
      .eq("id", data.id)
      .eq("company_id", companyId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
