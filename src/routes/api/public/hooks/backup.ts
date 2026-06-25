import { createFileRoute } from "@tanstack/react-router";

// Daily backup job. Triggered via pg_cron (`apikey` header) or manually from
// the Super Admin → Backups panel. Exports a snapshot of business tables to
// JSON and fans out to any configured destinations: AWS S3 / MinIO / SeaweedFS
// (S3 API) and Microsoft OneDrive. Each destination is optional — when its
// credentials are missing, that target is skipped and reported in the response.
//
// Local copy: workers have no persistent disk. The "local" destination instead
// writes to the Supabase Storage `backups` bucket (created on first run) so
// admins can download from the dashboard.

const TABLES = [
  "companies","company_members","services","staff","bookings","customers",
  "pages","cms_posts","leads","newsletter_subscribers","form_submissions",
  "plans","subscriptions","payouts","wallet_ledger","testimonials",
  "user_roles","custom_roles","audit_log",
];

type DestResult = { name: string; ok: boolean; bytes?: number; error?: string };

export const Route = createFileRoute("/api/public/hooks/backup")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apikey = request.headers.get("apikey");
        if (apikey !== process.env.SUPABASE_PUBLISHABLE_KEY) {
          return new Response("Unauthorized", { status: 401 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        const objectKey = `backups/${stamp}.json`;

        // Export
        const snapshot: Record<string, unknown> = { created_at: new Date().toISOString(), tables: {} };
        const tables = snapshot.tables as Record<string, unknown>;
        for (const t of TABLES) {
          const { data, error } = await supabaseAdmin.from(t as never).select("*").limit(50000);
          tables[t] = error ? { error: error.message } : data;
        }
        const body = JSON.stringify(snapshot);
        const bytes = new TextEncoder().encode(body).length;
        const results: DestResult[] = [];

        // 1. Supabase Storage (local-equivalent persistent copy)
        try {
          await supabaseAdmin.storage.createBucket("backups", { public: false }).catch(() => {});
          const { error } = await supabaseAdmin.storage.from("backups")
            .upload(`${stamp}.json`, body, { contentType: "application/json", upsert: false });
          results.push({ name: "supabase-storage", ok: !error, bytes, error: error?.message });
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
                body: JSON.stringify({ object_path: objectKey }),
              },
            );
            if (!sign.ok) throw new Error(`sign ${sign.status}`);
            const { url } = (await sign.json()) as { url: string };
            const put = await fetch(url, { method: "PUT", body, headers: { "Content-Type": "application/json" } });
            results.push({ name: "s3", ok: put.ok, bytes, error: put.ok ? undefined : `put ${put.status}` });
          } catch (e) {
            results.push({ name: "s3", ok: false, error: (e as Error).message });
          }
        } else {
          results.push({ name: "s3", ok: false, error: "skipped: AWS_S3 connector not linked" });
        }

        // 3. Microsoft OneDrive (via connector gateway, if linked)
        if (process.env.LOVABLE_API_KEY && process.env.MICROSOFT_ONEDRIVE_API_KEY) {
          try {
            const r = await fetch(
              `https://connector-gateway.lovable.dev/microsoft_onedrive/v1.0/me/drive/root:/Lovable-Backups/${stamp}.json:/content`,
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
            results.push({ name: "onedrive", ok: r.ok, bytes, error: r.ok ? undefined : `put ${r.status}` });
          } catch (e) {
            results.push({ name: "onedrive", ok: false, error: (e as Error).message });
          }
        } else {
          results.push({ name: "onedrive", ok: false, error: "skipped: OneDrive connector not linked" });
        }

        // Retention: keep last 30 days in supabase-storage
        try {
          const { data: list } = await supabaseAdmin.storage.from("backups").list("", { limit: 1000 });
          const cutoff = Date.now() - 30 * 24 * 3600 * 1000;
          const stale = (list ?? []).filter((f) => new Date(f.created_at ?? 0).getTime() < cutoff).map((f) => f.name);
          if (stale.length) await supabaseAdmin.storage.from("backups").remove(stale);
        } catch { /* best-effort */ }

        await supabaseAdmin.from("audit_log").insert({
          actor_id: null, action: "backup.run", target_type: "system",
          metadata: { bytes, destinations: results, stamp },
        });

        return new Response(JSON.stringify({ ok: true, bytes, stamp, destinations: results }, null, 2), {
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
