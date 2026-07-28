import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

function publicClient() {
  return createClient<Database>(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

// --- PUBLIC: list published reviews for a company by slug ---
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

// --- AUTHENTICATED: list reviewable bookings (confirmed/completed, not yet reviewed) ---
export const listMyReviewableBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const email = (context.claims as { email?: string } | undefined)?.email;
    if (!email) return [];
    const { data: bookings } = await context.supabase
      .from("bookings")
      .select(
        "id, scheduled_at, status, company_id, service_id, companies(name, slug), services(name)",
      )
      .ilike("customer_email", email)
      .in("status", ["confirmed", "completed"])
      .order("scheduled_at", { ascending: false })
      .limit(50);
    if (!bookings) return [];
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
  .middleware([requireSupabaseAuth])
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
export const listCompanyReviews = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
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
export const updateReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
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
    const patch: Database["public"]["Tables"]["reviews"]["Update"] = {};
    if (data.ownerReply !== undefined) {
      patch.owner_reply = data.ownerReply;
      patch.owner_replied_at = data.ownerReply ? new Date().toISOString() : null;
    }
    if (data.isPublished !== undefined) patch.is_published = data.isPublished;
    const { error } = await context.supabase.from("reviews").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
