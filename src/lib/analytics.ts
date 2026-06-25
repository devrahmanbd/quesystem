// Client-side analytics tracker. Fires page_view on route change and exposes
// `track()` for custom events. Uses sendBeacon so navigations don't drop events.

const SESSION_KEY = "que_session_id";
const ENDPOINT = "/api/public/track";

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function getSessionId(): string {
  if (typeof window === "undefined") return "ssr";
  let id = window.sessionStorage.getItem(SESSION_KEY);
  if (!id) {
    id = uid();
    window.sessionStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

function readUtm(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const sp = new URLSearchParams(window.location.search);
  const out: Record<string, string> = {};
  for (const k of ["utm_source", "utm_medium", "utm_campaign"]) {
    const v = sp.get(k);
    if (v) out[k] = v;
  }
  return out;
}

function tenantSlugFromPath(path: string): string | undefined {
  const m = path.match(/^\/u\/([a-z0-9-]+)/i);
  return m?.[1];
}

export function track(event_type: string, props: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  const path = window.location.pathname + window.location.search;
  const body = JSON.stringify({
    session_id: getSessionId(),
    event_type,
    path,
    referrer: document.referrer || undefined,
    tenant_slug: tenantSlugFromPath(window.location.pathname),
    ...readUtm(),
    props,
  });
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "application/json" }));
      return;
    }
  } catch {
    /* fall through */
  }
  fetch(ENDPOINT, { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
}

export function trackPageView() {
  track("page_view");
}
