import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function myCompanyId(supabase: any, userId: string): Promise<string> {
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
  .middleware([requireSupabaseAuth])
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

const staffInput = z.object({
  id: z.string().uuid().optional(),
  display_name: z.string().min(1).max(120),
  title: z.string().max(120).nullable().optional(),
  bio: z.string().max(1000).nullable().optional(),
  avatar_url: z.string().max(500).nullable().optional(),
  sort_order: z.number().int().min(0).default(0),
});

export const upsertMyStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => staffInput.parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    if (!data.id) {
      const { enforceQuota } = await import("./quota-enforce");
      await enforceQuota(context.supabase, companyId, "staff");
    }
    const row = { ...data, company_id: companyId };
    const { data: result, error } = data.id
      ? await context.supabase
          .from("staff_members")
          .update(row)
          .eq("id", data.id)
          .eq("company_id", companyId)
          .select()
          .single()
      : await context.supabase.from("staff_members").insert(row).select().single();
    if (error) throw error;
    return result;
  });

export const deleteMyStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("staff_members")
      .delete()
      .eq("id", data.id)
      .eq("company_id", companyId);
    if (error) throw error;
    return { ok: true };
  });

export const linkStaffByEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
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
    let userId: string | null = null;
    if (data.email) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      // Look up the auth user by email using the Admin API
      const { data: list, error } = await supabaseAdmin.auth.admin.listUsers({
        page: 1,
        perPage: 200,
      });
      if (error) throw error;
      const match = list.users.find(
        (u) => (u.email ?? "").toLowerCase() === data.email!.toLowerCase(),
      );
      if (!match) throw new Error("No user found with that email. They must sign up first.");
      userId = match.id;
    }
    const { data: updated, error } = await context.supabase
      .from("staff_members")
      .update({ user_id: userId })
      .eq("id", data.id)
      .eq("company_id", companyId)
      .select()
      .single();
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
        (supabaseAdmin as any)
          .from("user_roles")
          .upsert({ user_id: userId, role: "staff" }, { onConflict: "user_id,role" }),
        (supabaseAdmin as any)
          .from("company_members")
          .upsert(
            { company_id: companyId, user_id: userId, role: "staff" },
            { onConflict: "company_id,user_id" },
          ),
      ]);
      if (roleGrant.error || membershipGrant.error) {
        throw new Error("Staff linked but workspace access provisioning failed - retry the link.");
      }
    } else if (previousUserId) {
      // Unlink: drop this company's membership when no other staff row
      // in the company still links the same login. The global 'staff'
      // user_roles grant is left alone - it may serve another company.
      const { data: stillLinked } = await (supabaseAdmin as any)
        .from("staff_members")
        .select("id")
        .eq("company_id", companyId)
        .eq("user_id", previousUserId)
        .limit(1);
      if (!stillLinked || stillLinked.length === 0) {
        const { error: removeError } = await (supabaseAdmin as any)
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
