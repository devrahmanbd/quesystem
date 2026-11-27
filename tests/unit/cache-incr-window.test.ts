/**
 * Redis window-increment atomicity (hardening round, 2026-11-27).
 *
 * The pre-hardening cacheIncrWindow issued INCR and EXPIRE as two
 * separate round trips; a crash between them left a counter with no
 * TTL. The replacement issues ONE EVAL whose Lua applies INCR + PEXPIRE
 * atomically. This test drives the real adapter against a fake Redis
 * REST transport that records every command: the discriminating
 * assertion is that exactly one request is made and it is the EVAL —
 * against the old implementation this test fails (two requests).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

type RedisValue = { value: number; expiresAt: number | null };
const store = new Map<string, RedisValue>();
const commands: string[][] = [];

function applyCommand(args: string[]): unknown {
  const cmd = args[0].toUpperCase();
  commands.push(args);
  if (cmd === "EVAL") {
    // args: EVAL, script, numkeys, key, ttlMs — apply the script's
    // semantics atomically, as Redis would.
    const key = args[3];
    const ttlMs = Number(args[4]);
    const cur = store.get(key);
    const n = (cur?.value ?? 0) + 1;
    let expiresAt = cur?.expiresAt ?? null;
    if (n === 1 || expiresAt === null) expiresAt = Date.now() + ttlMs;
    store.set(key, { value: n, expiresAt });
    return [n, Math.max(0, expiresAt - Date.now())];
  }
  if (cmd === "INCR") {
    const cur = store.get(args[1]);
    const n = (cur?.value ?? 0) + 1;
    store.set(args[1], { value: n, expiresAt: cur?.expiresAt ?? null });
    return n;
  }
  if (cmd === "EXPIRE") {
    const cur = store.get(args[1]);
    if (cur) cur.expiresAt = Date.now() + Number(args[2]) * 1000;
    return 1;
  }
  throw new Error(`unexpected command ${cmd}`);
}

beforeEach(() => {
  store.clear();
  commands.length = 0;
  process.env.REDIS_REST_URL = "http://redis.invalid";
  process.env.REDIS_REST_TOKEN = "test-token";
  delete process.env.REDIS_REST_FLAVOR;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: { body?: string }) => {
      const args = JSON.parse(init?.body ?? "[]") as string[];
      const result = applyCommand(args);
      return new Response(JSON.stringify({ result }), { status: 200 });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.REDIS_REST_URL;
  delete process.env.REDIS_REST_TOKEN;
});

describe("cacheIncrWindowEx — atomic increment-and-expire", () => {
  it("issues exactly one EVAL per increment and always leaves a TTL", async () => {
    const { cacheIncrWindowEx } = await import("../../src/lib/adapters/cache");
    const key = "rl:test:atomic:1";

    const first = await cacheIncrWindowEx(key, 60);
    expect(first).toEqual({ count: 1, ttlMs: expect.any(Number) });
    expect(first!.ttlMs).toBeGreaterThan(0);
    expect(first!.ttlMs).toBeLessThanOrEqual(60_000);
    expect(commands).toHaveLength(1);
    expect(commands[0][0]).toBe("EVAL");
    expect(commands[0][1]).toContain("INCR");
    expect(commands[0][1]).toContain("PEXPIRE");
    expect(store.get(key)?.expiresAt).not.toBeNull();

    const second = await cacheIncrWindowEx(key, 60);
    expect(second?.count).toBe(2);
    expect(commands).toHaveLength(2);
    expect(commands.every((c) => c[0] === "EVAL")).toBe(true);
    // No bare INCR or EXPIRE command is ever issued separately.
    expect(commands.some((c) => c[0] === "INCR" || c[0] === "EXPIRE")).toBe(false);
  });

  it("cacheIncrWindow keeps its number contract on top of the atomic path", async () => {
    const { cacheIncrWindow } = await import("../../src/lib/adapters/cache");
    const key = "rl:test:atomic:2";
    expect(await cacheIncrWindow(key, 60)).toBe(1);
    expect(await cacheIncrWindow(key, 60)).toBe(2);
    expect(store.get(key)?.expiresAt).not.toBeNull();
  });

  it("memory driver: increments carry a TTL without any transport", async () => {
    delete process.env.REDIS_REST_URL;
    delete process.env.REDIS_REST_TOKEN;
    const { cacheIncrWindowEx, cacheDriver } = await import("../../src/lib/adapters/cache");
    expect(cacheDriver()).toBe("memory");
    const key = "rl:test:atomic:mem";
    const first = await cacheIncrWindowEx(key, 30);
    expect(first?.count).toBe(1);
    expect(first!.ttlMs).toBeGreaterThan(0);
    expect(first!.ttlMs).toBeLessThanOrEqual(30_000);
    const second = await cacheIncrWindowEx(key, 30);
    expect(second?.count).toBe(2);
  });
});
