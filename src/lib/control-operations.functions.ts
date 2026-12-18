/**
 * QUE Platform Control Plane — Wave 4 Operations.
 *
 * Observability & Incidents, Infrastructure & System Health, Backups
 * & DR reads. Signals are measured from existing tables only; where no
 * signal exists (host CPU/memory/disk, container state) the state is
 * Unknown/unavailable — never a fabricated Healthy. Grafana/GlitchTip
 * links come from platform_observability config and are returned only
 * to AAL2 super admins; credential material (scrape token, DSN) is
 * never returned, only presence booleans. Incidents require the Wave 4
 * migration; until applied they report unavailable.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { assertSuperAdmin } from "@/lib/control-plane/super-admin.server";
import { recordAdminAudit } from "@/lib/control-plane/admin-audit.server";
import {
  isMissingSchemaError,
  measureSection,
  sectionUnavailable,
  unavailableReason,
  unwrap,
} from "@/lib/control-plane/wave3-shared";
import { freshnessState, incidentTransitionGuard } from "@/lib/control-plane/wave4-shared";

async function adminDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
type Db = Awaited<ReturnType<typeof adminDb>>;

async function countSince(
  db: Db,
  table: "platform_errors" | "security_events" | "notification_log",
  column: string,
  sinceIso: string,
  extra?: (q: never) => never,
) {
  let q = db.from(table).select("id", { count: "exact", head: true }).gte(column, sinceIso);
  if (extra) q = extra(q as never) as typeof q;
  const r = await q;
  if (r.error) throw r.error;
  return r.count ?? 0;
}

export const getOperationsHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const since24h = new Date(Date.now() - 86_400_000).toISOString();

    const errors = await measureSection("Platform errors (24h)", async () => {
      const total = await countSince(db, "platform_errors", "occurred_at", since24h);
      const recent = unwrap(
        await db
          .from("platform_errors")
          .select("id, occurred_at, level, source, message, company_id")
          .order("occurred_at", { ascending: false })
          .limit(25),
      );
      const bySource = new Map<string, number>();
      for (const r of recent) bySource.set(r.source, (bySource.get(r.source) ?? 0) + 1);
      return {
        total24h: total,
        recent,
        topSourcesInRecent: [...bySource.entries()].map(([source, count]) => ({ source, count })),
      };
    });

    const email = await measureSection("Email/notification delivery (24h)", async () => {
      const failed = await countSince(db, "notification_log", "created_at", since24h, (q) =>
        (q as { eq: (c: string, v: string) => never }).eq("status", "failed"),
      );
      const total = await countSince(db, "notification_log", "created_at", since24h);
      return { total24h: total, failed24h: failed };
    });

    const security = await measureSection("Security events (24h)", async () => {
      const total = await countSince(db, "security_events", "created_at", since24h);
      const critical = await countSince(db, "security_events", "created_at", since24h, (q) =>
        (q as { gte: (c: string, v: number) => never }).gte("severity", 4),
      );
      return { total24h: total, critical24h: critical };
    });

    const links = await measureSection("Observability links", async () => {
      const row = unwrap(
        await db.from("platform_observability").select("*").eq("id", true).maybeSingle(),
      );
      if (!row) return { configured: false };
      return {
        configured: true,
        // Links only, super-admin surface. No tokens/DSNs, ever.
        grafanaUrl: row.grafana_url,
        grafanaDashboardUrl: row.grafana_dashboard_url,
        sentryOrgSlug: row.sentry_org_slug,
        sentryProjectSlug: row.sentry_project_slug,
        sentryEnvironment: row.sentry_environment,
        hasSentryDsn: !!row.sentry_dsn,
        hasPrometheus: !!row.prometheus_url,
        hasScrapeToken: !!row.prometheus_scrape_token,
        trackingEnabled: row.tracking_enabled,
        updatedAt: row.updated_at,
      };
    });

    return {
      errors,
      email,
      security,
      links,
      hostMetrics: sectionUnavailable<string>(
        "Host CPU/memory/disk: Unknown — no host metrics signal reaches this console. Check Grafana/host monitoring; absence of data is not health.",
      ),
      apiLatency: sectionUnavailable<string>(
        "API latency: Unknown in this console — HTTP metrics live in the observability stack (Grafana), not in a table this surface can query.",
      ),
      logsNote:
        "Searchable logs here are platform_errors + security_events + audit_log (Activity & Audit tab). Full log search is Loki/Grafana via the configured link above.",
    };
  });

export const listIncidents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        status: z.enum(["all", "open", "investigating", "resolved", "closed"]).default("all"),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    return measureSection("Platform incidents", async () => {
      const query = db
        .from("platform_incidents")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      const filtered = data.status === "all" ? query : query.eq("status", data.status);
      const r = await filtered;
      if (r.error) throw r.error;
      return r.data ?? [];
    });
  });

export const createIncident = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        title: z.string().trim().min(3).max(200),
        severity: z.enum(["critical", "high", "medium", "low"]).default("medium"),
        source: z.enum(["manual", "platform_error", "alert", "security_event"]).default("manual"),
        sourceRef: z.string().trim().max(200).nullable().optional(),
        companyId: z.string().uuid().nullable().optional(),
        note: z.string().trim().max(8000).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const { data: incident, error } = await db
      .from("platform_incidents")
      .insert({
        title: data.title,
        severity: data.severity,
        source: data.source,
        source_ref: data.sourceRef ?? null,
        company_id: data.companyId ?? null,
        opened_by: context.userId,
      })
      .select()
      .single();
    if (error) {
      if (isMissingSchemaError(error))
        throw new Response(unavailableReason(error, "Platform incidents"), { status: 503 });
      throw new Response(error.message, { status: 500 });
    }
    const row = incident as unknown as { id: string };
    if (data.note) {
      await db.from("platform_incident_notes").insert({
        incident_id: row.id,
        author_id: context.userId,
        body: data.note,
        status_to: "open",
      });
    }
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: "incident.create",
      targetType: "platform_incident",
      targetId: row.id,
      metadata: { title: data.title, severity: data.severity, source: data.source },
    });
    return { incident: row };
  });

export const updateIncident = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z
      .object({
        incidentId: z.string().uuid(),
        status: z.enum(["open", "investigating", "resolved", "closed"]),
        note: z.string().trim().min(1).max(8000),
        resolution: z.string().trim().max(4000).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const current = await db
      .from("platform_incidents")
      .select("id, status")
      .eq("id", data.incidentId)
      .maybeSingle();
    if (current.error) {
      if (isMissingSchemaError(current.error))
        throw new Response(unavailableReason(current.error, "Platform incidents"), {
          status: 503,
        });
      throw new Response(current.error.message, { status: 500 });
    }
    if (!current.data) throw new Response("Incident not found", { status: 404 });
    const from = current.data.status;
    const guard = incidentTransitionGuard(from, data.status);
    if (guard) throw new Response(guard, { status: 400 });
    const patch: {
      status: string;
      updated_at: string;
      resolved_by?: string | null;
      resolved_at?: string | null;
      resolution?: string;
    } = {
      status: data.status,
      updated_at: new Date().toISOString(),
    };
    if (data.status === "resolved" || data.status === "closed") {
      patch.resolved_by = context.userId;
      patch.resolved_at = new Date().toISOString();
      if (data.resolution) patch.resolution = data.resolution;
    }
    if (data.status === "open") {
      patch.resolved_by = null;
      patch.resolved_at = null;
    }
    const { error } = await db.from("platform_incidents").update(patch).eq("id", data.incidentId);
    if (error) throw new Response(error.message, { status: 500 });
    const noteInsert = await db.from("platform_incident_notes").insert({
      incident_id: data.incidentId,
      author_id: context.userId,
      body: data.note,
      status_from: from,
      status_to: data.status,
    });
    if (noteInsert.error) throw new Response(noteInsert.error.message, { status: 500 });
    await recordAdminAudit(db, {
      actorId: context.userId,
      action: "incident.status_update",
      targetType: "platform_incident",
      targetId: data.incidentId,
      metadata: { from, to: data.status },
    });
    return { ok: true as const };
  });

export const listIncidentNotes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => z.object({ incidentId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    return measureSection("Incident history", async () => {
      const r = await db
        .from("platform_incident_notes")
        .select("*")
        .eq("incident_id", data.incidentId)
        .order("created_at", { ascending: false });
      if (r.error) throw r.error;
      return r.data ?? [];
    });
  });

export const getInfrastructureHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();

    const queues = await measureSection("Job queues", async () => {
      const rows = unwrap(
        await db
          .from("job_queue")
          .select("queue, attempts, last_error, completed_at, run_at")
          .order("created_at", { ascending: false })
          .limit(1000),
      );
      const byQueue = new Map<
        string,
        { queue: string; pending: number; failed: number; completed: number }
      >();
      for (const r of rows) {
        const b = byQueue.get(r.queue) ?? { queue: r.queue, pending: 0, failed: 0, completed: 0 };
        if (r.completed_at) b.completed += 1;
        else if (r.last_error) b.failed += 1;
        else b.pending += 1;
        byQueue.set(r.queue, b);
      }
      return [...byQueue.values()];
    });

    const integrations = await measureSection("Integration health", async () => {
      const rows = unwrap(
        await db
          .from("integration_health_status")
          .select("provider, status, last_check_at, consecutive_failures, degradation_message")
          .order("last_check_at", { ascending: false })
          .limit(200),
      );
      return rows.map((r) => ({
        ...r,
        freshness: freshnessState(r.last_check_at, 24).state,
      }));
    });

    const updates = await measureSection("System updates", async () =>
      unwrap(
        await db
          .from("system_updates")
          .select("id, target_tag, status, kind, created_at, finished_at, error")
          .order("created_at", { ascending: false })
          .limit(20),
      ),
    );

    const dbSignal = await measureSection("Database signal", async () => {
      const started = Date.now();
      const r = await db.from("companies").select("id", { count: "exact", head: true });
      if (r.error) throw r.error;
      return { reachable: true, probeMs: Date.now() - started, tenantCount: r.count ?? 0 };
    });

    return {
      queues,
      integrations,
      updates,
      dbSignal,
      containers: sectionUnavailable<string>(
        "Container/service state: Unknown — this console has no host/container signal and does not guess. Host state lives in host monitoring (Grafana) and systemd on the server.",
      ),
      note: "Read-only. No deploy/restart controls are exposed here; system-update execution stays behind its existing gated functions and owner release approval.",
    };
  });

export const getBackupsDr = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const runs = await measureSection("Backup runs", async () => {
      const rows = unwrap(
        await db
          .from("backup_runs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(30),
      );
      const latest = rows[0] ?? null;
      const latestOk = rows.find((r) => r.status === "success" || r.status === "completed") ?? null;
      return {
        runs: rows,
        latest,
        latestSuccessful: latestOk,
        freshness: freshnessState(latestOk?.created_at ?? latest?.created_at ?? null, 36),
      };
    });
    return {
      runs,
      walNote:
        "WAL archiving state is not measured by this console (no archiver signal reaches the app). Verify point-in-time recovery from host evidence / the reliability console — this page neither asserts WAL is on nor off.",
      drNote:
        "Restore execution runs outside the application boundary (host scripts under owner approval). This module shows recorded backup evidence and freshness only; stale or missing evidence reads Degraded/Unknown, never Healthy.",
    };
  });
