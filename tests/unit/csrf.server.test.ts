import { afterEach, describe, expect, it } from "vitest";
import { checkOrigin, checkServerFnOrigin } from "@/lib/csrf.server";

afterEach(() => {
  delete process.env.CSRF_ALLOWED_ORIGINS;
  delete process.env.CSRF_ALLOW_ANY;
  delete process.env.TSS_SERVER_FN_BASE;
});

describe("checkOrigin", () => {
  it("accepts a same-origin browser POST", () => {
    const request = new Request("https://app.example.test/api/public/marketing/lead", {
      method: "POST",
      headers: { host: "app.example.test", origin: "https://app.example.test" },
    });
    expect(checkOrigin(request)).toEqual({ ok: true });
  });

  it("rejects a hostile browser origin for a state-changing route", () => {
    const request = new Request("https://app.example.test/api/public/marketing/lead", {
      method: "POST",
      headers: { host: "app.example.test", origin: "https://evil.example" },
    });
    expect(checkOrigin(request)).toEqual({ ok: false, reason: "origin-not-allowed" });
  });

  it("accepts a configured cross-origin telemetry origin", () => {
    process.env.CSRF_ALLOWED_ORIGINS = "https://tenant.example";
    const request = new Request("https://app.example.test/api/public/track", {
      method: "POST",
      headers: { host: "app.example.test", origin: "https://tenant.example" },
    });
    expect(checkOrigin(request)).toEqual({ ok: true });
  });

  it("rejects the removed global bypass even when the legacy flag is set", () => {
    process.env.CSRF_ALLOW_ANY = "1";
    const request = new Request("https://app.example.test/api/public/track", {
      method: "POST",
      headers: { host: "app.example.test", origin: "https://tenant.example" },
    });
    expect(checkOrigin(request)).toEqual({ ok: false, reason: "global-origin-bypass-disabled" });
  });

  it("accepts a signed server-to-server route only when it opts into no-origin calls", () => {
    const request = new Request("https://app.example.test/api/public/webhook/stripe", {
      method: "POST",
      headers: { host: "app.example.test" },
    });
    expect(checkOrigin(request)).toEqual({ ok: false, reason: "missing-origin" });
    expect(checkOrigin(request, { allowNoOrigin: true })).toEqual({ ok: true });
  });
});

describe("checkServerFnOrigin", () => {
  const serverFnUrl = "https://app.example.test/_serverFn/abc123";

  function serverFnRequest(init: RequestInit & { url?: string } = {}) {
    const { url = serverFnUrl, ...rest } = init;
    return new Request(url, { method: "POST", ...rest });
  }

  it("accepts a same-origin server-function POST", () => {
    const request = serverFnRequest({
      headers: { host: "app.example.test", origin: "https://app.example.test" },
    });
    expect(checkServerFnOrigin(request)).toEqual({ ok: true });
  });

  it("rejects a cross-origin server-function POST", () => {
    const request = serverFnRequest({
      headers: { host: "app.example.test", origin: "https://evil.example" },
    });
    expect(checkServerFnOrigin(request)).toEqual({ ok: false, reason: "origin-not-allowed" });
  });

  it("rejects a server-function POST with no Origin or Referer", () => {
    const request = serverFnRequest({ headers: { host: "app.example.test" } });
    expect(checkServerFnOrigin(request)).toEqual({ ok: false, reason: "missing-origin" });
  });

  it("accepts a same-origin Referer when Origin is absent", () => {
    const request = serverFnRequest({
      headers: { host: "app.example.test", referer: "https://app.example.test/dashboard/today" },
    });
    expect(checkServerFnOrigin(request)).toEqual({ ok: true });
  });

  it("passes GET server-function requests through", () => {
    const request = new Request(serverFnUrl, {
      method: "GET",
      headers: { host: "app.example.test", origin: "https://evil.example" },
    });
    expect(checkServerFnOrigin(request)).toEqual({ ok: true });
  });

  it("ignores non-server-function paths (their own route guard still applies)", () => {
    const request = new Request("https://app.example.test/api/public/track", {
      method: "POST",
      headers: { host: "app.example.test" },
    });
    expect(checkServerFnOrigin(request)).toEqual({ ok: true });
  });

  it("accepts a configured allowlisted cross-origin for server functions", () => {
    process.env.CSRF_ALLOWED_ORIGINS = "https://tenant.example";
    const request = serverFnRequest({
      headers: { host: "app.example.test", origin: "https://tenant.example" },
    });
    expect(checkServerFnOrigin(request)).toEqual({ ok: true });
  });

  it("fails closed when the legacy global bypass flag is set", () => {
    process.env.CSRF_ALLOW_ANY = "1";
    const request = serverFnRequest({
      headers: { host: "app.example.test", origin: "https://app.example.test" },
    });
    expect(checkServerFnOrigin(request)).toEqual({
      ok: false,
      reason: "global-origin-bypass-disabled",
    });
  });
});
