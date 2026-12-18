import { createServerFn } from "@tanstack/react-start";
import { createPublicClient } from "@/integrations/supabase/shared-client";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";

/**
 * Explicit companies projection for Data-API (user-client) reads.
 * The legacy credential columns (resend_api_key, twilio_*, ultramsg_*,
 * custom_domain_verify_token) are revoked from anon/authenticated
 * (migration 20261218160000): a wildcard select would now fail and
 * must never carry credentials to the browser in any case.
 */
export const COMPANY_ROW_COLUMNS =
  "id, owner_id, slug, name, tagline, description, logo_url, hero_image_url, accent_color, phone, email, address, is_published, created_at, updated_at, timezone, secondary_color, font_heading, font_body, custom_css, custom_domain, template_key, notify_email_enabled, notify_sms_enabled, notify_whatsapp_enabled, notify_from_email, notify_from_name, reminder_hours_before, default_currency, is_suspended, suspended_at, suspended_reason, payments_enabled, kyc_status, default_payment_provider, quota_locked_at, custom_domain_verified_at, custom_domain_status, custom_domain_last_checked_at, custom_domain_check_attempts, reminder_sms_enabled, reminder_employee_enabled, reminder_appointee_enabled, telephony_enabled, confirm_deadline_hours, waitlist_hold_minutes";

const slugSchema = z
  .string()
  .min(3)
  .max(32)
  .regex(/^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/, "Use 3–32 lowercase letters, numbers or hyphens.");

/** True when the value is a real IANA timezone (validated by Intl, not a hand list). */
export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Maps a PostgREST unique-violation on company insert to the friendly
 * message the onboarding flow should show. Returns null when the error
 * is not a recognised duplicate. Constraint names carry the column:
 * `companies_owner_id_key` / `companies_slug_key` (23505).
 */
export function classifyCompanyInsertError(error: {
  code?: string | null;
  message?: string | null;
}): string | null {
  if (error?.code !== "23505") return null;
  const msg = error.message ?? "";
  if (msg.includes("owner_id")) return "You already have a workspace.";
  if (msg.includes("slug")) return "That URL is taken.";
  return "A workspace with these details already exists.";
}

/**
 * Owner bootstrap: the `owner` role grant + the owner `company_members`
 * row. Idempotent upserts, so a retry after a partial failure is safe.
 * Extracted so createMyCompany, getMyCompany self-heal, and the
 * retryable repair fn all run the same writes (audit F17).
 */
async function bootstrapOwnerAccess(userId: string, companyId: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [roleGrant, membershipGrant] = await Promise.all([
    supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: userId, role: "owner" }, { onConflict: "user_id,role" }),
    supabaseAdmin
      .from("company_members")
      .upsert(
        { company_id: companyId, user_id: userId, role: "owner" },
        { onConflict: "company_id,user_id" },
      ),
  ]);
  if (roleGrant.error || membershipGrant.error) {
    throw roleGrant.error ?? membershipGrant.error;
  }
}

function publicClient() {
  return createPublicClient();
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
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("companies")
      .select(COMPANY_ROW_COLUMNS)
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (error) throw error;
    if (data) {
      // Self-heal (audit F17): if the caller owns the company but the
      // owner bootstrap never landed, member-gated fns fail with a
      // silent "No company found". Repair the membership in place;
      // a failed repair is logged, never fatal to the read.
      const { data: member } = await context.supabase
        .from("company_members")
        .select("user_id")
        .eq("company_id", data.id)
        .eq("user_id", context.userId)
        .maybeSingle();
      if (!member) {
        try {
          await bootstrapOwnerAccess(context.userId, data.id);
        } catch (healError) {
          console.error("[companies] owner access self-heal failed", (healError as Error).message);
        }
      }
    }
    return data;
  });

/** Retryable owner-bootstrap repair (audit F17) — the explicit repair path behind getMyCompany's self-heal. */
export const repairMyCompanyAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("companies")
      .select("id")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("No company found for this account.");
    await bootstrapOwnerAccess(context.userId, data.id);
    return { ok: true };
  });

/**
 * Read-only first-booking readiness (audit F17): the wizard and the
 * dashboard gate "ready" claims on this instead of asserting them.
 * hasAvailability means at least one staff_availability row exists for
 * any staff member of the caller's company.
 */
export const getOnboardingReadiness = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { data: company } = await context.supabase
      .from("companies")
      .select("id, is_published")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!company) {
      return {
        hasCompany: false,
        hasService: false,
        hasStaff: false,
        hasAvailability: false,
        isPublished: false,
      };
    }
    const companyId = company.id as string;
    const [{ count: serviceCount }, { data: staffRows }] = await Promise.all([
      context.supabase
        .from("services")
        .select("id", { count: "exact", head: true })
        .eq("company_id", companyId),
      context.supabase.from("staff_members").select("id").eq("company_id", companyId),
    ]);
    const staffIds = (staffRows ?? []).map((s) => s.id);
    const { count: availCount } =
      staffIds.length > 0
        ? await context.supabase
            .from("staff_availability")
            .select("id", { count: "exact", head: true })
            .in("staff_id", staffIds)
        : { count: 0 };
    return {
      hasCompany: true,
      hasService: (serviceCount ?? 0) > 0,
      hasStaff: staffIds.length > 0,
      hasAvailability: (availCount ?? 0) > 0,
      isPublished: Boolean(company.is_published),
    };
  });

export const createMyCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: slugSchema,
        name: z.string().min(1).max(120),
        tagline: z.string().max(200).optional().nullable(),
        timezone: z
          .string()
          .max(80)
          .optional()
          .refine((tz) => tz === undefined || isValidTimezone(tz), {
            message: "Unknown timezone.",
          }),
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
        ...(data.timezone ? { timezone: data.timezone } : {}),
      })
      .select(COMPANY_ROW_COLUMNS)
      .single();
    if (error) {
      // Audit F17: a second company (owner_id UNIQUE) or a slug race
      // used to surface as a raw DB error. Say what happened instead.
      const friendly = classifyCompanyInsertError(error);
      throw new Error(friendly ?? error.message);
    }

    // 2. Bootstrap the caller's authority and company relationship. A personal
    //    owner is both the company owner and a durable owner member: the
    //    latter keeps future team/RLS queries coherent as the workspace grows.
    //    These writes are strictly scoped to the authenticated owner of the
    //    company just created above.
    try {
      await bootstrapOwnerAccess(context.userId, created.id);
    } catch (roleError) {
      // Non-fatal: ownership of the created company remains authoritative for
      // dashboard access. Log the repairable secondary write for operations.
      console.error("[companies] owner access bootstrap failed", (roleError as Error).message);
    }

    return created;
  });

const HEX = /^#[0-9a-fA-F]{6}$/;

export const updateMyCompany = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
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
        timezone: z
          .string()
          .max(80)
          .refine((tz) => isValidTimezone(tz), { message: "Unknown timezone." })
          .optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const retiredNotificationFields = [
      "notify_email_enabled",
      "notify_sms_enabled",
      "notify_whatsapp_enabled",
      "notify_from_email",
      "notify_from_name",
      "reminder_hours_before",
    ];
    if (retiredNotificationFields.some((field) => Object.hasOwn(data, field))) {
      throw new Response(
        "Notification configuration is disabled pending governed delivery controls.",
        {
          status: 410,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }
    const { data: updated, error } = await context.supabase
      .from("companies")
      .update(data)
      .eq("owner_id", context.userId)
      .select(COMPANY_ROW_COLUMNS)
      .single();
    if (error) throw error;
    return updated;
  });

/* ---------------- Company secrets (private credentials) ---------------- */

export const getMyCompanySecrets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async () => {
    throw new Response("Legacy communication credential retrieval is disabled.", {
      status: 410,
      headers: { "Cache-Control": "no-store" },
    });
  });

export const updateMyCompanySecrets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async () => {
    throw new Response("Legacy communication credential configuration is disabled.", {
      status: 410,
      headers: { "Cache-Control": "no-store" },
    });
  });
