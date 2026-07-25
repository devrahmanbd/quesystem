// src/routes/api/public/workflows.run.ts
// Internal endpoint the RabbitMQ workflows worker calls to execute a single
// pending workflow_runs row. Bearer-auth'd with NOTIFICATIONS_CRON_SECRET.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Body = z.object({ run_id: z.string().uuid() });

export const Route = createFileRoute("/api/public/workflows/run")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.NOTIFICATIONS_CRON_SECRET;
        if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
          return new Response("Unauthorized", { status: 401 });
        }
        let parsed;
        try { parsed = Body.parse(await request.json()); }
        catch { return new Response("bad request", { status: 400 }); }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { sendEmail, sendSmsTwilio } = await import(/* @vite-ignore */ "@/lib/notifications.server");
        const { getPlatformSetting } = await import("@/lib/platform-settings.server");

        const { data: r } = await supabaseAdmin
          .from("workflow_runs")
          .select("*, workflow:workflows(*), booking:bookings(*)")
          .eq("id", parsed.run_id).maybeSingle();
        if (!r) return new Response("not found", { status: 404 });

        const wf = (r as { workflow?: { body: string; subject?: string; channel: string } }).workflow;
        const bk = (r as { booking?: { customer_email?: string; customer_phone?: string } }).booking;
        if (!wf || !bk) {
          await supabaseAdmin.from("workflow_runs").update({ status: "skipped" }).eq("id", r.id);
          return Response.json({ ok: true, skipped: true });
        }
        try {
          const to = wf.channel === "sms" ? bk.customer_phone ?? "" : bk.customer_email ?? "";
          if (!to) throw new Error("missing recipient");
          if (wf.channel === "email") {
            const apiKey = await getPlatformSetting("RESEND_API_KEY");
            const from = (await getPlatformSetting("RESEND_FROM")) || "no-reply@example.com";
            await sendEmail({ apiKey, from, to, subject: wf.subject ?? "Reminder", text: wf.body });
          } else {
            const sid = await getPlatformSetting("TWILIO_ACCOUNT_SID");
            const token = await getPlatformSetting("TWILIO_AUTH_TOKEN");
            const from = await getPlatformSetting("TWILIO_FROM");
            if (!sid || !token || !from) throw new Error("Twilio not configured");
            await sendSmsTwilio({ sid, token, from, to, body: wf.body });
          }
          await supabaseAdmin.from("workflow_runs").update({
            status: "sent", sent_at: new Date().toISOString(),
          }).eq("id", r.id);
          return Response.json({ ok: true });
        } catch (e) {
          await supabaseAdmin.from("workflow_runs").update({
            status: "failed", error: (e as Error).message,
          }).eq("id", r.id);
          return Response.json({ ok: false, error: (e as Error).message }, { status: 500 });
        }
      },
    },
  },
});
