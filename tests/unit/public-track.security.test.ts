import { describe, expect, it } from "vitest";
import { readBoundedJson, trackEventSchema } from "@/routes/api/public/track";

const validEvent = {
  session_id: "session_123",
  event_type: "page_view" as const,
  path: "/pricing",
  referrer: "https://example.test/",
  utm_source: "newsletter",
  utm_medium: "email",
  utm_campaign: "launch",
};

describe("public tracking input boundary", () => {
  it("accepts only the bounded public event contract", () => {
    expect(trackEventSchema.parse(validEvent)).toEqual(validEvent);
  });

  it("rejects unknown properties and caller-controlled tenant or user fields", () => {
    expect(() => trackEventSchema.parse({ ...validEvent, tenant_id: "other-tenant" })).toThrow();
    expect(() => trackEventSchema.parse({ ...validEvent, props: { role: "admin" } })).toThrow();
    expect(() => trackEventSchema.parse({ ...validEvent, user_id: "user-1" })).toThrow();
  });

  it("rejects unsupported event names and invalid paths", () => {
    expect(() => trackEventSchema.parse({ ...validEvent, event_type: "sql_export" })).toThrow();
    expect(() => trackEventSchema.parse({ ...validEvent, path: "https://evil.test" })).toThrow();
  });

  it("rejects malformed or oversized scalar values", () => {
    expect(() => trackEventSchema.parse({ ...validEvent, session_id: "short" })).toThrow();
    expect(() => trackEventSchema.parse({ ...validEvent, referrer: "r".repeat(513) })).toThrow();
  });

  it("rejects a declared body larger than the route budget before parsing", async () => {
    const request = new Request("https://app.example.test/api/public/track", {
      method: "POST",
      headers: { "content-length": String(32 * 1024 + 1) },
      body: "{}",
    });
    await expect(readBoundedJson(request)).rejects.toThrow("body-too-large");
  });

  it("rejects an actual body larger than the route budget", async () => {
    const oversized = JSON.stringify({ payload: "x".repeat(33 * 1024) });
    const request = new Request("https://app.example.test/api/public/track", {
      method: "POST",
      body: oversized,
    });
    await expect(readBoundedJson(request)).rejects.toThrow("body-too-large");
  });
});
