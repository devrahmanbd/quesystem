import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { assertSuperAdmin } from "@/lib/control-plane/super-admin.server";
import { recordAdminAudit } from "@/lib/control-plane/admin-audit.server";
import { COMPANY_ROW_COLUMNS } from "./companies.functions";

/* ---------------- Public help-page submission ---------------- */

const submitSchema = z.object({
  contact_email: z.string().trim().email().max(255),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(4000),
  category: z.enum(["account_recovery", "billing", "technical", "other"]),
});

export const submitSupportTicket = createServerFn({ method: "POST" })
  .inputValidator((d) => submitSchema.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Optional: capture authenticated user id from bearer if available.
    const { error } = await supabaseAdmin.from("support_tickets").insert({
      ...data,
      priority: data.category === "account_recovery" ? 1 : 3,
    });
    if (error) throw new Response(error.message, { status: 500 });
    return { ok: true };
  });

/* ---------------- Super-admin support inbox ---------------- */

export const listSupportTickets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) => z.object({ status: z.string().default("open") }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    let q = context.supabase
      .from("support_tickets")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (data.status !== "all")
      q = q.eq("status", data.status as "open" | "in_progress" | "resolved" | "closed");
    const { data: rows, error } = await q;
    if (error) throw new Response(error.message, { status: 500 });
    return rows ?? [];
  });

export const updateSupportTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
        admin_notes: z.string().max(8000).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const { id, ...patch } = data;
    const { error } = await context.supabase.from("support_tickets").update(patch).eq("id", id);
    if (error) throw new Response(error.message, { status: 500 });
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "support.ticket_update",
      targetType: "support_ticket",
      targetId: id,
      metadata: { fields: Object.keys(patch), status: patch.status ?? null },
    });
    return { ok: true };
  });

export const sendSupportRecoveryEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) =>
    z.object({ ticketId: z.string().uuid(), redirectTo: z.string().url() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const { data: t, error: tErr } = await context.supabase
      .from("support_tickets")
      .select("contact_email")
      .eq("id", data.ticketId)
      .maybeSingle();
    if (tErr || !t) throw new Response("Ticket not found", { status: 404 });
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.resetPasswordForEmail(t.contact_email, {
      redirectTo: data.redirectTo,
    });
    if (error) throw new Response(error.message, { status: 500 });
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "support.recovery_email_send",
      targetType: "support_ticket",
      targetId: data.ticketId,
    });
    return { ok: true, email: t.contact_email };
  });

/* ---------------- Owner / tenant tickets ---------------- */

export const getMyPrimaryCompany = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { data: owned } = await context.supabase
      .from("companies")
      .select(COMPANY_ROW_COLUMNS)
      .eq("owner_id", context.userId)
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (owned) return { company: owned, role: "owner" as const };
    const { data: mem } = await context.supabase
      .from("company_members")
      .select(`company_id, companies(${COMPANY_ROW_COLUMNS})`)
      .eq("user_id", context.userId)
      .limit(1)
      .maybeSingle();
    return { company: mem?.companies ?? null, role: "member" as const };
  });

export const listTenantTickets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { data: staff, error: staffError } = await context.supabase
      .from("company_members")
      .select("user_id")
      .eq("company_id", data.companyId);
    const { data: tickets, error } = await context.supabase
      .from("tenant_tickets")
      .select("*")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Response(error.message, { status: 500 });
    if (staffError) throw new Response("Could not load ticket assignees", { status: 500 });
    const members = staff ?? [];
    if (members.length === 0) return { staff: [], tickets: tickets ?? [] };
    const { data: profiles, error: profileError } = await context.supabase
      .from("profiles")
      .select("id, display_name")
      .in(
        "id",
        members.map(({ user_id }) => user_id),
      );
    if (profileError) throw new Response("Could not load assignee profiles", { status: 500 });
    const byId = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
    return {
      staff: members.map(({ user_id }) => ({ user_id, profiles: byId.get(user_id) ?? null })),
      tickets: tickets ?? [],
    };
  });

export const createTenantTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d) =>
    z
      .object({
        company_id: z.string().uuid(),
        subject: z.string().trim().min(1).max(200),
        body: z.string().max(8000).optional().default(""),
        customer_email: z.string().email().nullable().optional(),
        assigned_to: z.string().uuid().nullable().optional(),
        priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("tenant_tickets").insert({
      ...data,
      created_by: context.userId,
      assigned_to: data.assigned_to || null,
      customer_email: data.customer_email || null,
    });
    if (error) throw new Response(error.message, { status: 500 });
    return { ok: true };
  });

export const updateTenantTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
        priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
        assigned_to: z.string().uuid().nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const { id, ...patch } = data;
    const { error } = await context.supabase.from("tenant_tickets").update(patch).eq("id", id);
    if (error) throw new Response(error.message, { status: 500 });
    return { ok: true };
  });
