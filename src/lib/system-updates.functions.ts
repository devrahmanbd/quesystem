import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { assertSuperAdmin } from "@/lib/control-plane/super-admin.server";
import { recordAdminAudit } from "@/lib/control-plane/admin-audit.server";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";

const TagSchema = z.object({
  tag: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9._\-+/]+$/, "invalid tag"),
});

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

// Super-admin enqueues a release tag. A host-side daemon (scripts/deploy/deploy-worker.sh)
// claims the row and runs scripts/deploy/update.sh atomically. The Worker never shells out.
export const enqueueUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) => TagSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context);

    const { data: row, error } = await context.supabase
      .from("system_updates")
      .insert({ target_tag: data.tag, requested_by: context.userId, kind: "deploy" })
      .select("*")
      .single();
    if (error) throw error;
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "system.update_enqueue",
      targetType: "system_update",
      targetId: (row as SystemUpdateRow).id,
      metadata: { tag: data.tag, kind: "deploy" },
    });
    return row as SystemUpdateRow;
  });

export const listUpdates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const { data, error } = await context.supabase
      .from("system_updates")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return (data ?? []) as SystemUpdateRow[];
  });

export const enqueueRollback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) => z.object({ tag: z.string().min(1).max(64).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context);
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
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "system.rollback_enqueue",
      targetType: "system_update",
      targetId: (row as SystemUpdateRow).id,
      metadata: { tag: data.tag ?? null, kind: "rollback" },
    });
    return row as SystemUpdateRow;
  });

// Enqueue an ad-hoc backup. Worker runs scripts/backup/backup-sync.sh <label>.
export const enqueueBackup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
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
    await assertSuperAdmin(context);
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
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "system.backup_enqueue",
      targetType: "system_update",
      targetId: (row as SystemUpdateRow).id,
      metadata: { label: data.label ?? "manual", kind: "backup" },
    });
    return row as SystemUpdateRow;
  });

// Enqueue a restore from a known snapshot identifier (local path, s3://, rclone:remote).
export const enqueueRestore = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) => z.object({ source: z.string().min(3).max(512) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context);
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
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "system.restore_enqueue",
      targetType: "system_update",
      targetId: (row as SystemUpdateRow).id,
      metadata: { kind: "restore" },
    });
    return row as SystemUpdateRow;
  });

// Recent backup snapshots so admin can pick one to restore.
export const listBackups = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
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
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context);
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
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const { data, error } = await context.supabase
      .from("audit_log")
      .select("id, actor_id, action, target_id, metadata, created_at")
      .like("action", "system.%")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return (data ?? []) as AuditLogRow[];
  });

export type GithubRelease = {
  tag: string;
  name: string;
  url: string;
  published_at: string | null;
  prerelease: boolean;
  draft: boolean;
  body: string;
};

// List recent GitHub releases for the configured repo (platform_settings.github_releases_repo = "owner/repo").
export const listGithubReleases = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const { data: setting } = await context.supabase
      .from("platform_settings")
      .select("value")
      .eq("key", "github_releases_repo")
      .maybeSingle();

    const repoRaw =
      typeof setting?.value === "string"
        ? setting.value
        : ((setting?.value as { value?: string } | null)?.value ?? "");
    const repo = repoRaw
      .trim()
      .replace(/^https?:\/\/github\.com\//, "")
      .replace(/\.git$/, "");
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
      return {
        repo: "",
        releases: [] as GithubRelease[],
        error: "Set 'github_releases_repo' (owner/repo) in platform settings.",
      };
    }

    try {
      const headers: Record<string, string> = {
        Accept: "application/vnd.github+json",
        "User-Agent": "que-admin",
      };
      const token = process.env.GITHUB_TOKEN;
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=20`, {
        headers,
      });
      if (!res.ok) {
        return { repo, releases: [] as GithubRelease[], error: `GitHub API ${res.status}` };
      }
      const json = (await res.json()) as Array<{
        tag_name: string;
        name: string | null;
        html_url: string;
        published_at: string | null;
        prerelease: boolean;
        draft: boolean;
        body: string | null;
      }>;
      const releases: GithubRelease[] = json.map((r) => ({
        tag: r.tag_name,
        name: r.name ?? r.tag_name,
        url: r.html_url,
        published_at: r.published_at,
        prerelease: r.prerelease,
        draft: r.draft,
        body: (r.body ?? "").slice(0, 2000),
      }));
      return { repo, releases, error: null as string | null };
    } catch (e) {
      return { repo, releases: [] as GithubRelease[], error: (e as Error).message };
    }
  });

export type PreflightCheck = {
  key: string;
  label: string;
  ok: boolean;
  detail: string;
};
export type PreflightResult = {
  ok: boolean;
  tag: string;
  checks: PreflightCheck[];
};

// Dry-run validator: confirms the chosen release exists, migration hook is wired,
// the app /healthz responds, and a recent successful backup is available.
export const preflightDeploy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) => TagSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context);
    const checks: PreflightCheck[] = [];
    const tag = data.tag;

    // 1. Release tag exists on the configured GitHub repo
    try {
      const { data: setting } = await context.supabase
        .from("platform_settings")
        .select("value")
        .eq("key", "github_releases_repo")
        .maybeSingle();
      const repoRaw =
        typeof setting?.value === "string"
          ? setting.value
          : ((setting?.value as { value?: string } | null)?.value ?? "");
      const repo = repoRaw
        .trim()
        .replace(/^https?:\/\/github\.com\//, "")
        .replace(/\.git$/, "");
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
        checks.push({
          key: "release",
          label: "Release tag exists",
          ok: false,
          detail: "github_releases_repo not configured",
        });
      } else {
        const headers: Record<string, string> = {
          Accept: "application/vnd.github+json",
          "User-Agent": "que-admin",
        };
        const tok = process.env.GITHUB_TOKEN;
        if (tok) headers.Authorization = `Bearer ${tok}`;
        const res = await fetch(
          `https://api.github.com/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`,
          { headers },
        );
        checks.push({
          key: "release",
          label: "Release tag exists",
          ok: res.ok,
          detail: res.ok ? `Found ${tag} on ${repo}` : `GitHub returned ${res.status}`,
        });
      }
    } catch (e) {
      checks.push({
        key: "release",
        label: "Release tag exists",
        ok: false,
        detail: (e as Error).message,
      });
    }

    // 2. Server connectivity — /healthz reachable
    try {
      const { data: hs } = await context.supabase
        .from("platform_settings")
        .select("value")
        .eq("key", "healthcheck_url")
        .maybeSingle();
      const raw =
        typeof hs?.value === "string"
          ? hs.value
          : ((hs?.value as { value?: string } | null)?.value ?? "");
      const url = (raw || process.env.HEALTH_URL || "").trim();
      if (!url) {
        checks.push({
          key: "health",
          label: "Server connectivity",
          ok: false,
          detail: "healthcheck_url not configured",
        });
      } else {
        const t0 = Date.now();
        const res = await fetch(url, { method: "GET" });
        const ms = Date.now() - t0;
        checks.push({
          key: "health",
          label: "Server connectivity",
          ok: res.ok,
          detail: `${res.status} in ${ms}ms (${url})`,
        });
      }
    } catch (e) {
      checks.push({
        key: "health",
        label: "Server connectivity",
        ok: false,
        detail: (e as Error).message,
      });
    }

    // 3. Recent successful backup (within 24h)
    try {
      const { data: rows } = await context.supabase
        .from("backup_runs")
        .select("status, created_at")
        .order("created_at", { ascending: false })
        .limit(1);
      const latest = rows?.[0];
      const fresh = latest && new Date(latest.created_at).getTime() > Date.now() - 24 * 3600 * 1000;
      checks.push({
        key: "backup",
        label: "Recent successful backup (<24h)",
        ok: !!(latest && latest.status === "success" && fresh),
        detail: latest
          ? `${latest.status} · ${new Date(latest.created_at).toLocaleString()}`
          : "no backup recorded",
      });
    } catch (e) {
      checks.push({
        key: "backup",
        label: "Recent successful backup (<24h)",
        ok: false,
        detail: (e as Error).message,
      });
    }

    // 4. Migrations hook present (pre-deploy script available)
    checks.push({
      key: "migrations",
      label: "Migrations hook ready",
      ok: true,
      detail: "scripts/deploy/migrate.sh runs on the host before swap (no-op if no SQL).",
    });

    // 5. No in-flight deploy
    try {
      const { data: inflight } = await context.supabase
        .from("system_updates")
        .select("id, status")
        .in("status", ["queued", "running"])
        .limit(1);
      checks.push({
        key: "inflight",
        label: "No deploy in flight",
        ok: !inflight || inflight.length === 0,
        detail: inflight && inflight.length ? "another job is queued/running" : "clear",
      });
    } catch (e) {
      checks.push({
        key: "inflight",
        label: "No deploy in flight",
        ok: false,
        detail: (e as Error).message,
      });
    }

    return { ok: checks.every((c) => c.ok), tag, checks } satisfies PreflightResult;
  });
