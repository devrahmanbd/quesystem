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
    const { sendEmailSmtp } = await import(/* @vite-ignore */ "./notifications.server");
    await sendEmailSmtp({
      from: data.from,
      to: data.to,
      subject: data.subject,
      html: data.html,
      text: data.text ?? (data.html ? data.html.replace(/<[^>]+>/g, "") : ""),
    });
    return { ok: true as const };
  });
