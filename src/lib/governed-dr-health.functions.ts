import { createServerFn } from "@tanstack/react-start";
import { z as Zod } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import {
  GovernedDrDrillSchema,
  GovernedDrHealthRowSchema,
  classifyGovernedDrHealthError,
  getGovernedDrOverallState,
} from "@/lib/governed-dr-health";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Phase 9 design reminder: this boundary reads compact recovery evidence only.
 * It cannot create a backup, restore data, mutate WAL/drill state, or send alerts.
 */

function operationError(error: unknown): never {
  const code = classifyGovernedDrHealthError(error);
  const message: Record<typeof code, string> = {
    unauthenticated: "Your session has ended. Sign in again and retry.",
    forbidden: "Recovery-health evidence is available to platform administrators only.",
    invalid: "This recovery-health request is not valid.",
    unavailable: "Recovery-health evidence is unavailable. No healthy state was assumed.",
  };
  throw new Error(message[code]);
}

async function assertGovernedDrReader(context: {
  supabase: SupabaseClient<Database>;
  userId: string;
}) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "super_admin",
  });
  if (error) operationError(error);
  if (!data) operationError({ code: "42501" });
}

export const getGovernedDrHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    await assertGovernedDrReader(context);
    const { data, error } = await context.supabase.rpc("get_governed_dr_health");
    if (error) operationError(error);
    const tiers = (data ?? []).map((row: unknown) => GovernedDrHealthRowSchema.parse(row));
    return { tiers, overallState: getGovernedDrOverallState(tiers) };
  });

export const listGovernedDrDrills = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    Zod.object({ limit: Zod.number().int().min(1).max(50).default(12) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertGovernedDrReader(context);
    const { data: drills, error } = await context.supabase.rpc("list_governed_dr_drills", {
      _limit: data.limit,
    });
    if (error) operationError(error);
    return (drills ?? []).map((row: unknown) => GovernedDrDrillSchema.parse(row));
  });
