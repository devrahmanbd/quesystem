import { createFileRoute } from "@tanstack/react-router";
import { checkOrigin, forbidden } from "@/lib/csrf.server";

export const Route = createFileRoute("/api/public/cron/workflows")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = checkOrigin(request, { allowNoOrigin: true });
        if (!origin.ok) return forbidden(origin.reason);
        const secret = process.env.NOTIFICATIONS_CRON_SECRET;
        if (!secret) return new Response("Cron not configured", { status: 503 });
        if (request.headers.get("authorization") !== `Bearer ${secret}`) {
          return new Response("Unauthorized", { status: 401 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { sendEmail, sendSmsTwilio } = await import(
          /* @vite-ignore */ "@/lib/notifications.server"
        );
        const { getPlatformSetting } = await import("@/lib/platform-settings.server");

        async function send(channel: "email" | "sms", to: string, subject: string, body: string) {
          if (!to) throw new Error("missing recipient");
          if (channel === "email") {
            const apiKey = await getPlatformSetting("RESEND_API_KEY");
            const from = (await getPlatformSetting("RESEND_FROM")) || "no-reply@example.com";
            await sendEmail({ apiKey, from, to, subject, text: body });
          } else {
            const sid = await getPlatformSetting("TWILIO_ACCOUNT_SID");
            const token = await getPlatformSetting("TWILIO_AUTH_TOKEN");
            const from = await getPlatformSetting("TWILIO_FROM");
            if (!sid || !token || !from) throw new Error("Twilio not configured");
            await sendSmsTwilio({ sid, token, from, to, body });
          }
        }

        // 1. Schedule new runs for upcoming bookings against before_booking workflows
        const horizon = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        const { data: wfs } = await supabaseAdmin.from("workflows").select("*").eq("enabled", true);

        const validWfs = (wfs ?? []).filter((w) =>
          ["before_booking", "after_booking"].includes(w.trigger),
        );
        if (validWfs.length > 0) {
          const companyIds = [...new Set(validWfs.map((w) => w.company_id))];

          const { data: bookings } = await supabaseAdmin
            .from("bookings")
            .select("id, scheduled_at, company_id, service_id, customer_email, customer_name")
            .in("company_id", companyIds)
            .gte("scheduled_at", new Date().toISOString())
            .lte("scheduled_at", horizon)
            .in("status", ["confirmed", "pending"]);

          const wfsByCompany = new Map<string, typeof validWfs>();
          for (const w of validWfs) {
            if (!wfsByCompany.has(w.company_id)) wfsByCompany.set(w.company_id, []);
            wfsByCompany.get(w.company_id)!.push(w);
          }

          const potentialRuns: {
            workflow_id: string;
            booking_id: string;
            scheduled_for: string;
          }[] = [];
          for (const b of bookings ?? []) {
            const companyWfs = wfsByCompany.get(b.company_id) || [];
            for (const w of companyWfs) {
              if (w.service_id && b.service_id !== w.service_id) continue;
              const due = new Date(
                new Date(b.scheduled_at).getTime() +
                  (w.trigger === "before_booking" ? -1 : 1) * w.offset_minutes * 60_000,
              );
              potentialRuns.push({
                workflow_id: w.id,
                booking_id: b.id,
                scheduled_for: due.toISOString(),
              });
            }
          }

          if (potentialRuns.length > 0) {
            const workflowIds = [...new Set(potentialRuns.map((r) => r.workflow_id))];
            const bookingIds = [...new Set(potentialRuns.map((r) => r.booking_id))];

            const { data: existingRuns } = await supabaseAdmin
              .from("workflow_runs")
              .select("workflow_id, booking_id")
              .in("workflow_id", workflowIds)
              .in("booking_id", bookingIds);

            const existingSet = new Set(
              (existingRuns ?? []).map((r) => `${r.workflow_id}:${r.booking_id}`),
            );

            const newRuns = potentialRuns.filter(
              (r) => !existingSet.has(`${r.workflow_id}:${r.booking_id}`),
            );

            if (newRuns.length > 0) {
              await supabaseAdmin.from("workflow_runs").insert(newRuns);
            }
          }
        }

        // 2. Dispatch due pending runs
        const { data: due } = await supabaseAdmin
          .from("workflow_runs")
          .select("*, workflow:workflows(*), booking:bookings(*)")
          .eq("status", "pending")
          .lte("scheduled_for", new Date().toISOString())
          .limit(100);

        let sent = 0;
        for (const r of due ?? []) {
          const wf = (r as { workflow?: { body: string; subject?: string; channel: string } })
            .workflow;
          const bk = (r as { booking?: { customer_email?: string; customer_phone?: string } })
            .booking;
          if (!wf || !bk) {
            await supabaseAdmin.from("workflow_runs").update({ status: "skipped" }).eq("id", r.id);
            continue;
          }
          try {
            await send(
              wf.channel as "email" | "sms",
              wf.channel === "sms" ? (bk.customer_phone ?? "") : (bk.customer_email ?? ""),
              wf.subject ?? "Reminder",
              wf.body,
            );
            await supabaseAdmin
              .from("workflow_runs")
              .update({
                status: "sent",
                sent_at: new Date().toISOString(),
              })
              .eq("id", r.id);
            sent++;
          } catch (e) {
            await supabaseAdmin
              .from("workflow_runs")
              .update({
                status: "failed",
                error: (e as Error).message,
              })
              .eq("id", r.id);
          }
        }

        // 3. Auto-promote waitlist: find recent cancellations and notify first waiter
        const since = new Date(Date.now() - 10 * 60_000).toISOString();
        const { data: cancels } = await supabaseAdmin
          .from("bookings")
          .select("id, company_id, service_id, scheduled_at")
          .eq("status", "cancelled")
          .gte("updated_at", since);
        for (const c of cancels ?? []) {
          const { data: waiter } = await supabaseAdmin
            .from("waitlist")
            .select("*")
            .eq("company_id", c.company_id)
            .eq("service_id", c.service_id!)
            .eq("status", "waiting")
            .order("created_at")
            .limit(1)
            .maybeSingle();
          if (!waiter) continue;
          await send(
            "email",
            waiter.customer_email,
            "A spot just opened up",
            `A slot opened for your requested service. Book now: /book?wl=${waiter.notify_token}`,
          ).catch(() => null);
          await supabaseAdmin
            .from("waitlist")
            .update({
              status: "notified",
              notified_at: new Date().toISOString(),
            })
            .eq("id", waiter.id);
        }

        return Response.json({ ok: true, sent, scheduled: (wfs ?? []).length });
      },
    },
  },
});
