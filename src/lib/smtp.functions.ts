import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const InputSchema = z.object({
  to: z.string().email(),
  subject: z.string().min(1),
  html: z.string().optional(),
  text: z.string().optional(),
  from: z.string().email().optional(),
  replyTo: z.string().email().optional(),
});

/**
 * Send an email via raw SMTP using worker-mailer (Cloudflare Workers compatible).
 * Credentials are read from env: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM.
 *
 * NOTE: Outbound SMTP from the Workers runtime requires the destination port
 * to be reachable from Cloudflare's egress (465 SSL or 587 STARTTLS — port 25
 * is blocked). If sends fail, switch providers or front the mailbox with an
 * HTTP relay.
 */
export const sendSmtpEmail = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => InputSchema.parse(data))
  .handler(async ({ data }) => {
    const { WorkerMailer } = await import("worker-mailer");

    const host = process.env.SMTP_HOST!;
    const port = Number(process.env.SMTP_PORT ?? "465");
    const user = process.env.SMTP_USER!;
    const pass = process.env.SMTP_PASS!;
    const from = data.from ?? process.env.SMTP_FROM ?? user;

    if (!host || !user || !pass) {
      throw new Error("SMTP env not configured (SMTP_HOST/USER/PASS).");
    }

    const secure = port === 465; // 465 = implicit TLS, 587 = STARTTLS
    const mailer = await WorkerMailer.connect({
      credentials: { username: user, password: pass },
      authType: "plain",
      host,
      port,
      secure,
    });

    try {
      await mailer.send({
        from,
        to: data.to,
        replyTo: data.replyTo,
        subject: data.subject,
        html: data.html,
        text: data.text ?? (data.html ? data.html.replace(/<[^>]+>/g, "") : ""),
      });
      return { ok: true as const };
    } finally {
      await mailer.close().catch(() => {});
    }
  });
