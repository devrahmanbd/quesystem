/**
 * QUE Partner Abuse Controls
 *
 * Monitors partner app behavior for anomalies, enforces per-partner quotas,
 * and maintains an abuse review queue for admin action.
 *
 * Anomaly detection strategies:
 * 1. Rate anomaly — RPM exceeds threshold
 * 2. Error anomaly — Consecutive 4xx/5xx rate exceeds threshold
 * 3. Spike anomaly — Sudden quota consumption within 1 hour
 * 4. Geo diversity anomaly — Unusually high IP diversity ratio
 */

import crypto from "crypto";
import { PARTNER_ANOMALY_THRESHOLDS } from "./partners.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

// ── Types ──────────────────────────────────────────────────────────────────

export interface AnomalyTrigger {
  type: "rate" | "error" | "spike" | "geo";
  severity: "low" | "medium" | "high" | "critical";
  details: Record<string, string>;
}

export interface AbuseReviewItem {
  id: string;
  partnerAppId: string;
  trigger: string;
  severity: string;
  details: Record<string, string>;
  status: string;
  createdAt: string;
}

// ── Anomaly Detection ──────────────────────────────────────────────────────

/**
 * Detect rate anomaly — requests per minute exceeds threshold.
 */
export function detectRateAnomaly(requestsPerMinute: number): AnomalyTrigger | null {
  if (requestsPerMinute >= PARTNER_ANOMALY_THRESHOLDS.rpmAnomaly) {
    return {
      type: "rate",
      severity:
        requestsPerMinute >= PARTNER_ANOMALY_THRESHOLDS.rpmAnomaly * 2 ? "critical" : "high",
      details: {
        requests_per_minute: String(requestsPerMinute),
        threshold: String(PARTNER_ANOMALY_THRESHOLDS.rpmAnomaly),
      },
    };
  }
  return null;
}

/**
 * Detect error anomaly — consecutive error rate exceeds threshold.
 */
export function detectErrorAnomaly(
  errorRate: number,
  consecutiveErrors: number,
): AnomalyTrigger | null {
  if (errorRate >= PARTNER_ANOMALY_THRESHOLDS.errorRateAnomaly && consecutiveErrors >= 10) {
    return {
      type: "error",
      severity: errorRate >= 90 ? "critical" : "high",
      details: {
        error_rate_percent: String(errorRate),
        consecutive_errors: String(consecutiveErrors),
        threshold: String(PARTNER_ANOMALY_THRESHOLDS.errorRateAnomaly),
      },
    };
  }
  return null;
}

/**
 * Detect spike anomaly — sudden quota consumption within 1 hour.
 */
export function detectSpikeAnomaly(
  quotaUsedInHour: number,
  totalDailyQuota: number,
): AnomalyTrigger | null {
  if (totalDailyQuota <= 0) return null;
  const consumptionPercent = (quotaUsedInHour / totalDailyQuota) * 100;
  if (consumptionPercent >= PARTNER_ANOMALY_THRESHOLDS.spikeAnomaly) {
    return {
      type: "spike",
      severity: consumptionPercent >= 95 ? "critical" : "medium",
      details: {
        quota_used_in_hour: String(quotaUsedInHour),
        total_daily_quota: String(totalDailyQuota),
        consumption_percent: String(Math.round(consumptionPercent)),
        threshold: String(PARTNER_ANOMALY_THRESHOLDS.spikeAnomaly),
      },
    };
  }
  return null;
}

/**
 * Detect geo diversity anomaly — unusually high IP diversity.
 */
export function detectGeoDiversityAnomaly(
  uniqueIps: number,
  totalRequests: number,
): AnomalyTrigger | null {
  if (totalRequests < 100) return null; // need minimum sample
  const diversityRatio = uniqueIps / totalRequests;
  if (diversityRatio >= PARTNER_ANOMALY_THRESHOLDS.geoDiversityAnomaly) {
    return {
      type: "geo",
      severity: "medium",
      details: {
        unique_ips: String(uniqueIps),
        total_requests: String(totalRequests),
        diversity_ratio: diversityRatio.toFixed(4),
        threshold: String(PARTNER_ANOMALY_THRESHOLDS.geoDiversityAnomaly),
      },
    };
  }
  return null;
}

/**
 * Run all anomaly checks and return any triggered anomalies.
 */
export function runAnomalyDetection(input: {
  requestsPerMinute: number;
  errorRate: number;
  consecutiveErrors: number;
  quotaUsedInHour: number;
  totalDailyQuota: number;
  uniqueIps: number;
  totalRequests: number;
}): AnomalyTrigger[] {
  const anomalies: AnomalyTrigger[] = [];

  const rateAnomaly = detectRateAnomaly(input.requestsPerMinute);
  if (rateAnomaly) anomalies.push(rateAnomaly);

  const errorAnomaly = detectErrorAnomaly(input.errorRate, input.consecutiveErrors);
  if (errorAnomaly) anomalies.push(errorAnomaly);

  const spikeAnomaly = detectSpikeAnomaly(input.quotaUsedInHour, input.totalDailyQuota);
  if (spikeAnomaly) anomalies.push(spikeAnomaly);

  const geoAnomaly = detectGeoDiversityAnomaly(input.uniqueIps, input.totalRequests);
  if (geoAnomaly) anomalies.push(geoAnomaly);

  return anomalies;
}

// ── Abuse Queue Management ─────────────────────────────────────────────────

/**
 * Create an abuse review entry for a detected anomaly.
 */
export async function createAbuseReviewEntry(
  supabase: SupabaseClient<Database>,
  partnerAppId: string,
  trigger: AnomalyTrigger,
): Promise<string> {
  const id = crypto.randomUUID();
  const payload = {
    id,
    partner_app_id: partnerAppId,
    trigger: `${trigger.type}_anomaly`,
    severity: trigger.severity,
    details: trigger.details,
    status: "open" as const,
    resolution_note: null,
    reviewed_by: null,
    created_at: new Date().toISOString(),
    resolved_at: null,
  };

  const { error } = await supabase.from("partner_abuse_queue").insert(payload);
  if (error) {
    throw new Error(`Failed to create abuse review entry: ${error.message}`);
  }

  return id;
}

/**
 * List open abuse review entries for admin review.
 */
export async function listOpenAbuseReviews(
  supabase: SupabaseClient<Database>,
  options?: { limit?: number },
): Promise<AbuseReviewItem[]> {
  let query = supabase
    .from("partner_abuse_queue")
    .select("*")
    .eq("status", "open")
    .order("created_at", { ascending: false });

  if (options?.limit) query = query.limit(options.limit);

  const { data, error } = await query;
  if (error) return [];

  return (data ?? []).map((row) => ({
    id: row.id,
    partnerAppId: row.partner_app_id,
    trigger: row.trigger,
    severity: row.severity,
    details: row.details as Record<string, string>,
    status: row.status,
    createdAt: row.created_at,
  }));
}

/**
 * Resolve an abuse review entry (suspend partner app if critical).
 */
export async function resolveAbuseReview(
  supabase: SupabaseClient<Database>,
  reviewId: string,
  action: "suspend" | "dismiss" | "escalate",
  reviewedBy: string,
  note: string,
): Promise<{ success: boolean; partnerSuspended: boolean }> {
  // Update the review entry
  const { error } = await supabase
    .from("partner_abuse_queue")
    .update({
      status: action === "dismiss" ? "dismissed" : "resolved",
      resolution_note: note,
      reviewed_by: reviewedBy,
      resolved_at: new Date().toISOString(),
    })
    .eq("id", reviewId);

  if (error) {
    return { success: false, partnerSuspended: false };
  }

  // If action is "suspend", also suspend the partner app
  if (action === "suspend") {
    const { data: review } = await supabase
      .from("partner_abuse_queue")
      .select("partner_app_id")
      .eq("id", reviewId)
      .limit(1)
      .maybeSingle();

    if (review) {
      await supabase
        .from("partner_apps")
        .update({ status: "suspended", updated_at: new Date().toISOString() })
        .eq("id", review.partner_app_id);
    }

    return { success: true, partnerSuspended: true };
  }

  return { success: true, partnerSuspended: false };
}

/**
 * Get abuse stats for the admin dashboard.
 */
export async function getAbuseStats(supabase: SupabaseClient<Database>): Promise<{
  openCount: number;
  criticalCount: number;
  resolvedToday: number;
  totalReviews: number;
}> {
  const { count: openCount } = await supabase
    .from("partner_abuse_queue")
    .select("id", { count: "exact", head: true })
    .eq("status", "open");

  const { count: criticalCount } = await supabase
    .from("partner_abuse_queue")
    .select("id", { count: "exact", head: true })
    .eq("severity", "critical")
    .eq("status", "open");

  const { count: resolvedToday } = await supabase
    .from("partner_abuse_queue")
    .select("id", { count: "exact", head: true })
    .eq("status", "resolved")
    .gte("resolved_at", new Date(Date.now() - 86400000).toISOString());

  const { count: totalReviews } = await supabase
    .from("partner_abuse_queue")
    .select("id", { count: "exact", head: true });

  return {
    openCount: openCount ?? 0,
    criticalCount: criticalCount ?? 0,
    resolvedToday: resolvedToday ?? 0,
    totalReviews: totalReviews ?? 0,
  };
}
