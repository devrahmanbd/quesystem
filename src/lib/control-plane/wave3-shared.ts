/**
 * QUE Platform Control Plane — Wave 3 shared contracts (pure, testable).
 *
 * Overview / Tenants / Users server functions and panels share these
 * shapes so unavailable data is a first-class, explicit state — never a
 * fabricated zero. Wave 2/3 migrations are authored but NOT applied to
 * production, so every read against a new table/RPC must degrade to
 * `unavailable` with a reason instead of throwing or inventing data.
 */
import { z } from "zod";

/** One measured section of a control-plane screen. */
export type SectionState = "healthy" | "degraded" | "stale" | "unavailable";
export type Section<T> =
  | { state: "healthy" | "degraded" | "stale"; data: T; detail?: string }
  | { state: "unavailable"; data: null; detail: string };

export function sectionOk<T>(
  data: T,
  state: "healthy" | "degraded" | "stale" = "healthy",
  detail?: string,
): Section<T> {
  return detail ? { state, data, detail } : { state, data };
}
export function sectionUnavailable<T>(detail: string): Section<T> {
  return { state: "unavailable", data: null, detail };
}

interface PgErrorLike {
  code?: string;
  message?: string;
}

/** Table/RPC not present yet (migration authored, not applied). */
export function isMissingSchemaError(error: PgErrorLike | null | undefined): boolean {
  if (!error) return false;
  if (["42P01", "42883", "PGRST202", "PGRST205"].includes(error.code ?? "")) return true;
  const m = (error.message ?? "").toLowerCase();
  return (
    m.includes("does not exist") ||
    m.includes("could not find the table") ||
    m.includes("could not find the function") ||
    m.includes("schema cache")
  );
}

export function unavailableReason(error: PgErrorLike | null | undefined, what: string): string {
  if (isMissingSchemaError(error)) {
    return `${what} unavailable: control-plane migration not applied to this database yet.`;
  }
  return `${what} unavailable: ${error?.message ?? "query failed"}`;
}

/** Run one section query; any failure becomes an explicit unavailable. */
export async function measureSection<T>(what: string, run: () => Promise<T>): Promise<Section<T>> {
  try {
    return sectionOk(await run());
  } catch (e) {
    const err = e as PgErrorLike;
    return sectionUnavailable(unavailableReason(err, what));
  }
}

/** Throw a PostgREST error as-is so measureSection can classify it. */
export function unwrap<T>(result: { data: T; error: PgErrorLike | null }): NonNullable<T> {
  if (result.error) throw result.error;
  return result.data as NonNullable<T>;
}
export function unwrapCount(result: { count: number | null; error: PgErrorLike | null }): number {
  if (result.error) throw result.error;
  if (result.count === null) throw new Error("count query returned no count");
  return result.count;
}

/**
 * The tenant plan-cell bug: PostgREST returns the one-to-one
 * subscriptions embed as a single object, not an array. Accept both.
 */
export function normalizeSubscription<S>(sub: S | S[] | null | undefined): S | null {
  if (Array.isArray(sub)) return sub[0] ?? null;
  return sub ?? null;
}

export const tenantDirectoryInput = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(120).optional(),
  status: z.enum(["all", "active", "suspended", "published", "unpublished"]).default("all"),
  planId: z.string().uuid().optional(),
});
export type TenantDirectoryInput = z.infer<typeof tenantDirectoryInput>;

export const userDirectoryInput = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(120).optional(),
  role: z
    .enum(["all", "super_admin", "owner", "manager", "staff", "customer", "none"])
    .default("all"),
  status: z.enum(["all", "active", "suspended", "unverified"]).default("all"),
  companyId: z.string().uuid().optional(),
});
export type UserDirectoryInput = z.infer<typeof userDirectoryInput>;

/** Membership roles assignable from the control plane. Never super_admin. */
export const MEMBERSHIP_ROLES = ["owner", "manager", "staff"] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];

/**
 * Super-admin protection: this surface never grants/revokes the global
 * super_admin role, and never suspends the acting admin or an
 * allowlisted super admin. Role assignment stays a reviewed code/DB
 * operation (guard_super_admin triggers enforce it at the DB layer too).
 */
export function assertNotProtectedTarget(input: {
  actorId: string;
  targetId: string;
  targetIsAllowlistedSuperAdmin: boolean;
  action: string;
}): void {
  if (input.targetId === input.actorId) {
    throw new Response(`Cannot ${input.action} your own account from this surface.`, {
      status: 400,
    });
  }
  if (input.targetIsAllowlistedSuperAdmin) {
    throw new Response(
      `Cannot ${input.action} an allowlisted super-admin account from this surface.`,
      { status: 403 },
    );
  }
}

export interface OverviewAlert {
  severity: "critical" | "warning" | "info";
  title: string;
  detail: string;
  tab: string;
}

/** Actionable alerts derived only from measured values. */
export function deriveOverviewAlerts(m: {
  errors24h: number | null;
  securityCritical7d: number | null;
  suspendedTenants: number | null;
  pastDueSubscriptions: number | null;
  supportOpen: number | null;
  emailFailures24h: number | null;
  latestBackupAgeHours: number | null;
  backupState: SectionState;
  pendingInvitations: number | null;
}): OverviewAlert[] {
  const alerts: OverviewAlert[] = [];
  if ((m.securityCritical7d ?? 0) > 0)
    alerts.push({
      severity: "critical",
      title: "Critical security events",
      detail: `${m.securityCritical7d} critical security event(s) in the last 7 days.`,
      tab: "observability",
    });
  if ((m.errors24h ?? 0) > 0)
    alerts.push({
      severity: "warning",
      title: "Platform errors",
      detail: `${m.errors24h} platform error(s) in the last 24h.`,
      tab: "observability",
    });
  if ((m.pastDueSubscriptions ?? 0) > 0)
    alerts.push({
      severity: "warning",
      title: "Past-due subscriptions",
      detail: `${m.pastDueSubscriptions} subscription(s) past due.`,
      tab: "tenants",
    });
  if ((m.emailFailures24h ?? 0) > 0)
    alerts.push({
      severity: "warning",
      title: "Email failures",
      detail: `${m.emailFailures24h} failed email/notification send(s) in the last 24h.`,
      tab: "observability",
    });
  if (m.backupState === "unavailable")
    alerts.push({
      severity: "warning",
      title: "Backup evidence unavailable",
      detail: "No backup evidence could be read; freshness is unknown, not assumed.",
      tab: "backups",
    });
  else if (m.latestBackupAgeHours !== null && m.latestBackupAgeHours > 48)
    alerts.push({
      severity: "warning",
      title: "Backup evidence stale",
      detail: `Latest recorded backup is ${Math.floor(m.latestBackupAgeHours)}h old.`,
      tab: "backups",
    });
  if ((m.supportOpen ?? 0) > 0)
    alerts.push({
      severity: "info",
      title: "Open support",
      detail: `${m.supportOpen} open support item(s).`,
      tab: "support",
    });
  if ((m.suspendedTenants ?? 0) > 0)
    alerts.push({
      severity: "info",
      title: "Suspended tenants",
      detail: `${m.suspendedTenants} tenant(s) currently suspended.`,
      tab: "tenants",
    });
  if ((m.pendingInvitations ?? 0) > 0)
    alerts.push({
      severity: "info",
      title: "Pending invitations",
      detail: `${m.pendingInvitations} team invitation(s) awaiting acceptance.`,
      tab: "users",
    });
  return alerts;
}

/** Quota consumption: tenants at/over a plan cap, from measured counts. */
export function quotaPressure(rows: { used: number; cap: number | null }[]): {
  measured: number;
  atOrOverCap: number;
  nearCap: number;
} {
  let measured = 0,
    atOrOverCap = 0,
    nearCap = 0;
  for (const r of rows) {
    if (r.cap === null || r.cap <= 0) continue;
    measured += 1;
    if (r.used >= r.cap) atOrOverCap += 1;
    else if (r.used >= r.cap * 0.8) nearCap += 1;
  }
  return { measured, atOrOverCap, nearCap };
}

/** Strict projection of a GoTrue user — no credential material, ever. */
export interface DirectoryUser {
  id: string;
  email: string | null;
  displayName: string | null;
  createdAt: string | null;
  emailConfirmedAt: string | null;
  lastSignInAt: string | null;
  bannedUntil: string | null;
  suspended: boolean;
  /** Verified MFA factor count where GoTrue exposes it; null = unknown. */
  mfaFactorCount: number | null;
}
export function projectAuthUser(u: {
  id: string;
  email?: string | null;
  created_at?: string;
  email_confirmed_at?: string | null;
  last_sign_in_at?: string | null;
  banned_until?: string | null;
  user_metadata?: Record<string, unknown> | null;
  factors?: { status?: string }[] | null;
}): DirectoryUser {
  const meta = u.user_metadata ?? {};
  const name =
    (typeof meta.display_name === "string" && meta.display_name) ||
    (typeof meta.full_name === "string" && meta.full_name) ||
    (typeof meta.name === "string" && meta.name) ||
    null;
  const bannedUntil = u.banned_until ?? null;
  return {
    id: u.id,
    email: u.email ?? null,
    displayName: name,
    createdAt: u.created_at ?? null,
    emailConfirmedAt: u.email_confirmed_at ?? null,
    lastSignInAt: u.last_sign_in_at ?? null,
    bannedUntil,
    suspended: !!bannedUntil && new Date(bannedUntil).getTime() > Date.now(),
    mfaFactorCount: Array.isArray(u.factors)
      ? u.factors.filter((f) => f.status === "verified").length
      : null,
  };
}
