import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { resolveCallerCompanyId } from "./company-access";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

async function myCompanyId(supabase: SupabaseClient<Database>, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("No company found for this account.");
  return data.id as string;
}

export const listMyStaff = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("staff_members")
      .select("*")
      .eq("company_id", companyId)
      .order("sort_order");
    if (error) throw error;
    return data ?? [];
  });

/**
 * Audit F16: the `staff.view` seed grants staff a team list, but the
 * only list fn was owner-gated. This fn resolves the caller's company
 * server-side and returns the public-safe projection — no `user_id`
 * (auth UUIDs) or other sensitive columns.
 */
export const listStaffForStaff = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const companyId = await resolveCallerCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("staff_members")
      .select("id, display_name, title, bio, avatar_url, sort_order")
      .eq("company_id", companyId)
      .order("sort_order");
    if (error) throw error;
    return data ?? [];
  });

const staffInput = z.object({
  id: z.string().uuid().optional(),
  display_name: z.string().min(1).max(120),
  title: z.string().max(120).nullable().optional(),
  bio: z.string().max(1000).nullable().optional(),
  avatar_url: z.string().max(500).nullable().optional(),
  location_id: z.string().uuid().nullable().optional(),
  sort_order: z.number().int().min(0).default(0),
});

export const upsertMyStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => staffInput.parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    if (data.location_id) {
      const { data: location, error } = await context.supabase
        .from("locations")
        .select("id")
        .eq("company_id", companyId)
        .eq("id", data.location_id)
        .maybeSingle();
      if (error) throw error;
      if (!location) throw new Error("Choose a location from this workspace.");
    }
    // D3: a supplied id selects the update path ONLY when the row exists
    // for this company. Branching on id presence alone sent an insert
    // with an arbitrary id down the update path, where .single() on zero
    // rows surfaced an opaque PostgREST error and created nothing.
    let existingId: string | null = null;
    if (data.id) {
      const { data: existing, error: lookupError } = await context.supabase
        .from("staff_members")
        .select("id")
        .eq("id", data.id)
        .eq("company_id", companyId)
        .maybeSingle();
      if (lookupError) throw lookupError;
      existingId = existing?.id ?? null;
    }
    if (!existingId) {
      const { enforceQuota } = await import("./quota-enforce");
      await enforceQuota(context.supabase, companyId, "staff");
    }
    // The client-supplied id never reaches the row: on insert the id is
    // generated server-side; on update the row was proven to exist above.
    const { id, ...fields } = data;
    const row = { ...fields, company_id: companyId };
    const { data: result, error } = existingId
      ? await context.supabase
          .from("staff_members")
          .update(row)
          .eq("id", existingId)
          .eq("company_id", companyId)
          .select()
          .single()
      : await context.supabase.from("staff_members").insert(row).select().single();
    if (error) throw error;
    return result;
  });

export const deleteMyStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    // Audit F9: bookings.staff_id is ON DELETE SET NULL, so deleting a
    // staff member with live bookings silently orphaned them. Block the
    // delete while future non-cancelled bookings reference the row.
    const { count, error: countError } = await context.supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("staff_id", data.id)
      .eq("company_id", companyId)
      .neq("status", "cancelled")
      .gte("scheduled_at", new Date().toISOString());
    if (countError) throw countError;
    if ((count ?? 0) > 0) {
      throw new Error(
        `This staff member has ${count} upcoming booking(s). Cancel or reassign them before deleting the staff member.`,
      );
    }
    // Capture the linked login before the row is gone, so membership can
    // be cleaned up below.
    const { data: row } = await context.supabase
      .from("staff_members")
      .select("user_id")
      .eq("id", data.id)
      .eq("company_id", companyId)
      .maybeSingle();
    const linkedUserId = (row as { user_id?: string | null } | null)?.user_id ?? null;
    const { error } = await context.supabase
      .from("staff_members")
      .delete()
      .eq("id", data.id)
      .eq("company_id", companyId);
    if (error) throw error;
    if (linkedUserId && linkedUserId !== context.userId) {
      // Mirror the linkStaffByEmail unlink cleanup: drop this company's
      // membership when no other staff row still links the same login.
      // The global 'staff' user_roles grant is left alone — it may
      // serve another company.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: stillLinked } = await supabaseAdmin
        .from("staff_members")
        .select("id")
        .eq("company_id", companyId)
        .eq("user_id", linkedUserId)
        .limit(1);
      if (!stillLinked || stillLinked.length === 0) {
        const { error: removeError } = await supabaseAdmin
          .from("company_members")
          .delete()
          .eq("company_id", companyId)
          .eq("user_id", linkedUserId);
        if (removeError) {
          console.error("[staff] delete membership cleanup failed", removeError.message);
        }
      }
    }
    return { ok: true };
  });

export const linkStaffByEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z.object({ id: z.string().uuid(), email: z.string().email().nullable() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    // Previous link holder, for the unlink cleanup below.
    const { data: previous } = await context.supabase
      .from("staff_members")
      .select("user_id")
      .eq("id", data.id)
      .eq("company_id", companyId)
      .maybeSingle();
    const previousUserId = (previous as { user_id?: string | null } | null)?.user_id ?? null;
    if (data.email && previousUserId === context.userId) {
      throw new Error("Unlink your owner profile before linking another user here.");
    }
    let userId: string | null = null;
    if (data.email) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      // Look up the auth user by email using the Admin API. There is no
      // getUserByEmail in the installed @supabase/auth-js (2.116.0), so
      // page through listUsers until a match or exhaustion (audit F11) —
      // the old single page of 200 could never link a later user.
      const wanted = data.email.toLowerCase();
      let match: { id: string } | null = null;
      let page = 1;
      for (;;) {
        const { data: list, error } = await supabaseAdmin.auth.admin.listUsers({
          page,
          perPage: 200,
        });
        if (error) throw error;
        const found = list.users.find((u) => (u.email ?? "").toLowerCase() === wanted);
        if (found) {
          match = found;
          break;
        }
        if (list.users.length < 200) break;
        page += 1;
        if (page > 100) break;
      }
      if (!match) throw new Error("No user found with that email. They must sign up first.");
      userId = match.id;
      if (userId === context.userId) {
        throw new Error("Use the owner booking profile action to link your own account.");
      }
      // Audit F10: refuse to link the same login to a second staff row
      // in this company — a double link breaks every `.maybeSingle()`
      // staff lookup in the portal. The partial unique index in
      // 20261125020000 is the DB backstop for the same rule.
      const { data: alreadyLinked } = await context.supabase
        .from("staff_members")
        .select("id")
        .eq("company_id", companyId)
        .eq("user_id", userId)
        .neq("id", data.id)
        .maybeSingle();
      if (alreadyLinked) {
        throw new Error("This person is already linked to another staff member in this workspace.");
      }
    }
    const linkUpdate = context.supabase
      .from("staff_members")
      .update({ user_id: userId })
      .eq("id", data.id)
      .eq("company_id", companyId);
    const unchangedLink = previousUserId
      ? linkUpdate.eq("user_id", previousUserId)
      : linkUpdate.is("user_id", null);
    const { data: updated, error } = await unchangedLink.select().single();
    if (error) throw error;
    // Provision the workspace access the staff RPC gate requires.
    // resolveCallerCompanyId, can_view_booking_queue, and the
    // transition/cancel RPCs all require a company_members row (via
    // is_company_member) plus the 'staff' role grant (bookings.view /
    // bookings.edit / bookings.cancel via role_permissions). Linking a
    // staff record without these left the staff member able to list their
    // own bookings but forbidden from every status update and from the
    // bookings/customers pages ("No company found"). Mirror the SCIM
    // provisioning shape (scim-admin.server.ts) and the owner bootstrap
    // (companies.functions.ts): idempotent upserts, so a retry after a
    // partial failure is safe.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (userId) {
      const [roleGrant, membershipGrant] = await Promise.all([
        supabaseAdmin
          .from("user_roles")
          .upsert({ user_id: userId, role: "staff" }, { onConflict: "user_id,role" }),
        supabaseAdmin
          .from("company_members")
          .upsert(
            { company_id: companyId, user_id: userId, role: "staff" },
            { onConflict: "company_id,user_id" },
          ),
      ]);
      if (roleGrant.error || membershipGrant.error) {
        throw new Error("Staff linked but workspace access provisioning failed - retry the link.");
      }
    } else if (previousUserId && previousUserId !== context.userId) {
      // Unlink: drop this company's membership when no other staff row
      // in the company still links the same login. The global 'staff'
      // user_roles grant is left alone - it may serve another company.
      const { data: stillLinked } = await supabaseAdmin
        .from("staff_members")
        .select("id")
        .eq("company_id", companyId)
        .eq("user_id", previousUserId)
        .limit(1);
      if (!stillLinked || stillLinked.length === 0) {
        const { error: removeError } = await supabaseAdmin
          .from("company_members")
          .delete()
          .eq("company_id", companyId)
          .eq("user_id", previousUserId);
        if (removeError) {
          console.error("[staff] unlink membership cleanup failed", removeError.message);
        }
      }
    }
    return updated;
  });

/** Link an existing professional profile to the owner without granting staff access. */
export const claimOwnerBookingProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data: profile, error } = await context.supabase
      .from("staff_members")
      .update({ user_id: context.userId })
      .eq("company_id", companyId)
      .eq("id", data.id)
      .or(`user_id.is.null,user_id.eq.${context.userId}`)
      .select("id, user_id")
      .maybeSingle();

    if (error?.code === "23505") {
      throw new Error("Your QUE account already has a professional profile in this workspace.");
    }
    if (error) throw new Error("Your professional profile could not be linked.");
    if (!profile)
      throw new Error("This profile is unavailable or already belongs to another user.");
    return profile;
  });
