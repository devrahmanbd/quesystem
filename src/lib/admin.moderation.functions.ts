import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { z } from "zod";
import { reportAbuse, addBlocklistEntry } from "@/lib/blocklist.server";
import { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } from "@/lib/security-events.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export interface AbuseReportRow {
  id: string;
  booking_id: string;
  tenant_id: string;
  reported_by_email: string;
  reported_by_role: string;
  reason: string;
  status: string;
  created_at: string;
}

export interface BlocklistRow {
  id: string;
  tenant_id: string;
  scope: string;
  entry_type: string;
  entry_value: string;
  reason: string;
  created_by: string;
  created_at: string;
}

async function assertSuperAdmin(supabase: SupabaseClient<Database>, userId: string) {
  const { data: isAdmin } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "super_admin",
  });
  if (!isAdmin) throw new Response("Forbidden", { status: 403 });
}

// ── Abuse report submission (available to any authenticated user) ──

export const submitAbuseReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) =>
    z
      .object({
        bookingId: z.string().uuid(),
        tenantId: z.string().uuid(),
        reason: z.string().max(2000).default("spam"),
        reportedByRole: z.enum(["customer", "host", "staff", "anonymous"]).default("customer"),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const result = await reportAbuse({
      supabase: context.supabase,
      bookingId: data.bookingId,
      tenantId: data.tenantId,
      reportedByEmail: (context.claims?.email as string) ?? "anonymous",
      reportedByRole: data.reportedByRole,
      reason: data.reason,
    });
    if (!result.success) {
      console.error("[moderation] report failed:", result.error);
      throw new Error("Failed to submit report. Please try again.");
    }

    // Fire-and-forget security event
    logSecurityEvent(context.supabase, {
      tenantId: data.tenantId,
      event: SECURITY_EVENTS.ABUSE_REPORT_CREATED,
      severity: SECURITY_SEVERITY.WARNING,
      payload: { bookingId: data.bookingId, reason: data.reason.slice(0, 200) },
    }).catch(() => {});

    return { success: true };
  });

// ── Admin: list open abuse reports ──

export const listOpenAbuseReports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z.object({ limit: z.number().int().min(1).max(200).default(50) }).parse(d ?? {}),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);

    const { data: rows, error } = await context.supabase
      .from("abuse_reports")
      .select("*")
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw error;

    return (rows ?? []) as AbuseReportRow[];
  });

// ── Admin: review an abuse report (ignore or block) ──

export const reviewAbuseReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        reportId: z.string().uuid(),
        action: z.enum(["ignore", "block_email", "block_domain"]),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);

    // Fetch the report
    const { data: report, error: fetchErr } = await context.supabase
      .from("abuse_reports")
      .select("*")
      .eq("id", data.reportId)
      .single();
    if (fetchErr || !report) throw new Error("Report not found.");

    const newStatus = data.action === "ignore" ? "ignored" : "blocked";

    // Update report status
    const { error: updateErr } = await context.supabase
      .from("abuse_reports")
      .update({ status: newStatus })
      .eq("id", data.reportId);
    if (updateErr) throw updateErr;

    // If blocking: add blocklist entry
    if (data.action === "block_email") {
      await addBlocklistEntry({
        supabase: context.supabase,
        tenantId: report.tenant_id,
        scope: "global",
        entryType: "email",
        entryValue: report.reported_by_email,
        reason: `Abuse report ${data.reportId}: ${report.reason}`,
        createdBy: context.userId,
      });
    } else if (data.action === "block_domain") {
      // Extract domain from the reported booking's customer email
      const { data: booking } = await context.supabase
        .from("bookings")
        .select("customer_email")
        .eq("id", report.booking_id)
        .maybeSingle();
      const domain = booking?.customer_email?.split("@")[1];
      if (domain) {
        await addBlocklistEntry({
          supabase: context.supabase,
          tenantId: report.tenant_id,
          scope: "global",
          entryType: "domain",
          entryValue: domain,
          reason: `Abuse report ${data.reportId}: ${report.reason}`,
          createdBy: context.userId,
        });
      }
    }

    // Log the action
    logSecurityEvent(context.supabase, {
      tenantId: report.tenant_id,
      event: SECURITY_EVENTS.ABUSE_REPORT_BLOCKED,
      severity: data.action === "ignore" ? SECURITY_SEVERITY.INFO : SECURITY_SEVERITY.HIGH,
      payload: { reportId: data.reportId, action: data.action, bookingId: report.booking_id },
    }).catch(() => {});

    return { success: true, action: data.action };
  });

// ── Admin: list blocklist entries ──

export const listBlocklistEntries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z.object({ limit: z.number().int().min(1).max(500).default(100) }).parse(d ?? {}),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);

    const { data: rows, error } = await context.supabase
      .from("tenant_blocklists")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw error;

    return (rows ?? []) as BlocklistRow[];
  });

// ── Admin: add blocklist entry directly ──

export const adminAddBlocklistEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        tenantId: z.string().uuid(),
        scope: z.enum(["global", "org"]).default("global"),
        entryType: z.enum(["email", "domain"]),
        entryValue: z.string().min(3).max(320),
        reason: z.string().max(2000).default("abuse"),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);

    const result = await addBlocklistEntry({
      supabase: context.supabase,
      tenantId: data.tenantId,
      scope: data.scope,
      entryType: data.entryType,
      entryValue: data.entryValue,
      reason: data.reason,
      createdBy: context.userId,
    });

    if (!result.success) {
      throw new Error(result.error ?? "Failed to add blocklist entry.");
    }
    return { success: true };
  });
