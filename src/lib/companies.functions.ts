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
  return createClient<Database>(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

/** Sign a storage path with the admin client (long-lived for public-page rendering). */
async function signMedia(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  // Already a full URL — pass through.
  if (/^https?:\/\//i.test(path)) return path;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.storage
    .from("media")
    .createSignedUrl(path, 60 * 60 * 24 * 7);
  return data?.signedUrl ?? null;
}

/** Public: fetch a published company by slug with its services, staff and gallery. */
export const getCompanyBySlug = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ slug: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const sb = publicClient();
    const { data: company, error } = await sb
      .from("companies")
      .select(
        "id, slug, name, tagline, description, logo_url, hero_image_url, accent_color, secondary_color, font_heading, font_body, custom_css, template_key, phone, email, address, is_published",
      )
      .eq("slug", data.slug)
      .eq("is_published", true)
      .maybeSingle();
    if (error) throw error;
    if (!company) return null;

    const [{ data: services }, { data: staff }, { data: gallery }] = await Promise.all([
      sb
        .from("services")
        .select("id, name, description, duration_minutes, price_cents")
        .eq("company_id", company.id)
        .eq("is_active", true)
        .order("sort_order"),
      sb
        .from("staff_members")
        .select("id, display_name, title, bio, avatar_url")
        .eq("company_id", company.id)
        .order("sort_order"),
      sb
        .from("gallery_items")
        .select("id, title, caption, image_url")
        .eq("company_id", company.id)
        .order("sort_order"),
    ]);

    const [logo, hero, staffSigned, gallerySigned] = await Promise.all([
      signMedia(company.logo_url),
      signMedia(company.hero_image_url),
      Promise.all(
        (staff ?? []).map(async (s) => ({ ...s, avatar_url: await signMedia(s.avatar_url) })),
      ),
      Promise.all(
        (gallery ?? []).map(async (g) => ({
          ...g,
          image_url: (await signMedia(g.image_url)) ?? "",
        })),
      ),
    ]);

    return {
      company: { ...company, logo_url: logo, hero_image_url: hero },
      services: services ?? [],
      staff: staffSigned,
      gallery: gallerySigned,
    };
  });

export const checkSlugAvailable = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ slug: slugSchema }).parse(data))
  .handler(async ({ data }) => {
    const sb = publicClient();
    const { count } = await sb
      .from("companies")
      .select("id", { head: true, count: "exact" })
      .eq("slug", data.slug);
    return { available: (count ?? 0) === 0 };
  });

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

export const createMyCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: slugSchema,
        name: z.string().min(1).max(120),
        tagline: z.string().max(200).optional().nullable(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    // 1. Create the company for the authenticated caller (RLS-gated).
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

    // 2. Bootstrap the caller's authority and company relationship. A personal
    //    owner is both the company owner and a durable owner member: the
    //    latter keeps future team/RLS queries coherent as the workspace grows.
    //    These writes are strictly scoped to the authenticated owner of the
    //    company just created above.
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const [roleGrant, membershipGrant] = await Promise.all([
        (supabaseAdmin as any)
          .from("user_roles")
          .upsert({ user_id: context.userId, role: "owner" }, { onConflict: "user_id,role" }),
        (supabaseAdmin as any)
          .from("company_members")
          .upsert(
            { company_id: created.id, user_id: context.userId, role: "owner" },
            { onConflict: "company_id,user_id" },
          ),
      ]);
      if (roleGrant.error || membershipGrant.error) {
        throw roleGrant.error ?? membershipGrant.error;
      }
    } catch (roleError) {
      // Non-fatal: ownership of the created company remains authoritative for
      // dashboard access. Log the repairable secondary write for operations.
      console.error("[companies] owner access bootstrap failed", (roleError as Error).message);
    }

    return created;
  });

const HEX = /^#[0-9a-fA-F]{6}$/;

export const updateMyCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        name: z.string().min(1).max(120),
        tagline: z.string().max(200).nullable().optional(),
        description: z.string().max(2000).nullable().optional(),
        accent_color: z.string().regex(HEX).nullable().optional(),
        secondary_color: z.string().regex(HEX).nullable().optional(),
        font_heading: z.string().max(80).nullable().optional(),
        font_body: z.string().max(80).nullable().optional(),
        custom_css: z.string().max(20000).nullable().optional(),
        custom_domain: z
          .string()
          .max(253)
          .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i)
          .nullable()
          .optional()
          .or(z.literal("").transform(() => null)),
        template_key: z.enum(["editorial", "minimal", "bold"]).optional(),
        phone: z.string().max(40).nullable().optional(),
        email: z
          .string()
          .email()
          .nullable()
          .optional()
          .or(z.literal("").transform(() => null)),
        address: z.string().max(400).nullable().optional(),
        logo_url: z.string().max(500).nullable().optional(),
        hero_image_url: z.string().max(500).nullable().optional(),
        is_published: z.boolean().optional(),
        notify_email_enabled: z.boolean().optional(),
        notify_sms_enabled: z.boolean().optional(),
        notify_whatsapp_enabled: z.boolean().optional(),
        notify_from_email: z
          .string()
          .email()
          .nullable()
          .optional()
          .or(z.literal("").transform(() => null)),
        notify_from_name: z.string().max(120).nullable().optional(),
        reminder_hours_before: z.number().int().min(1).max(168).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: updated, error } = await (context.supabase as any)
      .from("companies")
      .update(data)
      .eq("owner_id", context.userId)
      .select()
      .single();
    if (error) throw error;
    return updated;
  });

/* ---------------- Company secrets (private credentials) ---------------- */

export const getMyCompanySecrets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: company } = await (context.supabase as any)
      .from("companies")
      .select("id")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!company) return null;
    const { data } = await (context.supabase as any)
      .from("company_secrets")
      .select("*")
      .eq("company_id", company.id)
      .maybeSingle();
    return data ?? { company_id: company.id };
  });

export const updateMyCompanySecrets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        resend_api_key: z.string().max(200).nullable().optional(),
        twilio_account_sid: z.string().max(200).nullable().optional(),
        twilio_auth_token: z.string().max(200).nullable().optional(),
        twilio_from_number: z.string().max(40).nullable().optional(),
        ultramsg_instance_id: z.string().max(80).nullable().optional(),
        ultramsg_token: z.string().max(200).nullable().optional(),
        stripe_secret_key: z.string().max(200).nullable().optional(),
        stripe_webhook_secret: z.string().max(200).nullable().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: company } = await (context.supabase as any)
      .from("companies")
      .select("id")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!company) throw new Error("No company");
    const { data: updated, error } = await (context.supabase as any)
      .from("company_secrets")
      .upsert({ company_id: company.id, ...data }, { onConflict: "company_id" })
      .select()
      .single();
    if (error) throw error;
    return updated;
  });
