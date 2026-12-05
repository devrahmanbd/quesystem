import {
  createPublicClient,
  type SupabaseDatabaseClient,
} from "@/integrations/supabase/shared-client";

export type HealthDbState = "ok" | "fail";
export type HealthStatus = "ok" | "degraded";

export interface HealthCheckResult {
  status: HealthStatus;
  db: HealthDbState;
  db_ms: number;
  uptime_ms: number;
  ts: string;
}

export interface HealthCheckDeps {
  createClient?: () => SupabaseDatabaseClient;
  now?: () => number;
  timestamp?: () => string;
}

/**
 * The one database check behind both /api/public/healthz and the /status
 * page: a single read from the plans table through the publishable-key
 * client. Never throws — every failure path reports degraded, so callers
 * always render an honest state instead of crashing.
 */
export async function runHealthCheck(deps: HealthCheckDeps = {}): Promise<HealthCheckResult> {
  const createClient = deps.createClient ?? createPublicClient;
  const now = deps.now ?? Date.now;
  const timestamp = deps.timestamp ?? (() => new Date().toISOString());
  const started = now();
  let db: HealthDbState = "ok";
  let dbMs = 0;
  try {
    const sb = createClient();
    const t = now();
    const { error } = await sb.from("plans").select("id").limit(1);
    dbMs = now() - t;
    if (error) db = "fail";
  } catch {
    db = "fail";
  }
  return {
    status: db === "ok" ? "ok" : "degraded",
    db,
    db_ms: dbMs,
    uptime_ms: now() - started,
    ts: timestamp(),
  };
}
