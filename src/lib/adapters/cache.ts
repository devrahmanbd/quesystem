// Cache adapter — Redis over HTTP (Webdis / Upstash-style REST) with an
// in-memory fallback. All env reads happen at call time, never module scope.

type MemEntry = { value: string; expiresAt: number | null };
const mem = new Map<string, MemEntry>();

function redisConfig() {
  const url = process.env.REDIS_REST_URL;
  const token = process.env.REDIS_REST_TOKEN;
  if (!url || !token) return null;
  const flavor = (process.env.REDIS_REST_FLAVOR ?? "upstash").toLowerCase();
  return { url: url.replace(/\/+$/, ""), token, flavor };
}

/** Execute a raw Redis command. Returns null when Redis is not configured. */
export async function redisCommand(args: (string | number)[]): Promise<unknown> {
  const cfg = redisConfig();
  if (!cfg) return null;
  try {
    if (cfg.flavor === "webdis") {
      const path = args.map((a) => encodeURIComponent(String(a))).join("/");
      const res = await fetch(`${cfg.url}/${path}`, {
        headers: { Authorization: `Basic ${btoa(cfg.token)}` },
      });
      if (!res.ok) return null;
      const json: unknown = await res.json();
      const obj = (typeof json === "object" && json !== null ? json : {}) as Record<
        string,
        unknown
      >;
      return obj[String(args[0]).toUpperCase()] ?? Object.values(obj)[0] ?? null;
    }
    const res = await fetch(cfg.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args.map(String)),
    });
    if (!res.ok) return null;
    const json: unknown = await res.json();
    return typeof json === "object" && json !== null && "result" in json ? json.result : null;
  } catch (e) {
    console.warn("[cache] redis command failed", (e as Error).message);
    return null;
  }
}

export function cacheDriver(): "redis" | "memory" {
  return redisConfig() ? "redis" : "memory";
}

export async function cacheGet(key: string): Promise<string | null> {
  if (cacheDriver() === "redis") {
    const v = await redisCommand(["GET", key]);
    return v == null ? null : String(v);
  }
  const e = mem.get(key);
  if (!e) return null;
  if (e.expiresAt && e.expiresAt < Date.now()) {
    mem.delete(key);
    return null;
  }
  return e.value;
}

export async function cacheSet(key: string, value: string, ttlSec?: number): Promise<void> {
  if (cacheDriver() === "redis") {
    await (ttlSec
      ? redisCommand(["SET", key, value, "EX", ttlSec])
      : redisCommand(["SET", key, value]));
    return;
  }
  mem.set(key, { value, expiresAt: ttlSec ? Date.now() + ttlSec * 1000 : null });
}

export async function cacheDel(key: string): Promise<void> {
  if (cacheDriver() === "redis") {
    await redisCommand(["DEL", key]);
    return;
  }
  mem.delete(key);
}

/**
 * Atomic fixed-window increment (single Lua round trip): INCR and the
 * window expiry are applied by one EVAL, so a crash or a failed second
 * command can never leave a counter without a TTL. The script also
 * repairs a legacy key that somehow has no expiry (PTTL -1) inside the
 * same atomic step. Returns { count, ttlMs } or null when the backing
 * store is unavailable (caller decides the fail policy).
 */
const INCR_WINDOW_LUA = [
  "local n = redis.call('INCR', KEYS[1])",
  "if n == 1 then redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[1])) end",
  "local ttl = redis.call('PTTL', KEYS[1])",
  "if ttl == -1 then redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[1])) ttl = tonumber(ARGV[1]) end",
  "return {n, ttl}",
].join("\n");

export async function cacheIncrWindowEx(
  key: string,
  windowSec: number,
): Promise<{ count: number; ttlMs: number } | null> {
  if (cacheDriver() === "redis") {
    const r = await redisCommand(["EVAL", INCR_WINDOW_LUA, "1", key, String(windowSec * 1000)]);
    if (!Array.isArray(r) || r.length < 2) return null;
    const count = Number(r[0]);
    const ttlMs = Number(r[1]);
    if (!Number.isFinite(count) || !Number.isFinite(ttlMs)) return null;
    return { count, ttlMs };
  }
  const e = mem.get(key);
  const now = Date.now();
  if (!e || (e.expiresAt !== null && e.expiresAt < now)) {
    const expiresAt = now + windowSec * 1000;
    mem.set(key, { value: "1", expiresAt });
    return { count: 1, ttlMs: windowSec * 1000 };
  }
  const next = Number(e.value) + 1;
  mem.set(key, { value: String(next), expiresAt: e.expiresAt });
  return { count: next, ttlMs: e.expiresAt ? Math.max(0, e.expiresAt - now) : windowSec * 1000 };
}

/**
 * Fixed-window counter. Returns the hit count within the window, or null when
 * the backing store is unavailable (caller decides the fail policy).
 */
export async function cacheIncrWindow(key: string, windowSec: number): Promise<number | null> {
  const r = await cacheIncrWindowEx(key, windowSec);
  return r ? r.count : null;
}

export async function setAdd(setKey: string, member: string): Promise<boolean> {
  const r = await redisCommand(["SADD", setKey, member]);
  return r != null;
}

export async function setRemove(setKey: string, member: string): Promise<boolean> {
  const r = await redisCommand(["SREM", setKey, member]);
  return r != null;
}

export async function setMembers(setKey: string): Promise<string[] | null> {
  const r = await redisCommand(["SMEMBERS", setKey]);
  if (r == null) return null;
  return Array.isArray(r) ? r.map(String) : [];
}
