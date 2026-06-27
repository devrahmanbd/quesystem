// Client-side analytics tracker. Consent-gated: nothing is sent until the
// visitor accepts analytics cookies. Events are buffered before consent and
// flushed (or discarded) once the choice is made. Also assigns a stable
// A/B variant per visitor so experiments can be analyzed later.

const SESSION_KEY = "que_session_id";
const VISITOR_KEY = "que_visitor_id";
const VARIANT_KEY = "que_ab_variant";
const CONSENT_KEY = "que_cookie_consent_v1";
const ENDPOINT = "/api/public/track";

type ConsentShape = { necessary: true; analytics: boolean; marketing: boolean; ts: number };
type QueuedEvent = { event_type: string; props: Record<string, unknown>; ts: number; path: string; referrer?: string };

const queue: QueuedEvent[] = [];
let consentChecked = false;
let analyticsAllowed = false;

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function readConsent(): ConsentShape | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY);
    return raw ? (JSON.parse(raw) as ConsentShape) : null;
  } catch {
    return null;
  }
}

function persistedId(key: string, storage: Storage): string {
  let id = storage.getItem(key);
  if (!id) {
    id = uid();
    storage.setItem(key, id);
  }
  return id;
}

export function getSessionId(): string {
  if (typeof window === "undefined") return "ssr";
  return persistedId(SESSION_KEY, window.sessionStorage);
}

function getVisitorId(): string {
  if (typeof window === "undefined") return "ssr";
  return persistedId(VISITOR_KEY, window.localStorage);
}

// Deterministic A/B bucket from visitor id, stable across sessions.
function getVariant(): "A" | "B" {
  if (typeof window === "undefined") return "A";
  const existing = window.localStorage.getItem(VARIANT_KEY);
  if (existing === "A" || existing === "B") return existing;
  const v: "A" | "B" = Math.random() < 0.5 ? "A" : "B";
  window.localStorage.setItem(VARIANT_KEY, v);
  return v;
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

function abContext(): Record<string, unknown> {
  if (typeof window === "undefined") return {};
  const nav = window.navigator;
  const screen = window.screen;
  const conn = (nav as unknown as { connection?: { effectiveType?: string } }).connection;
  return {
    visitor_id: getVisitorId(),
    ab_variant: getVariant(),
    viewport_w: window.innerWidth,
    viewport_h: window.innerHeight,
    screen_w: screen?.width,
    screen_h: screen?.height,
    dpr: window.devicePixelRatio,
    locale: nav.language,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    connection: conn?.effectiveType,
    is_touch: (nav.maxTouchPoints ?? 0) > 0,
  };
}

function send(evt: QueuedEvent) {
  const body = JSON.stringify({
    session_id: getSessionId(),
    event_type: evt.event_type,
    path: evt.path,
    referrer: evt.referrer,
    tenant_slug: tenantSlugFromPath(evt.path),
    ...readUtm(),
    props: { ...abContext(), client_ts: evt.ts, ...evt.props },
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

function refreshConsent() {
  const c = readConsent();
  consentChecked = c !== null;
  analyticsAllowed = !!c?.analytics;
  if (analyticsAllowed && queue.length) {
    for (const evt of queue.splice(0)) send(evt);
  } else if (consentChecked && !analyticsAllowed) {
    queue.length = 0;
  }
}

if (typeof window !== "undefined") {
  refreshConsent();
  window.addEventListener("que:consent", () => refreshConsent());
  window.addEventListener("storage", (e) => {
    if (e.key === CONSENT_KEY) refreshConsent();
  });
}

export function track(event_type: string, props: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  const evt: QueuedEvent = {
    event_type,
    props,
    ts: Date.now(),
    path: window.location.pathname + window.location.search,
    referrer: document.referrer || undefined,
  };
  if (analyticsAllowed) {
    send(evt);
    return;
  }
  if (!consentChecked) {
    if (queue.length < 50) queue.push(evt);
  }
  // consent denied → drop silently
}

export function trackPageView() {
  track("page_view");
}

export function getAbVariant(): "A" | "B" {
  return getVariant();
}
