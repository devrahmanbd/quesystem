import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";

const TagSchema = z.object({
  tag: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9._\-+/]+$/, "invalid tag"),
});

type AuthedContext = {
  supabase: SupabaseClient<Database>;
  userId: string;
};

export type SystemUpdateRow = Database["public"]["Tables"]["system_updates"]["Row"];
export type BackupRunRow = Pick<
  Database["public"]["Tables"]["backup_runs"]["Row"],
  | "id"
  | "stamp"
  | "status"
  | "bytes"
  | "sha256"
  | "object_key"
  | "destinations"
  | "created_at"
  | "error_message"
>;
export type AuditLogRow = Pick<
  Database["public"]["Tables"]["audit_log"]["Row"],
  "id" | "actor_id" | "action" | "target_id" | "metadata" | "created_at"
>;

async function assertSuper(context: AuthedContext) {
  const { data: ok } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "super_admin",
  });
  if (!ok) throw new Error("Forbidden");
}

// Super-admin enqueues a release tag. A host-side daemon (scripts/deploy-worker.sh)
// claims the row and runs scripts/update.sh atomically. The Worker never shells out.
export const enqueueUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => TagSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertSuper(context);

    const { data: row, error } = await context.supabase
      .from("system_updates")
      .insert({ target_tag: data.tag, requested_by: context.userId, kind: "deploy" })
      .select("*")
      .single();
    if (error) throw error;
    return row as SystemUpdateRow;
  });

export const listUpdates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuper(context);
    const { data, error } = await context.supabase
      .from("system_updates")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return (data ?? []) as SystemUpdateRow[];
  });

export const enqueueRollback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ tag: z.string().min(1).max(64).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertSuper(context);
    const { data: row, error } = await context.supabase
      .from("system_updates")
      .insert({
        target_tag: `__rollback__:${data.tag ?? ""}`,
        requested_by: context.userId,
        kind: "rollback",
      })
      .select("*")
      .single();
    if (error) throw error;
    return row as SystemUpdateRow;
  });

// Enqueue an ad-hoc backup. Worker runs scripts/backup-sync.sh <label>.
export const enqueueBackup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        label: z
          .string()
          .min(1)
          .max(40)
          .regex(/^[a-zA-Z0-9._-]+$/)
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertSuper(context);
    const { data: row, error } = await context.supabase
      .from("system_updates")
      .insert({
        target_tag: `__backup__:${data.label ?? "manual"}`,
        requested_by: context.userId,
        kind: "backup",
      })
      .select("*")
      .single();
    if (error) throw error;
    return row as SystemUpdateRow;
  });

// Enqueue a restore from a known snapshot identifier (local path, s3://, rclone:remote).
export const enqueueRestore = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ source: z.string().min(3).max(512) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertSuper(context);
    const { data: row, error } = await context.supabase
      .from("system_updates")
      .insert({
        target_tag: `__restore__:${data.source}`,
        requested_by: context.userId,
        kind: "restore",
      })
      .select("*")
      .single();
    if (error) throw error;
    return row as SystemUpdateRow;
  });

// Recent backup snapshots so admin can pick one to restore.
export const listBackups = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuper(context);
    const { data, error } = await context.supabase
      .from("backup_runs")
      .select(
        "id, stamp, status, bytes, sha256, object_key, destinations, created_at, error_message",
      )
      .order("created_at", { ascending: false })
      .limit(25);
    if (error) throw error;
    return (data ?? []) as BackupRunRow[];
  });

// Fetch a single job — used by the live progress panel (polled every ~2s).
export const getJob = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertSuper(context);
    const { data: row, error } = await context.supabase
      .from("system_updates")
      .select(
        "id, target_tag, kind, status, progress, log, error, previous_tag, created_at, started_at, finished_at, requested_by",
      )
      .eq("id", data.id)
      .single();
    if (error) throw error;
    return row as SystemUpdateRow;
  });

// Audit log entries for deploy/rollback/backup/restore — admin visibility.
export const listDeployAudit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuper(context);
    const { data, error } = await context.supabase
      .from("audit_log")
      .select("id, actor_id, action, target_id, metadata, created_at")
      .like("action", "system.%")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return (data ?? []) as AuditLogRow[];
  });
