/**
 * QUE Platform Control Plane — Wave 4 Activity & Audit.
 *
 * One searchable browser over audit_log, security_events,
 * platform_errors, subscription_events, promotion redemptions,
 * platform ledger entries and support tickets. Each source is queried
 * with the Wave 2 indexes (date/tenant/actor/category/severity/
 * correlation) and merged; a source whose table is not applied yet
 * reports unavailable instead of silently contributing zero rows.
 * Membership/role/invitation/auth/tenant/plan/subscription/promotion/
 * financial/admin actions all land in audit_log (recordAdminAudit +
 * RPC audits), so the audit source covers those categories.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { assertSuperAdmin } from "@/lib/control-plane/super-admin.server";
import { ilikePattern, paginatedResult } from "@/lib/control-plane/pagination";
import { measureSection, unwrap, type Section } from "@/lib/control-plane/wave3-shared";
import {
  activityCategory,
  activityInput,
  errorSeverityLabel,
  mergeActivityEvents,
  securitySeverityLabel,
  type ActivityEvent,
  type ActivitySource,
} from "@/lib/control-plane/wave4-shared";

async function adminDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
type Db = Awaited<ReturnType<typeof adminDb>>;
type Input = ReturnType<typeof activityInput.parse>;

const PER_SOURCE_CAP = 500;

async function fromAudit(db: Db, d: Input): Promise<ActivityEvent[]> {
  let q = db
    .from("audit_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(PER_SOURCE_CAP);
  if (d.from) q = q.gte("created_at", d.from);
  if (d.to) q = q.lte("created_at", d.to);
  if (d.actorId) q = q.eq("actor_id", d.actorId);
  if (d.companyId) q = q.eq("metadata->>company_id", d.companyId);
  const pattern = ilikePattern(d.search);
  if (pattern) q = q.ilike("action", pattern);
  if (d.category) q = q.ilike("action", `${d.category}.%`);
  const rows = unwrap(await q);
  return rows.map((r) => {
    const meta = (r.metadata ?? {}) as Record<string, unknown>;
    return {
      id: r.id,
      source: "audit" as const,
      occurredAt: r.created_at,
      category: activityCategory(r.action),
      title: r.action,
      severity: "info" as const,
      actorId: r.actor_id,
      companyId: typeof meta.company_id === "string" ? meta.company_id : null,
      correlation: typeof meta.correlation === "string" ? meta.correlation : null,
      targetType: r.target_type,
      targetId: r.target_id,
      metadata: meta as ActivityEvent["metadata"],
    };
  });
}

async function fromSecurity(db: Db, d: Input): Promise<ActivityEvent[]> {
  let q = db
    .from("security_events")
    .select("id, tenant_id, event, actor, severity, payload, correlation, created_at")
    .order("created_at", { ascending: false })
    .limit(PER_SOURCE_CAP);
  if (d.from) q = q.gte("created_at", d.from);
  if (d.to) q = q.lte("created_at", d.to);
  if (d.companyId) q = q.eq("tenant_id", d.companyId);
  if (d.correlation) q = q.eq("correlation", d.correlation);
  if (d.actorId) q = q.eq("actor->>user_id", d.actorId); // actor is jsonb {user_id,...}
  const pattern = ilikePattern(d.search);
  if (pattern) q = q.ilike("event", pattern);
  const rows = unwrap(await q);
  return rows.map((r) => ({
    id: r.id,
    source: "security" as const,
    occurredAt: r.created_at,
    category: activityCategory(r.event),
    title: r.event,
    severity: securitySeverityLabel(r.severity),
    actorId:
      r.actor && typeof r.actor === "object" && "user_id" in r.actor
        ? String((r.actor as { user_id?: unknown }).user_id ?? "") || null
        : null,
    companyId: r.tenant_id,
    correlation: r.correlation,
    targetType: "security_event",
    targetId: r.id,
    metadata: {
      actor: r.actor,
      payload: r.payload,
      severity: r.severity,
    } as ActivityEvent["metadata"],
  }));
}

async function fromErrors(db: Db, d: Input): Promise<ActivityEvent[]> {
  let q = db
    .from("platform_errors")
    .select("id, occurred_at, level, source, message, url, user_id, company_id, context")
    .order("occurred_at", { ascending: false })
    .limit(PER_SOURCE_CAP);
  if (d.from) q = q.gte("occurred_at", d.from);
  if (d.to) q = q.lte("occurred_at", d.to);
  if (d.companyId) q = q.eq("company_id", d.companyId);
  if (d.actorId) q = q.eq("user_id", d.actorId);
  const pattern = ilikePattern(d.search);
  if (pattern) q = q.or(`message.ilike.${pattern},source.ilike.${pattern}`);
  const rows = unwrap(await q);
  return rows.map((r) => ({
    id: r.id,
    source: "errors" as const,
    occurredAt: r.occurred_at,
    category: r.source,
    title: r.message.slice(0, 200),
    severity: errorSeverityLabel(r.level),
    actorId: r.user_id,
    companyId: r.company_id,
    correlation: null,
    targetType: "platform_error",
    targetId: r.id,
    metadata: {
      level: r.level,
      source: r.source,
      url: r.url,
      context: r.context,
    } as ActivityEvent["metadata"],
  }));
}

async function fromSubscriptions(db: Db, d: Input): Promise<ActivityEvent[]> {
  let q = db
    .from("subscription_events")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(PER_SOURCE_CAP);
  if (d.from) q = q.gte("created_at", d.from);
  if (d.to) q = q.lte("created_at", d.to);
  if (d.companyId) q = q.eq("company_id", d.companyId);
  if (d.actorId) q = q.eq("actor_id", d.actorId);
  const rows = unwrap(await q);
  return rows.map((r) => ({
    id: r.id,
    source: "subscription" as const,
    occurredAt: r.created_at,
    category: "subscription",
    title: `subscription.${r.event}`,
    severity: "info" as const,
    actorId: r.actor_id,
    companyId: r.company_id,
    correlation: null,
    targetType: "subscription",
    targetId: r.subscription_id,
    metadata: {
      from_status: r.from_status,
      to_status: r.to_status,
      reason: r.reason,
      ...(r.metadata as Record<string, never>),
    },
  }));
}

async function fromPromotions(db: Db, d: Input): Promise<ActivityEvent[]> {
  let q = db
    .from("platform_promotion_redemptions")
    .select("*, platform_promotions(code)")
    .order("created_at", { ascending: false })
    .limit(PER_SOURCE_CAP);
  if (d.from) q = q.gte("created_at", d.from);
  if (d.to) q = q.lte("created_at", d.to);
  if (d.companyId) q = q.eq("company_id", d.companyId);
  if (d.actorId) q = q.eq("redeemed_by", d.actorId);
  const rows = unwrap(await q);
  return rows.map((r) => {
    const promo = r.platform_promotions as unknown as { code: string } | { code: string }[] | null;
    const code = Array.isArray(promo) ? promo[0]?.code : promo?.code;
    return {
      id: r.id,
      source: "promotion" as const,
      occurredAt: r.created_at,
      category: "promotion",
      title: `promotion.redeemed ${code ?? ""}`.trim(),
      severity: "info" as const,
      actorId: r.redeemed_by,
      companyId: r.company_id,
      correlation: null,
      targetType: "platform_promotion",
      targetId: r.promotion_id,
      metadata: {
        status: r.status,
        discount_cents_applied: r.discount_cents_applied,
        trial_days_applied: r.trial_days_applied,
      },
    };
  });
}

async function fromFinance(db: Db, d: Input): Promise<ActivityEvent[]> {
  let q = db
    .from("platform_financial_ledger")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(PER_SOURCE_CAP);
  if (d.from) q = q.gte("created_at", d.from);
  if (d.to) q = q.lte("created_at", d.to);
  if (d.companyId) q = q.eq("company_id", d.companyId);
  if (d.actorId) q = q.eq("actor_id", d.actorId);
  const rows = unwrap(await q);
  return rows.map((r) => ({
    id: r.id,
    source: "finance" as const,
    occurredAt: r.created_at,
    category: "finance",
    title: `finance.${r.entry_type} ${r.amount_cents} ${r.currency}`,
    severity: r.reconciliation_state === "disputed" ? ("high" as const) : ("info" as const),
    actorId: r.actor_id,
    companyId: r.company_id,
    correlation: r.external_ref,
    targetType: "platform_financial_ledger",
    targetId: r.id,
    metadata: {
      entry_type: r.entry_type,
      amount_cents: r.amount_cents,
      currency: r.currency,
      reconciliation_state: r.reconciliation_state,
    },
  }));
}

async function fromSupport(db: Db, d: Input): Promise<ActivityEvent[]> {
  let q = db
    .from("support_tickets")
    .select(
      "id, user_id, contact_email, subject, category, status, priority, assigned_to, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(PER_SOURCE_CAP);
  if (d.from) q = q.gte("created_at", d.from);
  if (d.to) q = q.lte("created_at", d.to);
  if (d.actorId) q = q.eq("user_id", d.actorId);
  const pattern = ilikePattern(d.search);
  if (pattern) q = q.or(`subject.ilike.${pattern},contact_email.ilike.${pattern}`);
  const rows = unwrap(await q);
  return rows.map((r) => ({
    id: r.id,
    source: "support" as const,
    occurredAt: r.created_at,
    category: `support.${r.category}`,
    title: r.subject,
    severity: r.priority <= 1 ? ("high" as const) : ("info" as const),
    actorId: r.user_id,
    companyId: null,
    correlation: null,
    targetType: "support_ticket",
    targetId: r.id,
    metadata: { status: r.status, priority: r.priority, assigned_to: r.assigned_to },
  }));
}

const LOADERS: Record<ActivitySource, (db: Db, d: Input) => Promise<ActivityEvent[]>> = {
  audit: fromAudit,
  security: fromSecurity,
  errors: fromErrors,
  subscription: fromSubscriptions,
  promotion: fromPromotions,
  finance: fromFinance,
  support: fromSupport,
};

export const searchActivity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => activityInput.parse(d ?? {}))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const db = await adminDb();
    const sources: ActivitySource[] =
      data.source === "all" ? (Object.keys(LOADERS) as ActivitySource[]) : [data.source];
    const sections = await Promise.all(
      sources.map(async (s) => ({
        source: s,
        section: (await measureSection(`${s} events`, () => LOADERS[s](db, data))) as Section<
          ActivityEvent[]
        >,
      })),
    );
    const events = sections.flatMap((s) =>
      s.section.state === "unavailable" ? [] : s.section.data,
    );
    const unavailable = sections
      .filter((s) => s.section.state === "unavailable")
      .map((s) => ({ source: s.source, detail: (s.section as { detail: string }).detail }));
    const merged = mergeActivityEvents(events, data);
    return {
      ...paginatedResult(merged.rows, merged.total, data),
      unavailableSources: unavailable,
      perSourceCap: PER_SOURCE_CAP,
    };
  });
