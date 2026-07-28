import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc("has_role", {
    _user_id: ctx.userId,
    _role: "super_admin",
  });
  if (!data) throw new Response("Forbidden", { status: 403 });
}

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// Restorable + verifiable tables (mirrors the backup hook list).
const RESTORE_TABLES = [
  "companies",
  "company_members",
  "services",
  "staff_members",
  "bookings",
  "pages",
  "cms_posts",
  "marketing_leads",
  "newsletter_subscribers",
  "form_submissions",
  "plans",
  "subscriptions",
  "payouts",
  "wallet_ledger",
  "testimonials",
  "user_roles",
  "custom_roles",
];

export const listBackupRuns = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data, error } = await context.supabase
      .from("backup_runs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Response(error.message, { status: 500 });
    return data ?? [];
  });

export const getBackupHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data } = await context.supabase
      .from("backup_runs")
      .select("status, created_at, destinations, error_message, stamp, sha256, bytes")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const last = data ?? null;
    const stale = !last || Date.now() - new Date(last.created_at).getTime() > 36 * 3600 * 1000;
    const alert = !last
      ? { level: "critical" as const, message: "No backup runs recorded yet." }
      : last.status === "failed"
        ? {
            level: "critical" as const,
            message: `Latest backup failed: ${last.error_message ?? "unknown"}`,
          }
        : last.status === "partial"
          ? {
              level: "warning" as const,
              message: `Latest backup partial: ${last.error_message ?? ""}`,
            }
          : stale
            ? { level: "warning" as const, message: "No backup in the last 36h." }
            : { level: "ok" as const, message: "Backups healthy." };
    return { last, alert };
  });

export const runBackupNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const url = `${process.env.SITE_URL ?? ""}/api/public/hooks/backup`;
    const r = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.BACKUP_CRON_SECRET ?? ""}`,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    const text = await r.text();
    return { ok: r.ok, status: r.status, body: text.slice(0, 4000) };
  });

export const restoreFromLatestBackup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        confirm: z.literal("RESTORE"),
        runId: z.string().uuid().optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Resolve the run record
    const query = supabaseAdmin.from("backup_runs" as never).select("*");
    const { data: run, error: runErr } = data.runId
      ? await query.eq("id", data.runId).maybeSingle()
      : await query.order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (runErr || !run) throw new Response("No backup run found", { status: 404 });

    const r = run as any;
    if (!r.object_key) throw new Response("Backup has no storage object", { status: 400 });

    // Download from Supabase Storage and verify checksum
    const { data: file, error: dlErr } = await supabaseAdmin.storage
      .from("backups")
      .download(r.object_key);
    if (dlErr || !file)
      throw new Response(`Download failed: ${dlErr?.message ?? "missing"}`, { status: 500 });
    const ab = await file.arrayBuffer();
    const sha = await sha256Hex(ab);
    if (sha !== r.sha256) {
      await supabaseAdmin.from("audit_log").insert({
        actor_id: context.userId,
        action: "backup.restore.checksum_mismatch",
        target_type: "backup_runs",
        target_id: r.id,
        metadata: { expected: r.sha256, actual: sha },
      });
      throw new Response(`Checksum mismatch: expected ${r.sha256}, got ${sha}`, { status: 409 });
    }

    const text = new TextDecoder().decode(ab);
    const snapshot = JSON.parse(text) as { tables: Record<string, any[]> };

    const report: Record<string, { restored: number; error?: string }> = {};
    for (const t of RESTORE_TABLES) {
      const rows = snapshot.tables?.[t];
      if (!Array.isArray(rows)) {
        report[t] = { restored: 0, error: "missing or invalid in snapshot" };
        continue;
      }
      // Upsert by primary key id when present; safer than truncate.
      const chunk = 500;
      let restored = 0;
      let err: string | undefined;
      for (let i = 0; i < rows.length; i += chunk) {
        const slice = rows.slice(i, i + chunk);
        const { error } = await supabaseAdmin
          .from(t as never)
          .upsert(slice as never, { onConflict: "id" } as never);
        if (error) {
          err = error.message;
          break;
        }
        restored += slice.length;
      }
      report[t] = { restored, error: err };
    }

    await supabaseAdmin.from("audit_log").insert({
      actor_id: context.userId,
      action: "backup.restore",
      target_type: "backup_runs",
      target_id: r.id,
      metadata: { stamp: r.stamp, sha256: r.sha256, report },
    });

    return { ok: true, runId: r.id, stamp: r.stamp, report };
  });
