import { createFileRoute } from "@tanstack/react-router";
import type { Database } from "@/integrations/supabase/types";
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
          expectedBuf.byteLength === gotBuf.byteLength && timingSafeEqual(gotBuf, expectedBuf);
        if (!ok) {
          return new Response("Unauthorized", { status: 401 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { dispatchNotification } = await import("@/lib/notification-adapters.server");
        const { getPlatformSetting } = await import("@/lib/platform-settings.server");

        // Legacy workflow sends go through the same router as lifecycle
        // reminders: SMTP-only email (Resend removed 2026-12-12), Twilio
        // SMS, and the per-channel provider enable switch (default OFF).
        // A suppressed report (disabled / not configured) is terminal and
        // recorded as `skipped`, never retried and never marked sent.
        async function send(
          channel: "email" | "sms",
          to: string,
          subject: string,
          body: string,
        ): Promise<"sent" | "skipped"> {
          if (!to) throw new Error("missing recipient");
          const report =
            channel === "email"
              ? await dispatchNotification(
                  {
                    channel: "email",
                    to,
                    from: (await getPlatformSetting("SMTP_FROM")) || "no-reply@example.com",
                    subject,
                    body,
                  },
                  {},
                )
              : await dispatchNotification(
                  { channel: "sms", to, body },
                  {
                    twilio: {
                      accountSid: await getPlatformSetting("TWILIO_ACCOUNT_SID"),
                      authToken: await getPlatformSetting("TWILIO_AUTH_TOKEN"),
                      fromNumber:
                        (await getPlatformSetting("TWILIO_FROM_NUMBER")) ??
                        (await getPlatformSetting("TWILIO_FROM")),
                    },
                  },
                );
          if (report.status === "sent") return "sent";
          if (report.status === "suppressed" || report.status === "unsupported") {
            return "skipped";
          }
          throw new Error(report.error ?? "provider send failed");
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
          const runsToInsert: Database["public"]["Tables"]["workflow_runs"]["Insert"][] = [];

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
              const result = await send(
                wf.channel as "email" | "sms",
                wf.channel === "sms" ? (bk.customer_phone ?? "") : (bk.customer_email ?? ""),
                wf.subject ?? "Reminder",
                wf.body,
              );
              await supabaseAdmin
                .from("workflow_runs")
                .update(
                  result === "sent"
                    ? { status: "sent", sent_at: new Date().toISOString() }
                    : { status: "skipped" },
                )
                .eq("id", r.id);
              if (result === "sent") sent++;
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

        // Step 3 (waitlist auto-promote) is RETIRED — see the sweep's
        // header comment in src/lib/confirm-release.server.ts. It matched
        // on company+service only, set `notified` with no expiry and no
        // offered booking, and emailed a dead `/book?wl=` link, parking
        // waiters in a state that could never expire, never be accepted,
        // and never re-queue. The confirm-release sweep is the single
        // offer path; it also recovers entries this step already stranded.
        // (No timer or caller for this route was ever found on staging;
        // the retirement removes the live-but-broken path entirely.)

        return Response.json({ ok: true, sent, scheduled: (wfs ?? []).length });
      },
    },
  },
});
