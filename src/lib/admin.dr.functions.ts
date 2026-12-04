/**
 * Phase 9 design reminder: legacy administrator DR operations are retired.
 * Compatibility exports stay read-only or fail closed; the canonical boundary
 * is governed-dr-health.functions.ts.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import {
  getGovernedDrHealth,
  listGovernedDrDrills,
} from "@/lib/governed-dr-health.functions";
import { retiredDisasterRecoveryOperation } from "@/lib/disaster-recovery-retirement";

export const getDrHealth = getGovernedDrHealth;
export const getDrillResults = listGovernedDrDrills;

/**
 * Last-restore reads were coupled to the old direct table control plane. The
 * canonical health read now includes each tier’s bounded drill-evidence state.
 */
export const getLastRestore = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async () => retiredDisasterRecoveryOperation());
