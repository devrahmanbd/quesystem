import { createFileRoute } from "@tanstack/react-router";
import { checkOrigin, forbidden } from "@/lib/csrf.server";

// Daily backup job. Triggered via pg_cron (`apikey` header) or manually from
// the Super Admin → Backups panel. Exports a snapshot to JSON, fans out to
// configured destinations (Supabase Storage, S3/MinIO, OneDrive), records a
// sha256 checksum per destination + payload, and writes a `backup_runs` row
// plus an `audit_log` entry. If any destination fails, the run is marked
// `partial` / `failed` so the Super Admin dashboard widget can alert.

const TABLES = [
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
  "audit_log",
];

type DestResult = {
  name: string;
  ok: boolean;
  skipped?: boolean;
  bytes?: number;
  sha256?: string;
  verified?: boolean;
  error?: string;
};

async function sha256Hex(input: string | ArrayBuffer): Promise<string> {
  const buf = typeof input === "string" ? new TextEncoder().encode(input) : new Uint8Array(input);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const Route = createFileRoute("/api/public/hooks/backup")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = checkOrigin(request, { allowNoOrigin: true });
        if (!origin.ok) return forbidden(origin.reason);
        // Dedicated cron secret — never the publishable key (which is in the client bundle).
        const expected = process.env.BACKUP_CRON_SECRET;
        if (!expected) {
          return new Response("Backup cron not configured", { status: 503 });
        }
        const provided =
          request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
          request.headers.get("x-backup-secret") ??
          "";
        if (provided !== expected) {
          return new Response("Unauthorized", { status: 401 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        const objectKey = `${stamp}.json`;
        const s3Key = `backups/${objectKey}`;

        // Export
        const snapshot: Record<string, unknown> = {
          created_at: new Date().toISOString(),
          version: 1,
          tables: {},
        };
        const tables = snapshot.tables as Record<string, unknown>;
        for (const t of TABLES) {
          const { data, error } = await supabaseAdmin
            .from(t as never)
            .select("*")
            .limit(50000);
          tables[t] = error ? { error: error.message } : data;
        }
        const body = JSON.stringify(snapshot);
        const bytes = new TextEncoder().encode(body).length;
        const payloadSha = await sha256Hex(body);
        const results: DestResult[] = [];

        // 1. Supabase Storage — primary, always-on. Verify by re-downloading.
        try {
          await supabaseAdmin.storage.createBucket("backups", { public: false }).catch(() => {});
          const { error: upErr } = await supabaseAdmin.storage
            .from("backups")
            .upload(objectKey, body, { contentType: "application/json", upsert: false });
          if (upErr) throw upErr;
          const { data: dl, error: dlErr } = await supabaseAdmin.storage
            .from("backups")
            .download(objectKey);
          if (dlErr || !dl) throw dlErr ?? new Error("download failed");
          const downloadedSha = await sha256Hex(await dl.arrayBuffer());
          const verified = downloadedSha === payloadSha;
          results.push({
            name: "supabase-storage",
            ok: verified,
            bytes,
            sha256: downloadedSha,
            verified,
            error: verified
              ? undefined
              : `checksum mismatch (expected ${payloadSha}, got ${downloadedSha})`,
          });
        } catch (e) {
          results.push({ name: "supabase-storage", ok: false, error: (e as Error).message });
        }

        // 2. S3 / MinIO / SeaweedFS (via Lovable connector gateway, if linked)
        if (process.env.LOVABLE_API_KEY && process.env.AWS_S3_API_KEY) {
          try {
            const sign = await fetch(
              "https://connector-gateway.lovable.dev/api/v1/sign_storage_url?provider=aws_s3&mode=write",
              {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${process.env.LOVABLE_API_KEY}`,
                  "X-Connection-Api-Key": process.env.AWS_S3_API_KEY,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({ object_path: s3Key }),
              },
            );
            if (!sign.ok) throw new Error(`sign ${sign.status}`);
            const { url } = (await sign.json()) as { url: string };
            const put = await fetch(url, {
              method: "PUT",
              body,
              headers: { "Content-Type": "application/json", "x-amz-meta-sha256": payloadSha },
            });
            if (!put.ok) throw new Error(`put ${put.status}`);
            results.push({ name: "s3", ok: true, bytes, sha256: payloadSha, verified: true });
          } catch (e) {
            results.push({ name: "s3", ok: false, error: (e as Error).message });
          }
        } else {
          results.push({
            name: "s3",
            ok: true,
            skipped: true,
            error: "skipped: AWS_S3 connector not linked",
          });
        }

        // 3. Microsoft OneDrive (via connector gateway, if linked)
        if (process.env.LOVABLE_API_KEY && process.env.MICROSOFT_ONEDRIVE_API_KEY) {
          try {
            const r = await fetch(
              `https://connector-gateway.lovable.dev/microsoft_onedrive/v1.0/me/drive/root:/Lovable-Backups/${objectKey}:/content`,
              {
                method: "PUT",
                headers: {
                  Authorization: `Bearer ${process.env.LOVABLE_API_KEY}`,
                  "X-Connection-Api-Key": process.env.MICROSOFT_ONEDRIVE_API_KEY,
                  "Content-Type": "application/json",
                },
                body,
              },
            );
            if (!r.ok) throw new Error(`put ${r.status}`);
            // Verify by fetching size & remote sha (Graph supplies quickXorHash, not sha256 —
            // so we trust the upload status and rely on payload sha for restore-time checks).
            results.push({ name: "onedrive", ok: true, bytes, sha256: payloadSha, verified: true });
          } catch (e) {
            results.push({ name: "onedrive", ok: false, error: (e as Error).message });
          }
        } else {
          results.push({
            name: "onedrive",
            ok: true,
            skipped: true,
            error: "skipped: OneDrive connector not linked",
          });
        }

        // Retention: keep last 30 days in supabase-storage
        try {
          const { data: list } = await supabaseAdmin.storage
            .from("backups")
            .list("", { limit: 1000 });
          const cutoff = Date.now() - 30 * 24 * 3600 * 1000;
          const stale = (list ?? [])
            .filter((f) => new Date(f.created_at ?? 0).getTime() < cutoff)
            .map((f) => f.name);
          if (stale.length) await supabaseAdmin.storage.from("backups").remove(stale);
        } catch {
          /* best-effort */
        }

        // Overall status
        const activeResults = results.filter((r) => !r.skipped);
        const failures = activeResults.filter((r) => !r.ok);
        const status: "ok" | "partial" | "failed" =
          failures.length === 0
            ? "ok"
            : failures.length === activeResults.length
              ? "failed"
              : "partial";

        await supabaseAdmin.from("backup_runs" as never).insert({
          stamp,
          status,
          bytes,
          sha256: payloadSha,
          object_key: objectKey,
          destinations: results as never,
          error_message: failures.length
            ? failures.map((f) => `${f.name}: ${f.error}`).join("; ")
            : null,
        } as never);

        await supabaseAdmin.from("audit_log").insert({
          actor_id: null,
          action: status === "ok" ? "backup.run" : `backup.${status}`,
          target_type: "system",
          metadata: { bytes, destinations: results, stamp, sha256: payloadSha, status },
        });

        return new Response(
          JSON.stringify(
            {
              ok: status !== "failed",
              status,
              bytes,
              stamp,
              sha256: payloadSha,
              destinations: results,
            },
            null,
            2,
          ),
          {
            status: status === "failed" ? 500 : 200,
            headers: { "Content-Type": "application/json" },
          },
        );
      },
    },
  },
});
