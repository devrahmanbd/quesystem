// Mail adapter — SMTP-over-HTTP relay when configured, otherwise the existing
// notification pipeline (logged to notification_log).

export type MailMessage = {
  to: string;
  subject: string;
  html?: string;
  text?: string;
  from?: string;
};

function relayConfig() {
  const url = process.env.MAIL_RELAY_URL;
  if (!url) return null;
  return {
    url,
    token: process.env.MAIL_RELAY_TOKEN ?? "",
    from: process.env.MAIL_FROM ?? "no-reply@localhost",
  };
}

export function mailDriver(): "relay" | "log" {
  return relayConfig() ? "relay" : "log";
}

export async function sendMail(msg: MailMessage): Promise<boolean> {
  const cfg = relayConfig();
  if (cfg) {
    try {
      const res = await fetch(cfg.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(cfg.token ? { Authorization: `Bearer ${cfg.token}` } : {}),
        },
        body: JSON.stringify({ ...msg, from: msg.from ?? cfg.from }),
      });
      if (res.ok) return true;
      console.warn("[mail] relay rejected", res.status);
    } catch (e) {
      console.warn("[mail] relay error", (e as Error).message);
    }
  }
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await (supabaseAdmin as any).from("notification_log").insert({
      channel: "email",
      recipient: msg.to,
      subject: msg.subject,
      body: msg.text ?? msg.html ?? "",
      status: mailDriver() === "relay" ? "failed" : "queued",
    });
  } catch (e) {
    console.warn("[mail] log fallback failed", (e as Error).message);
  }
  return false;
}