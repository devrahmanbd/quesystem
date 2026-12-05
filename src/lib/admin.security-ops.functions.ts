/**
 * Phase 28: consolidated security-ops server functions for /admin/security-overview.
 *
 * Every function is super-admin-only and reads exclusively from the platform
 * audit surface (security_events, tenant_blocklists, abuse_reports,
 * payment_disputes, api_keys abuse state, dr health). No tenant data is
 * exposed here; this is a fleet-level SecOps view.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";

/** Consolidated security-ops snapshot returned to the admin dashboard. */
export interface SecurityOpsOverview {
  /** Open abuse reports awaiting review. */
  openAbuseReports: number;
  /** Blocklist entries added in the last 7 days. */
  recentBlocklistEntries: number;
  /** API keys currently in review or suspended. */
  apiKeysInReview: number;
  /** API keys currently banned. */
  apiKeysBanned: number;
  /** Active (non-resolved) payment disputes. */
  activeDisputes: number;
  /** Dispute-to-confirmed-booking ratio in the last hour. */
  disputeRate: number;
  /** Age of the most recent backup in seconds. */
  backupAgeSeconds: number;
  /** Age of the most recent restore drill in seconds (0 = never). */
  lastDrillAgeSeconds: number;
  /** Fail-closed rate-limit events in the last hour. */
  failClosedEvents: number;
  /** Cross-tenant attempt events in the last hour. */
  crossTenantAttempts: number;
  /** ATO-pattern events in the last hour. */
  atoAttempts: number;
  /** Webhook delivery failures in the last hour. */
  webhookDeliveryFailures: number;
  /** Total security events in the table. */
  totalSecurityEvents: number;
  /** Events with a valid chain hash. */
  chainedEvents: number;
  /** Events written before the Phase 28 chain rollout. */
  preChainEvents: number;
  /** Most recent security events (up to 20). */
  recentEvents: Array<{
    id: string;
    tenant_id: string;
    event: string;
    severity: number;
    ip: string | null;
    created_at: string;
    chain_hash: string | null;
  }>;
  /** Open abuse reports awaiting review (up to 20 full rows). */
  openAbuseReportRows: Array<{
    id: string;
    booking_id: string;
    tenant_id: string;
    reported_by_email: string;
    reason: string;
    status: string;
    created_at: string;
  }>;
  /** Recent blocklist entries (up to 20 full rows). */
  recentBlocklistRows: Array<{
    id: string;
    tenant_id: string;
    scope: string;
    entry_type: string;
    entry_value: string;
    reason: string;
    created_at: string;
  }>;
}

async function assertSuperAdmin(supabase: any, userId: string) {
  const { data: isAdmin } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "super_admin",
  });
  if (!isAdmin) throw new Response("Forbidden", { status: 403 });
}

/**
 * Build the consolidated security-ops overview. Super-admin only; fires all
 * reads concurrently against the platform tables.
 */
export const getAdminSecurityOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await assertSuperAdmin(supabase, userId);

    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const since7d = new Date(Date.now() - 7 * 86_400_000).toISOString();

    const [
      openAbuseRes,
      blocklistRes,
      apiReviewRes,
      apiBannedRes,
      disputesRes,
      confirmedBookingsRes,
      failClosedRes,
      crossTenantRes,
      atoRes,
      webhookFailRes,
      totalEventsRes,
      chainedEventsRes,
      preChainRes,
      recentEventsRes,
      backupHealthRes,
      drillHealthRes,
      openAbuseReportsRes,
      blocklistRowsRes,
    ] = await Promise.all([
      (supabase as any)
        .from("abuse_reports" as never)
        .select("id", { count: "exact" })
        .eq("status", "open"),
      (supabase as any)
        .from("tenant_blocklists" as never)
        .select("id", { count: "exact" })
        .gte("created_at", since7d),
      (supabase as any)
        .from("api_keys" as never)
        .select("id", { count: "exact" })
        .in("status", ["review", "suspended"]),
      (supabase as any)
        .from("api_keys" as never)
        .select("id", { count: "exact" })
        .eq("status", "banned"),
      (supabase as any)
        .from("payment_disputes" as never)
        .select("id", { count: "exact" })
        .neq("status", "resolved"),
      (supabase as any)
        .from("bookings")
        .select("id", { count: "exact" })
        .eq("status", "confirmed")
        .gte("created_at", since),
      (supabase as any)
        .from("security_events" as never)
        .select("id", { count: "exact" })
        .eq("event", "abuse.rate_limit_fail_closed")
        .gte("created_at", since),
      (supabase as any)
        .from("security_events" as never)
        .select("id", { count: "exact" })
        .in("event", [
          "cross_tenant.read_attempt",
          "cross_tenant.write_attempt",
          "booking.foreign_uuid_access",
        ])
        .gte("created_at", since),
      (supabase as any)
        .from("security_events" as never)
        .select("id", { count: "exact" })
        .in("event", [
          "auth.signin_failed_burst",
          "auth.account_lock_triggered",
          "auth.password_reset_probe",
          "auth.mfa_totp_failed",
        ])
        .gte("created_at", since),
      (supabase as any)
        .from("webhook_delivery_attempts" as never)
        .select("id", { count: "exact" })
        .eq("success", false)
        .gte("created_at", since),
      (supabase as any)
        .from("security_events" as never)
        .select("id", { count: "exact", head: true }),
      (supabase as any)
        .from("security_events" as never)
        .select("id", { count: "exact", head: true })
        .not("chain_hash", "is", null),
      (supabase as any)
        .from("security_events" as never)
        .select("id", { count: "exact", head: true })
        .is("chain_hash", null),
      (supabase as any)
        .from("security_events" as never)
        .select("id, tenant_id, event, severity, ip, created_at, chain_hash")
        .order("created_at", { ascending: false })
        .limit(20),
      import("@/lib/disaster-recovery.server").then((m) => m.getLastBackupAgeSeconds(supabase)),
      import("@/lib/disaster-recovery.server").then((m) => m.getLastVerifiedRestore(supabase)),
      // Open abuse reports (full rows, up to 20)
      (supabase as any)
        .from("abuse_reports" as never)
        .select("id, booking_id, tenant_id, reported_by_email, reason, status, created_at")
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(20),
      // Recent blocklist entries (full rows, up to 20)
      (supabase as any)
        .from("tenant_blocklists" as never)
        .select("id, tenant_id, scope, entry_type, entry_value, reason, created_at")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    const disputes = disputesRes.count ?? 0;
    const confirmed = confirmedBookingsRes.count ?? 0;
    const disputeRate = confirmed > 0 ? disputes / confirmed : 0;

    // DR age: default to 0 when no backup has ever run (falsy-safe for the
    // dashboard rather than an unbounded sentinel).
    const backupAgeSeconds =
      typeof backupHealthRes === "number" && backupHealthRes > 0 ? backupHealthRes : 0;
    const drillAgeSeconds =
      typeof drillHealthRes === "object" && drillHealthRes !== null && drillHealthRes.age_seconds
        ? drillHealthRes.age_seconds
        : 0;
    const lastDrillAgeSeconds =
      typeof drillAgeSeconds === "number" && drillAgeSeconds > 0 ? drillAgeSeconds : 0;

    const safe: SecurityOpsOverview = {
      openAbuseReports: openAbuseRes.count ?? 0,
      recentBlocklistEntries: blocklistRes.count ?? 0,
      apiKeysInReview: apiReviewRes.count ?? 0,
      apiKeysBanned: apiBannedRes.count ?? 0,
      activeDisputes: disputes,
      disputeRate,
      backupAgeSeconds,
      lastDrillAgeSeconds,
      failClosedEvents: failClosedRes.count ?? 0,
      crossTenantAttempts: crossTenantRes.count ?? 0,
      atoAttempts: atoRes.count ?? 0,
      webhookDeliveryFailures: webhookFailRes.count ?? 0,
      totalSecurityEvents: totalEventsRes.count ?? 0,
      chainedEvents: chainedEventsRes.count ?? 0,
      preChainEvents: preChainRes.count ?? 0,
      recentEvents: (recentEventsRes.data ?? []).map((e: any) => ({
        id: e.id,
        tenant_id: e.tenant_id,
        event: e.event,
        severity: e.severity,
        ip: e.ip,
        created_at: e.created_at,
        chain_hash: e.chain_hash,
      })),
      openAbuseReportRows: (openAbuseReportsRes.data ?? []).map((r: any) => ({
        id: r.id,
        booking_id: r.booking_id,
        tenant_id: r.tenant_id,
        reported_by_email: r.reported_by_email,
        reason: r.reason,
        status: r.status,
        created_at: r.created_at,
      })),
      recentBlocklistRows: (blocklistRowsRes.data ?? []).map((b: any) => ({
        id: b.id,
        tenant_id: b.tenant_id,
        scope: b.scope,
        entry_type: b.entry_type,
        entry_value: b.entry_value,
        reason: b.reason,
        created_at: b.created_at,
      })),
    };
    return safe;
  });
