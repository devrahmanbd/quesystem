import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import type { SupabaseDatabaseClient } from "@/integrations/supabase/shared-client";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { buildOpsBriefing, OPS_BRIEFING_CONTRACT_VERSION } from "@/lib/ops-briefing";
import {
  FOLLOWUP_TASK_KINDS,
  FOLLOWUP_TASK_STATUSES,
  generateFollowUpsForBooking,
  listFollowUpTasks,
  setFollowUpTaskStatus,
} from "@/lib/followup-tasks";

/**
 * Ops briefing + follow-up task surface.
 *
 * Auth follows the project's standard: the `requireSupabaseAuth` middleware
 * verifies the caller's JWT claims and hands the server functions a scoped
 * Supabase client + userId. Company resolution checks owner_id first, then
 * company_members — a member may operate the briefing for the company they
 * belong to.
 *
 * The pure logic lives in ops-briefing.ts / followup-tasks.ts; this module
 * only adapts the wire (validation, company resolution, honest errors).
 */

async function resolveCompany(context: {
  supabase: SupabaseDatabaseClient;
  userId: string;
}): Promise<string | null> {
  const [{ data: owned }, { data: member }] = await Promise.all([
    context.supabase.from("companies").select("id").eq("owner_id", context.userId).maybeSingle(),
    context.supabase
      .from("company_members")
      .select("company_id")
      .eq("user_id", context.userId)
      .maybeSingle(),
  ]);
  let candidateId: string | null = owned?.id ?? null;
  if (!candidateId && member?.company_id) candidateId = member.company_id;
  if (!candidateId) return null;
  const { data: company, error } = await context.supabase
    .from("companies")
    .select("id")
    .eq("id", candidateId)
    .maybeSingle();
  if (error || !company) return null;
  return company.id;
}

const NoCompanyError = () => ({ ok: false as const, error: "no_company" });

const StatusUpdateSchema = z.object({
  taskId: z.string().uuid(),
  status: z.enum(FOLLOWUP_TASK_STATUSES as unknown as [string, ...string[]]),
});

const ManualFollowUpSchema = z.object({
  kind: z.enum(FOLLOWUP_TASK_KINDS as unknown as [string, ...string[]]),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).nullable().default(null),
  refBookingId: z.string().uuid().nullable().default(null),
  refProfileId: z.string().uuid().nullable().default(null),
  dueAt: z.string().nullable().default(null),
});

/**
 * Daily ops briefing — Now / Next / At-risk view of live fleet data.
 */
export const getOpsBriefing = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const companyId = await resolveCompany(context);
    if (!companyId) return NoCompanyError();
    const briefing = await buildOpsBriefing(companyId);
    return {
      ok: true as const,
      contractVersion: OPS_BRIEFING_CONTRACT_VERSION,
      generatedAt: new Date().toISOString(),
      briefing,
    };
  });

export const getMyFollowUpTasks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) =>
    z
      .object({
        status: z
          .enum([...FOLLOWUP_TASK_STATUSES] as [string, ...string[]])
          .nullable()
          .default(null),
        limit: z.number().int().min(1).max(500).default(100),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ context, data }) => {
    const companyId = await resolveCompany(context);
    if (!companyId) return NoCompanyError();
    const tasks = await listFollowUpTasks({
      companyId,
      status: data.status as import("@/lib/followup-tasks").FollowUpTaskStatus | null,
      limit: data.limit,
    });
    return { ok: true as const, tasks };
  });

export const closeFollowUpTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => StatusUpdateSchema.parse(d))
  .handler(async ({ context, data }) => {
    const companyId = await resolveCompany(context);
    if (!companyId) return NoCompanyError();
    await setFollowUpTaskStatus({
      taskId: data.taskId,
      companyId,
      status: data.status as import("@/lib/followup-tasks").FollowUpTaskStatus,
    });
    return { ok: true as const };
  });

/**
 * Manual follow-up task creation. The automatic writer is
 * `generateFollowUpsForBooking` (fires on no_show / confirmation_declined /
 * first_completed_visit); this surface lets an operator file a task by hand.
 */
export const createManualFollowUp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => ManualFollowUpSchema.parse(d))
  .handler(async ({ context, data }) => {
    const companyId = await resolveCompany(context);
    if (!companyId) return NoCompanyError();
    // A task filed against a booking belonging to a different company is
    // rejected — bookings are scoped to their company, not to the caller's.
    if (data.refBookingId) {
      const { data: booking, error } = await context.supabase
        .from("bookings")
        .select("id, company_id")
        .eq("id", data.refBookingId)
        .maybeSingle();
      if (error) throw new Response(error.message, { status: 500 });
      if (!booking) return { ok: false as const, error: "booking_not_found" };
      if (booking.company_id !== companyId) {
        return { ok: false as const, error: "booking_not_in_company" };
      }
    }
    const row = {
      company_id: companyId,
      kind: data.kind,
      ref_booking_id: data.refBookingId,
      ref_staff_id: null,
      title: data.title,
      description: data.description,
      assignee_staff_id: null,
      priority: 3,
      status: "open" as const,
      due_at: data.dueAt,
    };
    const { data: created, error } = await context.supabase
      .from("followup_tasks")
      .insert(row)
      .select()
      .single();
    if (error) throw new Response(error.message, { status: 500 });
    return { ok: true as const, task: created };
  });

/**
 * No-show reaction endpoint — mirrors what the booking status update does
 * automatically (`generateFollowUpsForBooking`), exposed so an operator or
 * an external automation (e.g. a future qbx voice flow) can trigger the
 * same recovery path with the same idempotency guarantees. The booking must
 * actually be in the no_show state; filing a recovery task against an
 * active booking would be noise, and noise is not productivity.
 */
export const reactToNoShow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ bookingId: z.string().uuid() }).parse(d ?? {}))
  .handler(async ({ context, data }) => {
    const companyId = await resolveCompany(context);
    if (!companyId) return NoCompanyError();
    const { data: booking, error: lookupError } = await context.supabase
      .from("bookings")
      .select("id, company_id, status")
      .eq("id", data.bookingId)
      .maybeSingle();
    if (lookupError) throw new Response(lookupError.message, { status: 500 });
    if (!booking) return { ok: false as const, error: "booking_not_found" };
    if (booking.company_id !== companyId) {
      return { ok: false as const, error: "booking_not_in_company" };
    }
    if (booking.status !== "no_show") {
      return { ok: false as const, error: "booking_not_no_show" };
    }
    const tasks = await generateFollowUpsForBooking({
      bookingId: data.bookingId,
      events: [{ type: "no_show" }],
    });
    return { ok: true as const, tasks };
  });

export const Route = createFileRoute("/api/public/ops-briefing")({});
