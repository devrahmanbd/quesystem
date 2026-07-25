// src/lib/redis.server.ts
// Thin Redis client wrapper with an in-memory fallback for local dev
// and any environment where REDIS_URL is not set. Server-only.
//
// Usage:
//   import { redis } from "@/lib/redis.server";
//   await redis.set("k", "v", 60);
//   const v = await redis.get("k");
//
// The wrapper exposes the small subset the app actually needs so we can
// swap the underlying driver without touching call sites.

type RedisLike = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  incr(key: string, ttlSeconds?: number): Promise<number>;
  ping(): Promise<boolean>;
};

function makeMemory(): RedisLike {
  const store = new Map<string, { v: string; exp: number }>();
  const now = () => Date.now();
  const alive = (e: { exp: number } | undefined) => !!e && (e.exp === 0 || e.exp > now());
  return {
    async get(k) {
      const e = store.get(k);
      if (!alive(e)) { store.delete(k); return null; }
      return e!.v;
    },
    async set(k, v, ttl) {
      store.set(k, { v, exp: ttl ? now() + ttl * 1000 : 0 });
    },
    async del(k) { store.delete(k); },
    async incr(k, ttl) {
      const e = store.get(k);
      const cur = alive(e) ? parseInt(e!.v, 10) || 0 : 0;
      const next = cur + 1;
      store.set(k, {
        v: String(next),
        exp: alive(e) ? e!.exp : (ttl ? now() + ttl * 1000 : 0),
      });
      return next;
    },
    async ping() { return true; },
  };
}

async function makeRedis(url: string): Promise<RedisLike> {
  // Dynamic import so the package is only required when REDIS_URL is set.
  const pkg = "ioredis";
  const mod = await import(/* @vite-ignore */ pkg).catch(() => null);
  if (!mod) {
    console.warn("[redis] ioredis not installed, falling back to memory store");
    return makeMemory();
  }
  const Redis = (mod as { default: new (u: string) => unknown }).default;
  const client = new Redis(url) as {
    get(k: string): Promise<string | null>;
    set(k: string, v: string, mode?: string, ttl?: number): Promise<unknown>;
    del(k: string): Promise<number>;
    incr(k: string): Promise<number>;
    expire(k: string, s: number): Promise<number>;
    ping(): Promise<string>;
  };
  return {
    async get(k) { return client.get(k); },
    async set(k, v, ttl) {
      if (ttl) await client.set(k, v, "EX", ttl);
      else await client.set(k, v);
    },
    async del(k) { await client.del(k); },
    async incr(k, ttl) {
      const n = await client.incr(k);
      if (n === 1 && ttl) await client.expire(k, ttl);
      return n;
    },
    async ping() { try { return (await client.ping()) === "PONG"; } catch { return false; } },
  };
}

let _client: RedisLike | null = null;
async function getClient(): Promise<RedisLike> {
  if (_client) return _client;
  const url = process.env.REDIS_URL;
  _client = url ? await makeRedis(url) : makeMemory();
  return _client;
}

export const redis: RedisLike = {
  get: async (k) => (await getClient()).get(k),
  set: async (k, v, ttl) => (await getClient()).set(k, v, ttl),
  del: async (k) => (await getClient()).del(k),
  incr: async (k, ttl) => (await getClient()).incr(k, ttl),
  ping: async () => (await getClient()).ping(),
};
