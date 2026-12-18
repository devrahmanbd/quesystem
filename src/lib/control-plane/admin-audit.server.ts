/**
 * QUE Platform Control Plane — admin audit writer.
 *
 * One fail-closed helper for control-plane mutations, replacing the
 * per-module `audit_log` inserts whose errors were silently ignored
 * (admin.functions.ts before Wave 1). An unauditable privileged write must
 * not report success: if the audit insert fails this throws
 * AdminAuditError and the caller surfaces the failure. Note the honest
 * limit: PostgREST inserts are not in the same transaction as the
 * mutation they record, so a failure here means "mutation applied, audit
 * missing, operator told" — true atomicity needs a SECURITY DEFINER RPC
 * per mutation (proposed in docs/handoffs/control-plane-recon.md) and is
 * the standard for money/role mutations in later waves.
 *
 * audit_log columns: id, actor_id, action, target_type, target_id,
 * metadata (jsonb), created_at. There is no company_id / reason / before /
 * after column — those live inside metadata by convention:
 *   metadata: { company_id?, reason?, before?, after?, ... }
 * Never put secret values in metadata; secret-shaped keys are dropped.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export class AdminAuditError extends Error {
  readonly status = 503;
  constructor(
    message: string,
    readonly detail: { actorId: string; action: string; targetType: string },
  ) {
    super(message);
    this.name = "AdminAuditError";
  }
}

/** Dotted lowercase action names, e.g. "tenant.suspend", "plan.update". */
const ACTION_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const SECRET_KEY_PATTERN = /secret|password|token|credential|api[_-]?key/i;

export function isValidAdminAuditAction(action: string): boolean {
  return ACTION_PATTERN.test(action);
}

/** Drop secret-shaped top-level keys; values are never inspected/logged. */
export function redactAdminAuditMetadata(
  metadata: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata ?? {})) {
    if (!SECRET_KEY_PATTERN.test(key)) out[key] = value;
  }
  return out;
}

/** targetId must be a uuid or null — audit_log.target_id is a uuid
 * column; non-uuid identifiers (setting keys, provider names, gateway
 * model ids) belong in metadata. */
export interface AdminAuditEntry {
  actorId: string;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata?: Record<string, unknown> | null;
}

type AuditInsertClient = Pick<SupabaseClient<Database>, "from">;

export async function recordAdminAudit(
  supabase: AuditInsertClient,
  entry: AdminAuditEntry,
): Promise<void> {
  if (!isValidAdminAuditAction(entry.action)) {
    throw new AdminAuditError(`Invalid admin audit action: ${entry.action}`, {
      actorId: entry.actorId,
      action: entry.action,
      targetType: entry.targetType,
    });
  }
  const { error } = await supabase.from("audit_log").insert({
    actor_id: entry.actorId,
    action: entry.action,
    target_type: entry.targetType,
    target_id: entry.targetId,
    metadata: redactAdminAuditMetadata(entry.metadata) as never,
  });
  if (error) {
    console.error("admin audit insert failed — failing closed", {
      actorId: entry.actorId,
      action: entry.action,
      targetType: entry.targetType,
      error: error.message,
    });
    throw new AdminAuditError(
      "This action could not be recorded for audit. Verify the result before retrying.",
      { actorId: entry.actorId, action: entry.action, targetType: entry.targetType },
    );
  }
}
