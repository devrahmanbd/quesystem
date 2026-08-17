import { afterEach, describe, expect, it } from "vitest";
import { checkOrigin } from "@/lib/csrf.server";

afterEach(() => {
  delete process.env.CSRF_ALLOWED_ORIGINS;
  delete process.env.CSRF_ALLOW_ANY;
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
