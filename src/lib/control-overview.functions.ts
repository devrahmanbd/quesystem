/**
 * QUE Platform Control Plane — Wave 3 Overview command center.
 *
 * One aggregate read behind the super-admin boundary. Every section is
 * measured independently: a failed/absent source yields an explicit
 * `unavailable` section, never a fabricated zero. Reads use the service
 * client only AFTER assertSuperAdmin (role + allowlist + AAL2), so RLS
 * scoping cannot silently under-count platform totals.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { assertSuperAdmin } from "@/lib/control-plane/super-admin.server";
import {
  deriveOverviewAlerts,
  measureSection,
  quotaPressure,
  sectionOk,
  sectionUnavailable,
  unwrap,
  unwrapCount,
  type Section,
} from "@/lib/control-plane/wave3-shared";

const DAY = 24 * 60 * 60 * 1000;
const since = (days: number) => new Date(Date.now() - days * DAY).toISOString();

export const getControlOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const count = (q: PromiseLike<unknown>) =>
      q.then((r) => unwrapCount(r as { count: number | null; error: never }));

    const businesses = await measureSection("Businesses", async () => {
      const [total, suspended, published, withService, withStaff] = await Promise.all([
        count(db.from("companies").select("id", { count: "exact", head: true })),
        count(
          db
            .from("companies")
            .select("id", { count: "exact", head: true })
            .eq("is_suspended", true),
        ),
        count(
          db
            .from("companies")
            .select("id", { count: "exact", head: true })
            .eq("is_published", true),
        ),
        db
          .from("services")
          .select("company_id")
          .limit(5000)
          .then((r) => new Set(unwrap(r).map((x) => x.company_id)).size),
        db
          .from("staff_members")
          .select("company_id")
          .limit(5000)
          .then((r) => new Set(unwrap(r).map((x) => x.company_id)).size),
      ]);
      // Onboarding = not yet able to take a public booking (unpublished).
      // Derived readiness detail lives in the tenant view.
      return {
        total,
        active: total - suspended,
        suspended,
        published,
        onboarding: total - published,
        withService,
        withStaff,
      };
    });

    const people = await measureSection("Users by role", async () => {
      const [members, staffProfiles, customers, globalRoles, pendingInvites] = await Promise.all([
        db.from("company_members").select("role, user_id").limit(10000).then(unwrap),
        count(db.from("staff_members").select("id", { count: "exact", head: true })),
        db.from("customer_accounts").select("user_id").limit(10000).then(unwrap),
        db.from("user_roles").select("role, user_id").limit(10000).then(unwrap),
        count(
          db
            .from("invite_tokens")
            .select("id", { count: "exact", head: true })
            .eq("consumed", false)
            .eq("revoked", false)
            .gt("expires_at", new Date().toISOString()),
        ),
      ]);
      const byMembership: Record<string, number> = {};
      const memberUsers = new Set<string>();
      for (const m of members) {
        byMembership[String(m.role)] = (byMembership[String(m.role)] ?? 0) + 1;
        memberUsers.add(m.user_id);
      }
      const byGlobalRole: Record<string, number> = {};
      for (const r of globalRoles)
        byGlobalRole[String(r.role)] = (byGlobalRole[String(r.role)] ?? 0) + 1;
      return {
        ownerMemberships: byMembership.owner ?? 0,
        managerMemberships: byMembership.manager ?? 0,
        staffMemberships: byMembership.staff ?? 0,
        distinctMembers: memberUsers.size,
        staffProfiles,
        customerAccounts: customers.length,
        distinctCustomers: new Set(customers.map((c) => c.user_id).filter(Boolean)).size,
        globalRoles: byGlobalRole,
        pendingInvitations: pendingInvites,
        membershipsTotal: members.length,
      };
    });

    const commercial = await measureSection("Plans & subscriptions", async () => {
      const [subs, plans] = await Promise.all([
        db.from("subscriptions").select("status, plan_id").limit(10000).then(unwrap),
        db.from("plans").select("id, code, name, max_bookings_per_month, max_staff").then(unwrap),
      ]);
      const byStatus: Record<string, number> = {};
      const byPlan: Record<string, number> = {};
      const planName = new Map(plans.map((p) => [p.id, p.name]));
      for (const s of subs) {
        byStatus[s.status] = (byStatus[s.status] ?? 0) + 1;
        const name = planName.get(s.plan_id) ?? "Unknown plan";
        byPlan[name] = (byPlan[name] ?? 0) + 1;
      }
      return {
        subscriptionsTotal: subs.length,
        trialing: byStatus.trialing ?? 0,
        active: byStatus.active ?? 0,
        pastDue: byStatus.past_due ?? 0,
        cancelled: byStatus.cancelled ?? 0,
        otherStatuses: Object.fromEntries(
          Object.entries(byStatus).filter(
            ([k]) => !["trialing", "active", "past_due", "cancelled"].includes(k),
          ),
        ),
        businessesByPlan: byPlan,
        businessesWithoutSubscription:
          businesses.data === null ? null : Math.max(0, businesses.data.total - subs.length),
      };
    });

    const bookings = await measureSection("Booking activity", async () => {
      const [d7, d30, upcoming, cancelled30] = await Promise.all([
        count(
          db
            .from("bookings")
            .select("id", { count: "exact", head: true })
            .gte("created_at", since(7)),
        ),
        count(
          db
            .from("bookings")
            .select("id", { count: "exact", head: true })
            .gte("created_at", since(30)),
        ),
        count(
          db
            .from("bookings")
            .select("id", { count: "exact", head: true })
            .gte("scheduled_at", new Date().toISOString())
            .neq("status", "cancelled"),
        ),
        count(
          db
            .from("bookings")
            .select("id", { count: "exact", head: true })
            .gte("created_at", since(30))
            .eq("status", "cancelled"),
        ),
      ]);
      return { created7d: d7, created30d: d30, upcoming, cancelled30d: cancelled30 };
    });

    const quotas = await measureSection("Quota consumption", async () => {
      const [subs, plans, staffRows, bookingRows] = await Promise.all([
        db.from("subscriptions").select("company_id, plan_id").limit(10000).then(unwrap),
        db.from("plans").select("id, max_staff, max_bookings_per_month").then(unwrap),
        db.from("staff_members").select("company_id").limit(10000).then(unwrap),
        db
          .from("bookings")
          .select("company_id")
          .gte("created_at", since(30))
          .limit(20000)
          .then(unwrap),
      ]);
      const planById = new Map(plans.map((p) => [p.id, p]));
      const tally = (rows: { company_id: string }[]) => {
        const m = new Map<string, number>();
        for (const r of rows) m.set(r.company_id, (m.get(r.company_id) ?? 0) + 1);
        return m;
      };
      const staffBy = tally(staffRows);
      const bookingsBy = tally(bookingRows);
      const staffPressure = quotaPressure(
        subs.map((s) => ({
          used: staffBy.get(s.company_id) ?? 0,
          cap: planById.get(s.plan_id)?.max_staff ?? null,
        })),
      );
      const bookingPressure = quotaPressure(
        subs.map((s) => ({
          used: bookingsBy.get(s.company_id) ?? 0,
          cap: planById.get(s.plan_id)?.max_bookings_per_month ?? null,
        })),
      );
      return { staff: staffPressure, bookings30d: bookingPressure, subscribedTenants: subs.length };
    });

    const support = await measureSection("Support", async () => {
      const [ticketsOpen, sessionsOpen, tenantTicketsOpen] = await Promise.all([
        count(
          db
            .from("support_tickets")
            .select("id", { count: "exact", head: true })
            .not("status", "in", '("closed","resolved")'),
        ),
        count(
          db
            .from("conversation_sessions")
            .select("id", { count: "exact", head: true })
            .not("status", "in", '("closed","resolved")'),
        ),
        count(
          db
            .from("tenant_tickets")
            .select("id", { count: "exact", head: true })
            .not("status", "in", '("closed","resolved")'),
        ),
      ]);
      return {
        ticketsOpen,
        sessionsOpen,
        tenantTicketsOpen,
        totalOpen: ticketsOpen + sessionsOpen + tenantTicketsOpen,
      };
    });

    const incidents = await measureSection("Errors & security", async () => {
      const [e24, e7, crit7, sec7] = await Promise.all([
        db
          .from("platform_errors")
          .select("level")
          .gte("occurred_at", since(1))
          .limit(5000)
          .then(unwrap),
        count(
          db
            .from("platform_errors")
            .select("id", { count: "exact", head: true })
            .gte("occurred_at", since(7)),
        ),
        count(
          db
            .from("security_events")
            .select("id", { count: "exact", head: true })
            .gte("created_at", since(7))
            .eq("severity", "critical" as never),
        ),
        count(
          db
            .from("security_events")
            .select("id", { count: "exact", head: true })
            .gte("created_at", since(7)),
        ),
      ]);
      const byLevel: Record<string, number> = {};
      for (const r of e24) byLevel[r.level] = (byLevel[r.level] ?? 0) + 1;
      return {
        errors24h: e24.length,
        errorsByLevel24h: byLevel,
        errors7d: e7,
        securityCritical7d: crit7,
        securityEvents7d: sec7,
      };
    });
    if (incidents.data && (incidents.data.errors24h > 0 || incidents.data.securityCritical7d > 0)) {
      incidents.state = "degraded";
    }

    const email = await measureSection("Email health", async () => {
      const [sent24, failed24, failed7] = await Promise.all([
        count(
          db
            .from("notifications")
            .select("id", { count: "exact", head: true })
            .eq("channel", "email")
            .gte("created_at", since(1))
            .eq("status", "sent"),
        ),
        count(
          db
            .from("notifications")
            .select("id", { count: "exact", head: true })
            .eq("channel", "email")
            .gte("created_at", since(1))
            .eq("status", "failed"),
        ),
        count(
          db
            .from("notification_log")
            .select("id", { count: "exact", head: true })
            .eq("channel", "email")
            .gte("created_at", since(7))
            .eq("status", "failed"),
        ),
      ]);
      return { sent24h: sent24, failed24h: failed24, logFailures7d: failed7 };
    });
    if (email.data && email.data.failed24h > 0) email.state = "degraded";

    const availability = await measureSection("DB / app availability", async () => {
      const { runHealthCheck } = await import("@/lib/health-check");
      const h = await runHealthCheck();
      return { status: h.status, db: h.db, dbMs: h.db_ms, checkedAt: h.ts };
    });
    if (availability.data && availability.data.db !== "ok") availability.state = "degraded";

    const infra = await measureSection("Infrastructure", async () => {
      const [integrations, jobsPending, jobsFailed] = await Promise.all([
        db
          .from("integration_health_status")
          .select("status, circuit_state")
          .limit(1000)
          .then(unwrap),
        count(
          db
            .from("job_queue")
            .select("id", { count: "exact", head: true })
            .is("completed_at", null),
        ),
        count(
          db
            .from("job_queue")
            .select("id", { count: "exact", head: true })
            .is("completed_at", null)
            .not("last_error", "is", null),
        ),
      ]);
      const byStatus: Record<string, number> = {};
      for (const r of integrations) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
      return {
        integrationsByStatus: byStatus,
        integrationsTotal: integrations.length,
        jobsPending,
        jobsWithError: jobsFailed,
      };
    });
    if (infra.data && infra.data.jobsWithError > 0) infra.state = "degraded";

    const backups: Section<{
      latestStatus: string;
      latestAt: string | null;
      ageHours: number | null;
      recordedRuns: number;
    }> = await measureSection("Backups", async () => {
      const rows = unwrap(
        await db
          .from("backup_runs")
          .select("status, stamp, created_at")
          .order("created_at", { ascending: false })
          .limit(5),
      );
      if (rows.length === 0) throw new Error("no backup runs recorded in backup_runs");
      const latest = rows[0];
      const at = (latest.created_at as string | null) ?? null;
      return {
        latestStatus: latest.status,
        latestAt: at,
        ageHours: at ? (Date.now() - new Date(at).getTime()) / 3_600_000 : null,
        recordedRuns: rows.length,
      };
    });
    if (backups.data && backups.data.ageHours !== null && backups.data.ageHours > 48) {
      backups.state = "stale";
      backups.detail = "Latest recorded backup evidence is over 48h old.";
    }

    const buildSha =
      process.env.BUILD_SHA ?? process.env.GIT_COMMIT_SHA ?? process.env.SOURCE_COMMIT ?? null;
    const deployment: Section<{ buildSha: string | null; nodeEnv: string | null }> = buildSha
      ? sectionOk({ buildSha, nodeEnv: process.env.NODE_ENV ?? null })
      : sectionUnavailable(
          "Deployment build SHA unavailable: no BUILD_SHA/GIT_COMMIT_SHA is set in the app environment.",
        );

    const activity = await measureSection("Recent activity", async () => {
      const rows = unwrap(
        await db
          .from("audit_log")
          .select("id, action, target_type, created_at")
          .order("created_at", { ascending: false })
          .limit(10),
      );
      return rows.map((r) => ({
        id: r.id,
        action: r.action,
        targetType: r.target_type,
        createdAt: r.created_at as string,
      }));
    });

    const alerts = deriveOverviewAlerts({
      errors24h: incidents.data?.errors24h ?? null,
      securityCritical7d: incidents.data?.securityCritical7d ?? null,
      suspendedTenants: businesses.data?.suspended ?? null,
      pastDueSubscriptions: commercial.data?.pastDue ?? null,
      supportOpen: support.data?.totalOpen ?? null,
      emailFailures24h: email.data?.failed24h ?? null,
      latestBackupAgeHours: backups.data?.ageHours ?? null,
      backupState: backups.state,
      pendingInvitations: people.data?.pendingInvitations ?? null,
    });

    return {
      generatedAt: new Date().toISOString(),
      businesses,
      people,
      commercial,
      bookings,
      quotas,
      support,
      incidents,
      email,
      availability,
      infra,
      backups,
      deployment,
      activity,
      alerts,
    };
  });
