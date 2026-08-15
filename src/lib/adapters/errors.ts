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

export async function captureServerError(evt: ErrorEvent): Promise<void> {
  const dsn = dsnParts();
  if (dsn) {
    try {
      await fetch(dsn.store, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${dsn.key}`,
        },
        body: JSON.stringify({
          message: evt.message,
          level: evt.level ?? "error",
          platform: "javascript",
          timestamp: new Date().toISOString(),
          extra: { ...evt.context, stack: evt.stack, path: evt.path },
        }),
      });
      return;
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
