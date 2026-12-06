/**
 * Server error context: correlation id, environment, and redaction
 * (Phase 01 observability, 2026-11-27).
 *
 * The Protect round gave every server error an event_id and exactly-once
 * storage. This round adds the join keys and the safety property:
 * - every payload carries `environment` (the NODE_ENV signal, codebase
 *   convention) and a `correlation_id` tag; the platform_errors fallback
 *   row carries both in its context;
 * - a caller-supplied correlation id is honored only when it is a UUID;
 * - caller context is untrusted: the sanitizer must strip secrets and
 *   customer data (by key AND by value shape) before anything reaches a
 *   sink, while benign operational context survives untouched.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const insert = vi.fn(async () => ({ error: null }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({ insert }),
  },
}));

import {
  buildStorePayload,
  captureServerError,
  prepareErrorEvent,
  sanitizeErrorContext,
} from "@/lib/adapters/errors";

const fetchMock = vi.fn();
vi.spyOn(console, "error").mockImplementation(() => {});
vi.spyOn(console, "warn").mockImplementation(() => {});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  vi.unstubAllEnvs();
});

describe("correlation id + environment on the store payload", () => {
  it("carries a UUID correlation_id tag and the NODE_ENV environment", () => {
    vi.stubEnv("NODE_ENV", "staging");
    const payload = buildStorePayload({ message: "boom" });
    expect(payload.environment).toBe("staging");
    const tags = payload.tags as Record<string, unknown>;
    expect(tags.correlation_id).toMatch(UUID_RE);
  });

  it("falls back to production when NODE_ENV is unset", () => {
    delete process.env.NODE_ENV;
    const payload = buildStorePayload({ message: "boom" });
    expect(payload.environment).toBe("production");
  });

  it("generates a different correlation id per event", () => {
    const a = buildStorePayload({ message: "same" });
    const b = buildStorePayload({ message: "same" });
    expect((a.tags as Record<string, unknown>).correlation_id).not.toBe(
      (b.tags as Record<string, unknown>).correlation_id,
    );
  });

  it("honors a caller-supplied UUID correlation id", () => {
    const id = "96e7b67e-fa39-4396-854d-4126dcb31781";
    const payload = buildStorePayload({ message: "boom", correlationId: id });
    expect((payload.tags as Record<string, unknown>).correlation_id).toBe(id);
  });

  it("replaces a non-UUID caller correlation id with a generated one", () => {
    const payload = buildStorePayload({
      message: "boom",
      correlationId: "not-a-uuid",
    });
    expect((payload.tags as Record<string, unknown>).correlation_id).toMatch(UUID_RE);
    expect((payload.tags as Record<string, unknown>).correlation_id).not.toBe("not-a-uuid");
  });

  it("carries no release field — no release signal exists in the codebase", () => {
    const payload = buildStorePayload({ message: "boom" });
    expect("release" in payload).toBe(false);
  });
});

describe("redaction — secrets and customer data never reach a sink", () => {
  const dirtyContext = {
    origin: "redaction-test",
    verified: 3,
    companyId: "96e7b67e-fa39-4396-854d-4126dcb31781",
    customerEmail: "jane.doe@example.com",
    email: "jane.doe@example.com",
    phone: "+1 (416) 555-0134",
    customerPhone: "4165550134",
    authToken: "fixture-auth-marker",
    accessToken: "ya29.some-google-token",
    password: "hunter2-hunter2",
    apiKey: "fixture-api-marker",
    headers: {
      authorization: "Bearer abcdef.ghijkl.mnopqr",
      cookie: "session=topsecretvalue",
    },
    requestBody: {
      name: "Jane Doe",
      email: "jane@example.com",
      phone: "416-555-0134",
      notes: "call me at 416-555-0134",
    },
    note: "customer jane.doe@example.com called from +1 416 555 0134",
    dsnLike: "https://deadbeefcafe1234@glitchtip.example/4",
    jwt: ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiJ0ZXN0In0", "c".repeat(24)].join("."),
    trail: ["first jane@example.com", { deep: { contactPhone: "416.555.0134" } }],
  };

  const FORBIDDEN_SUBSTRINGS = [
    "jane.doe@example.com",
    "jane@example.com",
    "4165550134",
    "416-555-0134",
    "416.555.0134",
    "416 555 0134",
    "fixture-auth-marker",
    "ya29.some-google-token",
    "hunter2-hunter2",
    "fixture-api-marker",
    "abcdef.ghijkl.mnopqr",
    "topsecretvalue",
    "Jane Doe",
    "deadbeefcafe1234",
    "eyJhbGciOiJIUzI1NiJ9",
  ];

  it("strips every forbidden substring from the store payload", () => {
    const payload = buildStorePayload({ message: "boom", context: dirtyContext });
    const serialized = JSON.stringify(payload);
    for (const bad of FORBIDDEN_SUBSTRINGS) {
      expect(serialized).not.toContain(bad);
    }
  });

  it("marks sensitive keys with the redaction marker instead of values", () => {
    const payload = buildStorePayload({ message: "boom", context: dirtyContext });
    const extra = payload.extra as Record<string, unknown>;
    expect(extra.customerEmail).toBe("[REDACTED]");
    expect(extra.password).toBe("[REDACTED]");
    expect(extra.authToken).toBe("[REDACTED]");
    expect(extra.requestBody).toBe("[REDACTED]");
    expect(extra.headers).toBe("[REDACTED]");
  });

  it("preserves benign operational context untouched", () => {
    const payload = buildStorePayload({ message: "boom", context: dirtyContext });
    const extra = payload.extra as Record<string, unknown>;
    expect(extra.origin).toBe("redaction-test");
    expect(extra.verified).toBe(3);
    // An opaque tenant identifier is an identifier, not customer data:
    // it survives so a future call site that legitimately knows its
    // company can be joined on it.
    expect(extra.companyId).toBe("96e7b67e-fa39-4396-854d-4126dcb31781");
  });

  it("strips every forbidden substring from the platform_errors fallback row", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 422 });
    await captureServerError({ message: "boom", context: dirtyContext });
    expect(insert).toHaveBeenCalledTimes(1);
    const row = (insert.mock.calls as unknown[][])[0][0] as { context: Record<string, unknown> };
    const serialized = JSON.stringify(row);
    for (const bad of FORBIDDEN_SUBSTRINGS) {
      expect(serialized).not.toContain(bad);
    }
    // The fallback row carries the join keys in its context.
    expect(row.context.correlation_id).toMatch(UUID_RE);
    expect(typeof row.context.environment).toBe("string");
    expect(row.context.origin).toBe("redaction-test");
  });
});

describe("prepareErrorEvent / sanitizeErrorContext units", () => {
  it("stored context = sanitized context + correlation_id + environment", () => {
    vi.stubEnv("NODE_ENV", "production");
    const prepared = prepareErrorEvent({
      message: "x",
      context: { origin: "unit", password: "p" },
    });
    expect(prepared.storedContext.origin).toBe("unit");
    expect(prepared.storedContext.password).toBe("[REDACTED]");
    expect(prepared.storedContext.correlation_id).toBe(prepared.correlationId);
    expect(prepared.storedContext.environment).toBe("production");
    expect(prepared.safeContext).not.toHaveProperty("correlation_id");
  });

  it("drops non-plain objects and functions from context", () => {
    const cleaned = sanitizeErrorContext({
      when: new Date(),
      fn: () => 1,
      ok: "fine",
    }) as Record<string, unknown>;
    expect(cleaned).toEqual({ ok: "fine" });
  });

  it("keeps short numeric fragments that are not phone numbers", () => {
    const cleaned = sanitizeErrorContext({ note: "error 422 on attempt 3" }) as Record<
      string,
      unknown
    >;
    expect(cleaned.note).toBe("error 422 on attempt 3");
  });
});

describe("exactly-once still holds with context attached", () => {
  it("2xx: no fallback insert, and the sent body carries the supplied id", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    const id = "96e7b67e-fa39-4396-854d-4126dcb31781";
    await captureServerError({
      message: "boom",
      correlationId: id,
      context: { origin: "test" },
    });
    expect(insert).not.toHaveBeenCalled();
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.tags.correlation_id).toBe(id);
  });
});
