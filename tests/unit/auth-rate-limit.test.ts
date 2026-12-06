/**
 * Auth rate-limit hardening (2026-11-27, WS-A):
 *
 *  1. The unconditional domain bypass for the synthetic E2E persona
 *     domain is REMOVED — an identity on that domain is limited
 *     exactly like any other (proven behaviorally below, plus a
 *     source-level regression guard over all of src/).
 *  2. The check is layered: per email+IP (5 / 15 min) and per IP
 *     across all emails (50 / 15 min).
 *  3. RPC failure fails closed.
 *
 * evaluateAuthRateLimit is driven with a fake RPC implementing the
 * real check_rate_limit semantics (epoch-aligned fixed windows).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  evaluateAuthRateLimit,
  AUTH_RATE_LIMIT_PER_EMAIL_IP,
  AUTH_RATE_LIMIT_PER_IP,
  AUTH_RATE_LIMIT_WINDOW_SECONDS,
} from "../../src/lib/auth-protection.functions";

let nowMs = 1_700_000_000_000;
const hits = new Map<string, number>();

function fakeRpc(bucket: string, key: string, limit: number, windowSeconds: number) {
  const ws = Math.floor(Math.floor(nowMs / 1000) / windowSeconds);
  const k = `${bucket}|${key}|${ws}`;
  const n = (hits.get(k) ?? 0) + 1;
  hits.set(k, n);
  return Promise.resolve(n <= limit);
}

beforeEach(() => {
  hits.clear();
  nowMs = 1_700_000_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => nowMs);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("no domain bypass", () => {
  it("a synthetic-persona-domain identity is limited exactly like any other", async () => {
    const persona = {
      email: "owner-a@test.lovable.dev",
      action: "signin",
      ip: "127.0.0.1",
      rpc: fakeRpc,
    };
    const control = {
      email: "someone@example.com",
      action: "signin",
      ip: "127.0.0.1",
      rpc: fakeRpc,
    };
    for (let i = 0; i < AUTH_RATE_LIMIT_PER_EMAIL_IP; i++) {
      expect((await evaluateAuthRateLimit(persona)).allowed).toBe(true);
      expect((await evaluateAuthRateLimit(control)).allowed).toBe(true);
    }
    const personaDenied = await evaluateAuthRateLimit(persona);
    const controlDenied = await evaluateAuthRateLimit(control);
    expect(personaDenied.allowed).toBe(false);
    expect(controlDenied.allowed).toBe(false);
    if (!personaDenied.allowed) {
      expect(personaDenied.message).toContain("Too many signin attempts");
    }
  });

  it("no product source file references the persona domain", () => {
    const root = join(process.cwd(), "src");
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, name.name);
        if (name.isDirectory()) walk(p);
        else if (
          name.isFile() &&
          /\.tsx?$/.test(name.name) &&
          readFileSync(p, "utf8").includes("test.lovable.dev")
        ) {
          offenders.push(p);
        }
      }
    };
    walk(root);
    expect(offenders).toEqual([]);
  });
});

describe("layered limits", () => {
  it("per-IP layer trips at the aggregate limit across rotating emails", async () => {
    const ip = "203.0.113.50";
    for (let i = 0; i < AUTH_RATE_LIMIT_PER_IP; i++) {
      const d = await evaluateAuthRateLimit({
        email: `user${i}@example.com`,
        action: "signin",
        ip,
        rpc: fakeRpc,
      });
      expect(d.allowed).toBe(true);
    }
    const denied = await evaluateAuthRateLimit({
      email: "fresh@example.com",
      action: "signin",
      ip,
      rpc: fakeRpc,
    });
    expect(denied.allowed).toBe(false);
    if (!denied.allowed) expect(denied.message).toContain("from this network");
  });

  it("a different IP is unaffected by another IP's exhaustion", async () => {
    const opts = { email: "a@example.com", action: "signin", rpc: fakeRpc };
    for (let i = 0; i < AUTH_RATE_LIMIT_PER_EMAIL_IP; i++) {
      await evaluateAuthRateLimit({ ...opts, ip: "203.0.113.1" });
    }
    expect((await evaluateAuthRateLimit({ ...opts, ip: "203.0.113.1" })).allowed).toBe(false);
    expect((await evaluateAuthRateLimit({ ...opts, ip: "203.0.113.2" })).allowed).toBe(true);
  });
});

describe("failure posture and retry accuracy", () => {
  it("RPC failure fails closed with a short retry", async () => {
    const d = await evaluateAuthRateLimit({
      email: "a@example.com",
      action: "signin",
      ip: "203.0.113.1",
      rpc: () => Promise.reject(new Error("rpc down")),
    });
    expect(d.allowed).toBe(false);
    if (!d.allowed) {
      expect(d.retryInSeconds).toBe(60);
      expect(d.message).toContain("temporarily unavailable");
    }
  });

  it("denial retry is the exact seconds to the window reset", async () => {
    // nowSec % 900 === 300 → 600 seconds remain.
    nowMs =
      (Math.floor(nowMs / (AUTH_RATE_LIMIT_WINDOW_SECONDS * 1000)) *
        AUTH_RATE_LIMIT_WINDOW_SECONDS +
        300) *
      1000;
    const opts = { email: "a@example.com", action: "signin", ip: "203.0.113.1", rpc: fakeRpc };
    for (let i = 0; i < AUTH_RATE_LIMIT_PER_EMAIL_IP; i++) await evaluateAuthRateLimit(opts);
    const denied = await evaluateAuthRateLimit(opts);
    expect(denied.allowed).toBe(false);
    if (!denied.allowed) expect(denied.retryInSeconds).toBe(600);
  });
});
