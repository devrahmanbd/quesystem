/**
 * Phase 01 disposable-environment identity guard.
 *
 * Staging was removed 2026-12-05 and the acceptance runner converted
 * to a disposable, loopback-only stack. These cases pin the
 * fail-closed contract: only loopback targets with a service_role
 * key may ever be written to; staging/production hosts, Kong ports
 * and project names are refused by construction, and a missing
 * configuration never falls back to staging or production values.
 */
import { describe, expect, it } from "vitest";
import {
  assertDisposableIdentity,
  isLoopbackHost,
  qaEnvFromValues,
} from "../../scripts/qa/phase01/env";

function jwt(role: string): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ role })}.signature`;
}

const base = {
  SUPABASE_URL: "http://127.0.0.1:55421",
  SUPABASE_SERVICE_ROLE_KEY: jwt("service_role"),
  SUPABASE_PUBLISHABLE_KEY: jwt("anon"),
  SUPABASE_PROJECT_ID: "que-phase01-local",
  BASE_URL: "http://127.0.0.1:3222",
};

describe("phase01 disposable env identity", () => {
  it("accepts a loopback disposable stack", () => {
    const env = qaEnvFromValues(base, null);
    expect(env.supabasePort).toBe(55421);
    expect(env.qaPort).toBe(3222);
    expect(() => assertDisposableIdentity(env)).not.toThrow();
  });

  it("accepts the CI disposable ports", () => {
    const env = qaEnvFromValues(
      { ...base, SUPABASE_URL: "http://127.0.0.1:54321", BASE_URL: "http://127.0.0.1:8080" },
      null,
    );
    expect(() => assertDisposableIdentity(env)).not.toThrow();
  });

  it.each([
    ["production host", { SUPABASE_URL: "https://quebase.qubickle.com" }],
    ["staging host", { SUPABASE_URL: "https://staging-supabase.qubickle.com" }],
    ["production Kong port", { SUPABASE_URL: "http://127.0.0.1:8013" }],
    ["retired staging Kong port", { SUPABASE_URL: "http://127.0.0.1:8011" }],
    ["non-loopback app", { BASE_URL: "https://que.qubickle.com" }],
    ["staging project id", { SUPABASE_PROJECT_ID: "que-staging" }],
    ["anon key as service key", { SUPABASE_SERVICE_ROLE_KEY: jwt("anon") }],
  ])("refuses %s", (_label, override) => {
    const env = qaEnvFromValues({ ...base, ...override }, null);
    expect(() => assertDisposableIdentity(env)).toThrow();
  });

  it("refuses missing configuration instead of falling back", () => {
    expect(() => qaEnvFromValues({}, null)).toThrow(/Refusing to fall back/);
    expect(() => qaEnvFromValues({ SUPABASE_URL: "http://127.0.0.1:55421" }, null)).toThrow(
      /Refusing to fall back/,
    );
  });

  it("recognizes loopback hosts only", () => {
    expect(isLoopbackHost("127.0.0.1")).toBe(true);
    expect(isLoopbackHost("localhost")).toBe(true);
    expect(isLoopbackHost("::1")).toBe(true);
    expect(isLoopbackHost("quebase.qubickle.com")).toBe(false);
    expect(isLoopbackHost("192.168.1.10")).toBe(false);
  });
});
