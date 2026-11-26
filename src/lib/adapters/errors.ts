// Error adapter — GlitchTip / Sentry-compatible store endpoint when
// configured, otherwise the existing platform_errors table.

export type ErrorEvent = {
  message: string;
  stack?: string;
  path?: string;
  level?: "error" | "warning" | "info";
  context?: Record<string, unknown>;
};

function dsnParts() {
  const dsn = process.env.GLITCHTIP_DSN ?? process.env.SENTRY_DSN;
  if (!dsn) return null;
  try {
    const u = new URL(dsn);
    const projectId = u.pathname.replace(/^\/+/, "");
    return {
      store: `${u.protocol}//${u.host}/api/${projectId}/store/`,
      key: u.username,
    };
  } catch {
    return null;
  }
}

export function errorDriver(): "glitchtip" | "database" {
  return dsnParts() ? "glitchtip" : "database";
}

// The Sentry store payload for one event. GlitchTip rejects events with
// HTTP 422 when `event_id` is missing (proven live against the QUE
// project, Protect-INFRA 2026-11-26), so every payload carries a fresh
// 32-char hex event_id (a UUID without dashes, per the store contract).
export function buildStorePayload(evt: ErrorEvent): Record<string, unknown> {
  return {
    event_id: crypto.randomUUID().replace(/-/g, ""),
    message: evt.message,
    level: evt.level ?? "error",
    platform: "javascript",
    timestamp: new Date().toISOString(),
    extra: { ...evt.context, stack: evt.stack, path: evt.path },
  };
}

export async function captureServerError(evt: ErrorEvent): Promise<void> {
  const dsn = dsnParts();
  if (dsn) {
    try {
      const res = await fetch(dsn.store, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${dsn.key}`,
        },
        body: JSON.stringify(buildStorePayload(evt)),
      });
      if (res.ok) return;
      // fetch does not throw on HTTP errors, so a rejected event (e.g.
      // GlitchTip's 422 for a malformed payload) previously looked exactly
      // like success — no fallback, no warning. Log the status only (never
      // the payload or the DSN) and fall through to the database fallback,
      // so the event is recorded exactly once: in GlitchTip when it accepts
      // the event, in platform_errors otherwise — the same treatment a
      // network-level send failure already got via the catch below.
      console.error(`[errors] glitchtip store rejected event: HTTP ${res.status}`);
    } catch (e) {
      console.warn("[errors] glitchtip send failed", (e as Error).message);
    }
  }
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await (supabaseAdmin as any).from("platform_errors").insert({
      message: evt.message,
      stack: evt.stack ?? null,
      url: evt.path ?? null,
      level: evt.level ?? "error",
      source: "server",
      context: (evt.context ?? null) as any,
    });
  } catch (e) {
    console.warn("[errors] db fallback failed", (e as Error).message);
  }
}
