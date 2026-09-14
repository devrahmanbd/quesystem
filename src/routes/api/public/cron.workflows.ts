// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { checkOrigin, forbidden } from "@/lib/csrf.server";
import { timingSafeEqual } from "node:crypto";

export const Route = createFileRoute("/api/public/cron/workflows")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = checkOrigin(request, { allowNoOrigin: true });
        if (!origin.ok) return forbidden(origin.reason);
        const secret = process.env.NOTIFICATIONS_CRON_SECRET;
        if (!secret) return new Response("Cron not configured", { status: 503 });
        const got = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
        const expectedBuf = Buffer.from(secret);
        const gotBuf = Buffer.from(got);
        const ok =
          expectedBuf.byteLength === gotBuf.byteLength &&
          timingSafeEqual(gotBuf, expectedBuf);
        if (!ok) {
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

          const { data: allBookings } = await supabaseAdmin
            .from("bookings")
            .select("id, scheduled_at, company_id, service_id, customer_email, customer_name")
            .in("company_id", companyIds)
            .gte("scheduled_at", new Date().toISOString())
            .lte("scheduled_at", horizon)
            .in("status", ["confirmed", "pending"]);

          const workflowIds = validWfs.map((w) => w.id);
          const { data: allExistingRuns } = await supabaseAdmin
            .from("workflow_runs")
            .select("workflow_id, booking_id")
            .in("workflow_id", workflowIds);

          const existingRunMap = new Set(
            (allExistingRuns ?? []).map((r) => `${r.workflow_id}_${r.booking_id}`),
          );
          const runsToInsert: any[] = [];

          for (const w of validWfs) {
            const companyBookings = (allBookings ?? []).filter(
              (b) => b.company_id === w.company_id,
            );
            for (const b of companyBookings) {
              if (w.service_id && b.service_id !== w.service_id) continue;
              if (existingRunMap.has(`${w.id}_${b.id}`)) continue;

              const due = new Date(
                new Date(b.scheduled_at).getTime() +
                  (w.trigger === "before_booking" ? -1 : 1) * w.offset_minutes * 60_000,
              );
              runsToInsert.push({
                workflow_id: w.id,
                booking_id: b.id,
                scheduled_for: due.toISOString(),
              });
            }
          }

          if (runsToInsert.length > 0) {
            await supabaseAdmin.from("workflow_runs").insert(runsToInsert);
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
        await Promise.allSettled(
          (due ?? []).map(async (r) => {
            const wf = (r as { workflow?: { body: string; subject?: string; channel: string } })
              .workflow;
            const bk = (r as { booking?: { customer_email?: string; customer_phone?: string } })
              .booking;
            if (!wf || !bk) {
              await supabaseAdmin
                .from("workflow_runs")
                .update({ status: "skipped" })
                .eq("id", r.id);
              return;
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
          }),
        );

        // 3. Auto-promote waitlist: find recent cancellations and notify first waiter
        const since = new Date(Date.now() - 10 * 60_000).toISOString();
        const { data: cancels } = await supabaseAdmin
          .from("bookings")
          .select("id, company_id, service_id, scheduled_at")
          .eq("status", "cancelled")
          .gte("updated_at", since);

        if (cancels && cancels.length > 0) {
          const cancelGroups = new Map<string, number>();
          const companyIds = new Set<string>();
          const serviceIds = new Set<string>();

          for (const c of cancels) {
            if (!c.service_id) continue;
            const key = `${c.company_id}_${c.service_id}`;
            cancelGroups.set(key, (cancelGroups.get(key) || 0) + 1);
            companyIds.add(c.company_id);
            serviceIds.add(c.service_id);
          }

          if (serviceIds.size > 0) {
            const { data: waiters } = await supabaseAdmin
              .from("waitlist")
              .select("*")
              .in("company_id", Array.from(companyIds))
              .in("service_id", Array.from(serviceIds))
              .eq("status", "waiting")
              .order("created_at", { ascending: true });

            const waitersToNotify: any[] = [];
            const waiterGroups = new Map<string, any[]>();
            for (const w of waiters ?? []) {
              const key = `${w.company_id}_${w.service_id}`;
              if (!waiterGroups.has(key)) waiterGroups.set(key, []);
              waiterGroups.get(key)!.push(w);
            }

            for (const [key, count] of cancelGroups.entries()) {
              const ws = waiterGroups.get(key) || [];
              waitersToNotify.push(...ws.slice(0, count));
            }

            if (waitersToNotify.length > 0) {
              await Promise.allSettled(
                waitersToNotify.map((waiter) =>
                  send(
                    "email",
                    waiter.customer_email,
                    "A spot just opened up",
                    `A slot opened for your requested service. Book now: /book?wl=${waiter.notify_token}`,
                  ),
                ),
              );

              const waiterIds = waitersToNotify.map((w) => w.id);
              const chunkSize = 500;
              for (let i = 0; i < waiterIds.length; i += chunkSize) {
                await supabaseAdmin
                  .from("waitlist")
                  .update({
                    status: "notified",
                    notified_at: new Date().toISOString(),
                  })
                  .in("id", waiterIds.slice(i, i + chunkSize));
              }
            }
          }
        }

        return Response.json({ ok: true, sent, scheduled: (wfs ?? []).length });
      },
    },
  },
});
