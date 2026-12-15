/**
 * Quiet Momentum dashboard reminder: Recovery is a governed operational queue,
 * not an automation console. This reader keeps customer-adjacent task content
 * behind the same owner-only server authority as booking operations.
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import {
  FOLLOWUP_TASK_KINDS,
  type FollowUpTaskKind,
  type FollowUpTaskStatus,
} from "@/lib/followup-tasks";
import { resolveBookingOperationsCompanyId } from "@/lib/booking-operations.functions";
import { checkWorkspaceBucket } from "@/lib/workspace-buckets.server";
import { resilientWorkspaceCall, WorkspaceError } from "@/lib/workspace-error.server";

export const RECOVERY_QUEUE_ENDPOINT = "getRecoveryQueue";
export const RECOVERY_QUEUE_LIMIT = 50;
const ACTIVE_RECOVERY_STATUSES: readonly FollowUpTaskStatus[] = ["open", "in_progress"];

export type RecoveryTaskStatus = (typeof ACTIVE_RECOVERY_STATUSES)[number];

export interface RecoveryQueueTask {
  id: string;
  kind: FollowUpTaskKind;
  title: string;
  description: string | null;
  priority: 0 | 1 | 2 | 3;
  status: RecoveryTaskStatus;
  dueAt: string | null;
  createdAt: string;
}

export interface RecoveryQueueSnapshot {
  tasks: RecoveryQueueTask[];
  openCount: number;
  urgentCount: number;
  overdueCount: number;
  fetchedAt: string;
}

function isFollowUpTaskKind(value: unknown): value is FollowUpTaskKind {
  return typeof value === "string" && FOLLOWUP_TASK_KINDS.includes(value as FollowUpTaskKind);
}

function isRecoveryTaskStatus(value: unknown): value is RecoveryTaskStatus {
  return (
    typeof value === "string" && ACTIVE_RECOVERY_STATUSES.includes(value as RecoveryTaskStatus)
  );
}

function isPriority(value: unknown): value is 0 | 1 | 2 | 3 {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 3;
}

/**
 * Owner-authorized recovery worklist reader. Mutations live in
 * recovery-actions.functions.ts behind protected, audited RPCs
 * (20261215160000); this reader itself stays side-effect free. Rescheduling,
 * delivery dispatch, voice calling, and replay remain unavailable. Direct
 * route navigation cannot bypass this function.
 */
export const getRecoveryQueue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }): Promise<RecoveryQueueSnapshot> => {
    const request = getRequest();
    const rate = await checkWorkspaceBucket(request, "workspace.recovery", context.userId);
    if (!rate.ok && rate.reason === "rate_limited") {
      throw new WorkspaceError({
        klass: "quota",
        endpoint: RECOVERY_QUEUE_ENDPOINT,
        retryable: true,
        message: "The recovery queue is limited. Please wait a moment.",
      });
    }

    const supabase = context.supabase;
    const companyId = await resolveBookingOperationsCompanyId(supabase, context.userId);
    if (!companyId) {
      throw new WorkspaceError({
        klass: "permission",
        endpoint: RECOVERY_QUEUE_ENDPOINT,
        retryable: false,
        message: "Recovery queue access is not available for this role.",
        internal: { httpStatus: 403 },
      });
    }

    const rows = await resilientWorkspaceCall(
      RECOVERY_QUEUE_ENDPOINT,
      async () => {
        const { data, error } = await supabase
          .from("followup_tasks")
          .select("id, kind, title, description, priority, status, due_at, created_at")
          .eq("company_id", companyId)
          .in("status", ACTIVE_RECOVERY_STATUSES)
          .order("priority", { ascending: true })
          .order("due_at", { ascending: true, nullsFirst: false })
          .limit(RECOVERY_QUEUE_LIMIT);
        if (error) throw error;
        return Array.isArray(data) ? data : [];
      },
      { maxAttempts: 2, deadlineMs: 5_000 },
    );

    const now = Date.now();
    const tasks: RecoveryQueueTask[] = [];
    for (const row of rows as Array<Record<string, unknown>>) {
      if (
        typeof row.id !== "string" ||
        !isFollowUpTaskKind(row.kind) ||
        typeof row.title !== "string" ||
        !isPriority(row.priority) ||
        !isRecoveryTaskStatus(row.status) ||
        typeof row.created_at !== "string"
      ) {
        continue;
      }
      tasks.push({
        id: row.id,
        kind: row.kind,
        title: row.title,
        description: typeof row.description === "string" ? row.description : null,
        priority: row.priority,
        status: row.status,
        dueAt: typeof row.due_at === "string" ? row.due_at : null,
        createdAt: row.created_at,
      });
    }

    return {
      tasks,
      openCount: tasks.length,
      urgentCount: tasks.filter((task) => task.priority <= 1).length,
      overdueCount: tasks.filter(
        (task) => task.dueAt !== null && new Date(task.dueAt).getTime() < now,
      ).length,
      fetchedAt: new Date().toISOString(),
    };
  });
