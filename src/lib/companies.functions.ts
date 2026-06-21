import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

const slugSchema = z
  .string()
  .min(3)
  .max(32)
  .regex(/^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/, "Use 3–32 lowercase letters, numbers or hyphens.");

function publicClient() {
  return createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
}

/** Public: fetch a published company by slug with its services, staff and gallery. */
export const getCompanyBySlug = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ slug: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const sb = publicClient();
    const { data: company, error } = await sb
      .from("companies")
      .select(
        "id, slug, name, tagline, description, logo_url, hero_image_url, accent_color, phone, email, address, is_published",
      )
      .eq("slug", data.slug)
      .eq("is_published", true)
      .maybeSingle();
    if (error) throw error;
    if (!company) return null;

    const [{ data: services }, { data: staff }, { data: gallery }] = await Promise.all([
      sb.from("services").select("id, name, description, duration_minutes, price_cents")
        .eq("company_id", company.id).eq("is_active", true).order("sort_order"),
      sb.from("staff_members").select("id, display_name, title, bio, avatar_url")
        .eq("company_id", company.id).order("sort_order"),
      sb.from("gallery_items").select("id, title, caption, image_url")
        .eq("company_id", company.id).order("sort_order"),
    ]);

    return { company, services: services ?? [], staff: staff ?? [], gallery: gallery ?? [] };
  });

/** Public: check if a slug is available. */
export const checkSlugAvailable = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ slug: slugSchema }).parse(data))
  .handler(async ({ data }) => {
    const sb = publicClient();
    const { count } = await sb.from("companies").select("id", { head: true, count: "exact" }).eq("slug", data.slug);
    return { available: (count ?? 0) === 0 };
  });

/** Authenticated: get the signed-in user's company (if any). */
export const getMyCompany = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("companies")
      .select("*")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (error) throw error;
    return data;
  });

/** Authenticated: create the user's company on first login. */
export const createMyCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z.object({
      slug: slugSchema,
      name: z.string().min(1).max(120),
      tagline: z.string().max(200).optional().nullable(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: created, error } = await context.supabase
      .from("companies")
      .insert({
        owner_id: context.userId,
        slug: data.slug,
        name: data.name,
        tagline: data.tagline ?? null,
      })
      .select()
      .single();
    if (error) throw error;
    return created;
  });
