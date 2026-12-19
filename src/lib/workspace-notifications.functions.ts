/**
 * Workspace notifications feed — the Owner bell backend.
 * Reads/mark-reads run on the user-bound client; RLS restricts rows to
 * recipient_user_id = auth.uid(), and the company filter is applied
 * server-side from the resolved owner company. Rows are produced only by
 * database triggers from real events (migration
 * 20261219090000_workspace_notifications_feed.sql); nothing here invents
 * notifications or counts.
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { resolveBookingOperationsCompanyId } from "@/lib/booking-operations.functions";
import { checkWorkspaceBucket } from "@/lib/workspace-buckets.server";
import { WorkspaceError } from "@/lib/workspace-error.server";

export const WORKSPACE_NOTIFICATIONS_ENDPOINT = "getWorkspaceNotifications";
export const WORKSPACE_NOTIFICATIONS_LIMIT = 30;

export interface WorkspaceNotification {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string;
  readAt: string | null;
  createdAt: string;
}

export interface WorkspaceNotificationsSnapshot {
  notifications: WorkspaceNotification[];
  unreadCount: number;
  fetchedAt: string;
}

async function assertBudget(userId: string): Promise<void> {
  const rate = await checkWorkspaceBucket(getRequest(), "workspace.notifications", userId);
  if (!rate.ok && rate.reason === "rate_limited") {
    throw new WorkspaceError({
      klass: "quota",
      endpoint: WORKSPACE_NOTIFICATIONS_ENDPOINT,
      retryable: true,
      message: "Notifications are limited. Please wait a moment.",
    });
  }
}

export const getWorkspaceNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }): Promise<WorkspaceNotificationsSnapshot> => {
    await assertBudget(context.userId);
    const supabase = context.supabase;
    const companyId = await resolveBookingOperationsCompanyId(supabase, context.userId);
    if (!companyId) {
      throw new WorkspaceError({
        klass: "permission",
        endpoint: WORKSPACE_NOTIFICATIONS_ENDPOINT,
        retryable: false,
        message: "Notifications are not available for this role.",
        internal: { httpStatus: 403 },
      });
    }
    const { data, error } = await supabase
      .from("workspace_notifications" as never)
      .select("id, kind, title, body, href, read_at, created_at")
      .eq("company_id", companyId)
      .eq("recipient_user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(WORKSPACE_NOTIFICATIONS_LIMIT);
    if (error) throw error;
    const { count, error: countError } = await supabase
      .from("workspace_notifications" as never)
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .eq("recipient_user_id", context.userId)
      .is("read_at", null);
    if (countError) throw countError;
    const notifications: WorkspaceNotification[] = (
      (Array.isArray(data) ? data : []) as Array<Record<string, unknown>>
    ).flatMap((row) =>
      typeof row.id === "string" && typeof row.title === "string" && typeof row.href === "string"
        ? [
            {
              id: row.id,
              kind: typeof row.kind === "string" ? row.kind : "general",
              title: row.title,
              body: typeof row.body === "string" ? row.body : null,
              href: row.href,
              readAt: typeof row.read_at === "string" ? row.read_at : null,
              createdAt: typeof row.created_at === "string" ? row.created_at : "",
            },
          ]
        : [],
    );
    return {
      notifications,
      unreadCount: count ?? notifications.filter((n) => !n.readAt).length,
      fetchedAt: new Date().toISOString(),
    };
  });

export const markWorkspaceNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => {
    if (input === undefined || input === null) return { ids: undefined as string[] | undefined };
    const raw = input as { ids?: unknown };
    if (raw.ids === undefined) return { ids: undefined };
    if (!Array.isArray(raw.ids) || raw.ids.some((id) => typeof id !== "string")) {
      throw new Error("Invalid notification ids.");
    }
    return { ids: raw.ids.slice(0, 100) as string[] };
  })
  .handler(async ({ data, context }): Promise<{ updated: number }> => {
    await assertBudget(context.userId);
    const supabase = context.supabase;
    const companyId = await resolveBookingOperationsCompanyId(supabase, context.userId);
    if (!companyId) {
      throw new WorkspaceError({
        klass: "permission",
        endpoint: WORKSPACE_NOTIFICATIONS_ENDPOINT,
        retryable: false,
        message: "Notifications are not available for this role.",
        internal: { httpStatus: 403 },
      });
    }
    let query = supabase
      .from("workspace_notifications" as never)
      .update({ read_at: new Date().toISOString() } as never)
      .eq("company_id", companyId)
      .eq("recipient_user_id", context.userId)
      .is("read_at", null);
    if (data.ids?.length) query = query.in("id", data.ids);
    const { data: updated, error } = await query.select("id");
    if (error) throw error;
    return { updated: Array.isArray(updated) ? updated.length : 0 };
  });
