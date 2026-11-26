/**
 * Server error reporter payload + rejection handling (Protect round,
 * 2026-11-26, per the Protect-INFRA finding).
 *
 * GlitchTip's store endpoint rejects the reporter's events with HTTP 422
 * because the payload carried no `event_id` — and because fetch does not
 * throw on 422, the failure was silent (no GlitchTip issue, no database
 * fallback). These tests pin:
 * - every built payload carries a fresh 32-char hex event_id;
 * - a non-2xx store response is logged by status and falls back to the
 *   platform_errors insert (exactly one store holds the event);
 * - a 2xx response does not touch the database fallback.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const insert = vi.fn(async () => ({ error: null }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({ insert }),
  },
}));

import { buildStorePayload, captureServerError } from "@/lib/adapters/errors";

const fetchMock = vi.fn();
const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

beforeEach(() => {
  vi.clearAllMocks();
  insert.mockResolvedValue({ error: null });
  process.env.GLITCHTIP_DSN = "https://testkey@glitchtip.example/4";
  delete process.env.SENTRY_DSN;
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  delete process.env.GLITCHTIP_DSN;
  vi.unstubAllGlobals();
});

describe("buildStorePayload", () => {
  it("carries a non-empty 32-char hex event_id", () => {
    const payload = buildStorePayload({ message: "boom" });
    expect(typeof payload.event_id).toBe("string");
    expect(payload.event_id as string).toMatch(/^[0-9a-f]{32}$/);
  });

  it("generates a different event_id for consecutive payloads", () => {
    const a = buildStorePayload({ message: "same" });
    const b = buildStorePayload({ message: "same" });
    expect(a.event_id).not.toBe(b.event_id);
  });

  it("preserves the event fields around the new id", () => {
    const payload = buildStorePayload({
      message: "boom",
      stack: "trace",
      path: "/api/x",
      level: "warning",
      context: { origin: "test" },
    });
    expect(payload.message).toBe("boom");
    expect(payload.level).toBe("warning");
    expect(payload.platform).toBe("javascript");
    expect(payload.extra).toEqual({ origin: "test", stack: "trace", path: "/api/x" });
  });
});

describe("captureServerError store-response handling", () => {
  it("does not fall back when the store accepts the event (2xx)", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    await captureServerError({ message: "boom" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.event_id).toMatch(/^[0-9a-f]{32}$/);
    expect(insert).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("logs the status and falls back to platform_errors on a non-2xx", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 422 });
    await captureServerError({ message: "boom", path: "/api/x" });
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy.mock.calls[0][0]).toContain("422");
    // Status only — the log line must not carry payload or DSN material.
    expect(errorSpy.mock.calls[0][0]).not.toContain("boom");
    expect(errorSpy.mock.calls[0][0]).not.toContain("testkey");
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ message: "boom", source: "server", url: "/api/x" }),
    );
  });

  it("still falls back (with the existing warning) when fetch throws", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));
    await captureServerError({ message: "boom" });
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledTimes(1);
  });
});
