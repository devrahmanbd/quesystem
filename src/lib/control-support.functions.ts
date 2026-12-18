/**
 * QUE Platform Control Plane — Wave 4 Support & Customer Management.
 *
 * Ticket queue over support_tickets (assign/status/priority/category),
 * detail with append-only internal notes (support_ticket_notes),
 * tenant/user cross-links, tenant tickets + AI conversation sessions
 * in one unified view, related platform errors. Notes require the
 * Wave 2 migration; until applied they report unavailable and the
 * legacy admin_notes field remains editable.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { assertSuperAdmin } from "@/lib/control-plane/super-admin.server";
import { recordAdminAudit } from "@/lib/control-plane/admin-audit.server";
import { ilikePattern, pageRange, paginatedResult } from "@/lib/control-plane/pagination";
import {
  isMissingSchemaError,
  measureSection,
  unavailableReason,
  unwrap,
} from "@/lib/control-plane/wave3-shared";
import { supportQueueInput, ticketPriorityLabel } from "@/lib/control-plane/wave4-shared";

async function adminDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const listSupportQueue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => supportQueueInput.parse(d ?? {}))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    let q = db
      .from("support_tickets")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false });
    if (data.status !== "all") q = q.eq("status", data.status);
    if (data.category !== "all") q = q.eq("category", data.category);
    if (data.priority) q = q.eq("priority", data.priority);
    if (data.assignedTo) q = q.eq("assigned_to", data.assignedTo);
    if (data.unassignedOnly) q = q.is("assigned_to", null);
    const pattern = ilikePattern(data.search);
    if (pattern) q = q.or(`subject.ilike.${pattern},contact_email.ilike.${pattern}`);
    const { from, to } = pageRange(data);
    const r = await q.range(from, to);
    if (r.error) throw new Response(r.error.message, { status: 500 });

    const tenantTickets = await measureSection("Tenant tickets", async () =>
      unwrap(
        await db
          .from("tenant_tickets")
          .select(
            "id, company_id, subject, status, priority, customer_email, assigned_to, created_at, companies(name, slug)",
          )
          .order("created_at", { ascending: false })
          .limit(50),
      ),
    );
    const aiSessions = await measureSection("AI support sessions", async () => {
      const rows = unwrap(
        await db
          .from("conversation_sessions")
          .select(
            "id, company_id, channel, status, priority, agent_paused, last_message_at, created_at",
          )
          .order("last_message_at", { ascending: false })
          .limit(50),
      );
      const open = rows.filter((s) => !["resolved", "closed"].includes(s.status)).length;
      return { recent: rows, openInRecent: open };
    });

    return {
      tickets: paginatedResult(
        (r.data ?? []).map((t) => ({ ...t, priorityLabel: ticketPriorityLabel(t.priority) })),
        r.count ?? 0,
        data,
      ),
      tenantTickets,
      aiSessions,
    };
  });

export const getSupportTicketDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => z.object({ ticketId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const ticket = unwrap(
      await db.from("support_tickets").select("*").eq("id", data.ticketId).maybeSingle(),
    );
    if (!ticket) throw new Response("Ticket not found", { status: 404 });

    const notes = await measureSection("Internal notes", async () =>
      unwrap(
        await db
          .from("support_ticket_notes")
          .select("*")
          .eq("ticket_id", data.ticketId)
          .order("created_at", { ascending: false }),
      ),
    );

    // Cross-links: companies the requester belongs to / owns.
    const companies = await measureSection("Requester companies", async () => {
      if (!ticket.user_id) return [];
      const owned = unwrap(
        await db.from("companies").select("id, name, slug").eq("owner_id", ticket.user_id),
      );
      const member = unwrap(
        await db
          .from("company_members")
          .select("company_id, role, companies(id, name, slug)")
          .eq("user_id", ticket.user_id),
      );
      return [
        ...owned.map((c) => ({ ...c, relation: "owner" })),
        ...member.map((m) => {
          const c = m.companies as { id: string; name: string; slug: string } | null;
          return {
            id: m.company_id,
            name: c?.name ?? null,
            slug: c?.slug ?? null,
            relation: m.role,
          };
        }),
      ];
    });

    const relatedErrors = await measureSection("Related platform errors", async () => {
      if (!ticket.user_id) return [];
      return unwrap(
        await db
          .from("platform_errors")
          .select("id, occurred_at, level, source, message")
          .eq("user_id", ticket.user_id)
          .order("occurred_at", { ascending: false })
          .limit(20),
      );
    });

    return {
      ticket: { ...ticket, priorityLabel: ticketPriorityLabel(ticket.priority) },
      notes,
      companies,
      relatedErrors,
    };
  });

export const updateSupportTicketAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        ticketId: z.string().uuid(),
        status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
        priority: z.number().int().min(1).max(5).optional(),
        category: z.enum(["account_recovery", "billing", "technical", "other"]).optional(),
        assignedTo: z.string().uuid().nullable().optional(),
        adminNotes: z.string().max(8000).optional(),
        reason: z.string().trim().min(3).max(500),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const before = unwrap(
      await db
        .from("support_tickets")
        .select("id, status, priority, category, assigned_to")
        .eq("id", data.ticketId)
        .maybeSingle(),
    );
    if (!before) throw new Response("Ticket not found", { status: 404 });
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (data.status) patch.status = data.status;
    if (data.priority) patch.priority = data.priority;
    if (data.category) patch.category = data.category;
    if (data.assignedTo !== undefined) patch.assigned_to = data.assignedTo;
    if (data.adminNotes !== undefined) patch.admin_notes = data.adminNotes;
    const { error } = await db
      .from("support_tickets")
      .update(patch as never)
      .eq("id", data.ticketId);
    if (error) throw new Response(error.message, { status: 500 });
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: "support.ticket_update",
      targetType: "support_ticket",
      targetId: data.ticketId,
      metadata: { reason: data.reason, before, after: patch },
    });
    return { ok: true as const };
  });

export const addSupportTicketNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z.object({ ticketId: z.string().uuid(), body: z.string().trim().min(1).max(8000) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const ticket = unwrap(
      await db.from("support_tickets").select("id").eq("id", data.ticketId).maybeSingle(),
    );
    if (!ticket) throw new Response("Ticket not found", { status: 404 });
    const { data: note, error } = await db
      .from("support_ticket_notes")
      .insert({ ticket_id: data.ticketId, author_id: context.userId, body: data.body })
      .select()
      .single();
    if (error) {
      if (isMissingSchemaError(error))
        throw new Response(unavailableReason(error, "Support ticket notes"), { status: 503 });
      throw new Response(error.message, { status: 500 });
    }
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: "support.ticket_note_add",
      targetType: "support_ticket",
      targetId: data.ticketId,
      metadata: { note_id: note.id },
    });
    return { note };
  });
