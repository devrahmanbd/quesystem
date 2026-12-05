/**
 * QUE App Directory — Internal Surface
 *
 * Lists all active partner apps with their metadata, scopes, and health status.
 * Used by admins and internal teams to discover and review integrations.
 */

import type { PartnerAppRow, PartnerRow } from "./partners.server";

// ── Types ──────────────────────────────────────────────────────────────────

export interface AppDirectoryEntry {
  appId: string;
  partnerName: string;
  partnerSlug: string;
  partnerTier: string;
  partnerStatus: string;
  appName: string;
  clientId: string;
  scopes: string[];
  status: string;
  dailyQuota: number;
  dailyUsed: number;
  quotaPercentUsed: number;
  webhookUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppDirectorySummary {
  totalApps: number;
  activeApps: number;
  suspendedApps: number;
  totalPartners: number;
  activePartners: number;
  averageQuotaUtilization: number;
}

// ── Functions ──────────────────────────────────────────────────────────────

/**
 * List all apps for the internal app directory.
 */
export async function listAppDirectoryEntries(supabase: unknown): Promise<AppDirectoryEntry[]> {
  // Single join query — avoids N+1 by fetching partner info in one request
  const { data: rows, error } = await (supabase as any)
    .from("partner_apps" as never)
    .select("*, partners(name, slug, tier, status)")
    .order("created_at", { ascending: false });

  if (error || !rows) return [];

  return (rows as any[]).map((row) => {
    const partner = row.partners as {
      name?: string;
      slug?: string;
      tier?: string;
      status?: string;
    } | null;
    const quotaPercentUsed =
      row.daily_quota > 0 ? Math.round((row.daily_requests_used / row.daily_quota) * 100) : 0;

    return {
      appId: row.id,
      partnerName: partner?.name ?? "Unknown",
      partnerSlug: partner?.slug ?? "",
      partnerTier: partner?.tier ?? "standard",
      partnerStatus: partner?.status ?? "unknown",
      appName: row.name,
      clientId: row.client_id,
      scopes: row.scopes,
      status: row.status,
      dailyQuota: row.daily_quota,
      dailyUsed: row.daily_requests_used,
      quotaPercentUsed,
      webhookUrl: row.webhook_url,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
}

/**
 * Get a summary of the app directory.
 */
export async function getAppDirectorySummary(supabase: unknown): Promise<AppDirectorySummary> {
  const { count: totalApps } = await (supabase as any)
    .from("partner_apps" as never)
    .select("id", { count: "exact", head: true });

  const { count: activeApps } = await (supabase as any)
    .from("partner_apps" as never)
    .select("id", { count: "exact", head: true })
    .eq("status", "active");

  const { count: suspendedApps } = await (supabase as any)
    .from("partner_apps" as never)
    .select("id", { count: "exact", head: true })
    .eq("status", "suspended");

  const { count: totalPartners } = await (supabase as any)
    .from("partners" as never)
    .select("id", { count: "exact", head: true });

  const { count: activePartners } = await (supabase as any)
    .from("partners" as never)
    .select("id", { count: "exact", head: true })
    .eq("status", "active");

  // Calculate average quota utilization
  const { data: apps } = await (supabase as any)
    .from("partner_apps" as never)
    .select("daily_quota, daily_requests_used")
    .eq("status", "active");

  let averageQuotaUtilization = 0;
  if (apps && apps.length > 0) {
    const totalUtilization = (apps as PartnerAppRow[]).reduce((sum, app) => {
      if (app.daily_quota <= 0) return sum;
      return sum + (app.daily_requests_used / app.daily_quota) * 100;
    }, 0);
    averageQuotaUtilization = Math.round(totalUtilization / apps.length);
  }

  return {
    totalApps: totalApps ?? 0,
    activeApps: activeApps ?? 0,
    suspendedApps: suspendedApps ?? 0,
    totalPartners: totalPartners ?? 0,
    activePartners: activePartners ?? 0,
    averageQuotaUtilization,
  };
}
