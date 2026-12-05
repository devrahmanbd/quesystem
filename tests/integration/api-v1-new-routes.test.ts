/**
 * Integration tests for the newly added/updated API v1 routes.
 *
 * These tests verify:
 * 1. /api/v1/me — identity endpoint (GET + PATCH)
 * 2. /api/v1/schedules — schedule management (GET + POST)
 * 3. /api/v1/schedules/:id — schedule detail (GET + PATCH + DELETE)
 * 4. /api/v1/event-types/:id — event type detail (GET + PATCH + DELETE)
 * 5. Security: auth, CORS, rate limit headers, input sanitization
 *
 * Auth/security tests run unconditionally.
 * Positive-path tests skip when no real API key is available.
 */

import { describe, it, expect } from "vitest";

const BASE_URL = process.env.INTEGRATION_BASE_URL ?? "http://localhost:4321";

/** A valid API key with ALL scopes (for positive tests) */
const FULL_ACCESS_KEY = process.env.INTEGRATION_TEST_API_KEY ?? "";

/** A key that doesn't exist */
const INVALID_KEY = "que_live_0000000000000000000000000000000000000000";

/** Malformed key (wrong prefix) */
const MALFORMED_KEY = "invalid_prefix_abcdef1234567890";

// ── Helpers ────────────────────────────────────────────────────────────────

/** Narrow a decoded API JSON body to its envelope record, if it is one. */
function asRecord(body: unknown): Record<string, unknown> | undefined {
  return body !== null && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : undefined;
}

/** The envelope's data payload as a record, if it is one. */
function dataRecord(body: unknown): Record<string, unknown> | undefined {
  const data = asRecord(body)?.data;
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : undefined;
}

function apiRequest(
  method: string,
  path: string,
  apiKey: string = FULL_ACCESS_KEY,
  body?: unknown,
  params?: Record<string, string>,
): Promise<{ status: number; json: () => Promise<unknown>; headers: Headers }> {
  let url = `${BASE_URL}/api/v1${path}`;
  if (params && Object.keys(params).length > 0) {
    url += "?" + new URLSearchParams(params).toString();
  }
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
  return fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined }).then(
    async (res) => ({
      status: res.status,
      json: () => res.json().catch(() => ({})),
      headers: res.headers,
    }),
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// AUTH SECURITY TESTS (run unconditionally — no real key needed)
// ═══════════════════════════════════════════════════════════════════════════

describe("Authentication Security", () => {
  describe("GET /api/v1/me", () => {
    it("returns 401 without an API key", async () => {
      const res = await apiRequest("GET", "/me", "");
      expect(res.status).toBe(401);
    });

    it("returns 401 with an invalid key", async () => {
      const res = await apiRequest("GET", "/me", INVALID_KEY);
      expect(res.status).toBe(401);
    });

    it("returns 401 with a malformed key", async () => {
      const res = await apiRequest("GET", "/me", MALFORMED_KEY);
      expect(res.status).toBe(401);
    });
  });

  describe("PATCH /api/v1/me", () => {
    it("returns 401 without an API key", async () => {
      const res = await apiRequest("PATCH", "/me", "", { name: "Test" });
      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/v1/schedules", () => {
    it("returns 401 without an API key", async () => {
      const res = await apiRequest("GET", "/schedules", "");
      expect(res.status).toBe(401);
    });
  });

  describe("POST /api/v1/schedules", () => {
    it("returns 401 without an API key", async () => {
      const res = await apiRequest("POST", "/schedules", "", { name: "Test" });
      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/v1/event-types/:id", () => {
    it("returns 401 without an API key", async () => {
      const res = await apiRequest("GET", "/event-types/test-id", "");
      expect(res.status).toBe(401);
    });
  });

  describe("PATCH /api/v1/event-types/:id", () => {
    it("returns 401 without an API key", async () => {
      const res = await apiRequest("PATCH", "/event-types/test-id", "", { name: "Test" });
      expect(res.status).toBe(401);
    });
  });

  describe("DELETE /api/v1/event-types/:id", () => {
    it("returns 401 without an API key", async () => {
      const res = await apiRequest("DELETE", "/event-types/test-id", "");
      expect(res.status).toBe(401);
    });
  });

  describe("PATCH /api/v1/schedules/:id", () => {
    it("returns 401 without an API key", async () => {
      const res = await apiRequest("PATCH", "/schedules/test-id", "", { name: "Test" });
      expect(res.status).toBe(401);
    });
  });

  describe("DELETE /api/v1/schedules/:id", () => {
    it("returns 401 without an API key", async () => {
      const res = await apiRequest("DELETE", "/schedules/test-id", "");
      expect(res.status).toBe(401);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// POSITIVE PATH TESTS (require a real API key — skip otherwise)
// ═══════════════════════════════════════════════════════════════════════════

describe("Positive Path Tests", () => {
  // ── GET /api/v1/me ────────────────────────────────────────────────────
  describe("GET /api/v1/me", () => {
    it.skipIf(!FULL_ACCESS_KEY)("returns 200 with valid key and company context", async () => {
      const res = await apiRequest("GET", "/me");
      expect(res.status).toBe(200);
      const body = await res.json();
      const data = dataRecord(body);
      expect(data).toBeDefined();
      expect(data?.company_id).toBeDefined();
      expect(data?.company_slug).toBeDefined();
      expect(data?.scopes).toBeInstanceOf(Array);
      expect(data?.environment).toBeDefined();
    });
  });

  // ── PATCH /api/v1/me ──────────────────────────────────────────────────
  describe("PATCH /api/v1/me", () => {
    it.skipIf(!FULL_ACCESS_KEY)("returns 400 on empty body", async () => {
      const res = await apiRequest("PATCH", "/me", FULL_ACCESS_KEY, {});
      expect(res.status).toBe(400);
    });

    it.skipIf(!FULL_ACCESS_KEY)("returns 400 on invalid field types", async () => {
      const res = await apiRequest("PATCH", "/me", FULL_ACCESS_KEY, { name: 123 });
      expect(res.status).toBe(400);
    });

    it.skipIf(!FULL_ACCESS_KEY)("accepts valid name update", async () => {
      const res = await apiRequest("PATCH", "/me", FULL_ACCESS_KEY, { name: "Test Company" });
      expect([200, 204]).toContain(res.status);
    });
  });

  // ── GET /api/v1/schedules ─────────────────────────────────────────────
  describe("GET /api/v1/schedules", () => {
    it.skipIf(!FULL_ACCESS_KEY)("returns 200 with an array of schedules", async () => {
      const res = await apiRequest("GET", "/schedules");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(asRecord(body)?.data).toBeInstanceOf(Array);
    });
  });

  // ── POST /api/v1/schedules ────────────────────────────────────────────
  describe("POST /api/v1/schedules", () => {
    it.skipIf(!FULL_ACCESS_KEY)("returns 400 on invalid JSON body", async () => {
      const res = await fetch(`${BASE_URL}/api/v1/schedules`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${FULL_ACCESS_KEY}`,
          "Content-Type": "text/plain",
        },
        body: "not-json",
      });
      expect(res.status).toBe(400);
    });

    it.skipIf(!FULL_ACCESS_KEY)("returns 400 on missing required fields", async () => {
      const res = await apiRequest("POST", "/schedules", FULL_ACCESS_KEY, { name: "Test" });
      expect(res.status).toBe(400);
    });

    it.skipIf(!FULL_ACCESS_KEY)("returns 400 on invalid timezone format", async () => {
      const res = await apiRequest("POST", "/schedules", FULL_ACCESS_KEY, {
        name: "Test",
        timezone: "",
        working_hours: [{ day: 0, start: "09:00", end: "17:00" }],
      });
      expect(res.status).toBe(400);
    });

    it.skipIf(!FULL_ACCESS_KEY)("returns 400 on invalid working_hours format", async () => {
      const res = await apiRequest("POST", "/schedules", FULL_ACCESS_KEY, {
        name: "Test",
        timezone: "America/New_York",
        working_hours: [],
      });
      expect(res.status).toBe(400);
    });

    it.skipIf(!FULL_ACCESS_KEY)("returns 400 on invalid time format", async () => {
      const res = await apiRequest("POST", "/schedules", FULL_ACCESS_KEY, {
        name: "Test",
        timezone: "America/New_York",
        working_hours: [{ day: 0, start: "9am", end: "5pm" }],
      });
      expect(res.status).toBe(400);
    });

    it.skipIf(!FULL_ACCESS_KEY)("returns 400 on day out of range", async () => {
      const res = await apiRequest("POST", "/schedules", FULL_ACCESS_KEY, {
        name: "Test",
        timezone: "America/New_York",
        working_hours: [{ day: 8, start: "09:00", end: "17:00" }],
      });
      expect(res.status).toBe(400);
    });

    it.skipIf(!FULL_ACCESS_KEY)("creates a valid schedule and returns 201", async () => {
      const res = await apiRequest("POST", "/schedules", FULL_ACCESS_KEY, {
        name: "Integration Test Schedule",
        timezone: "America/New_York",
        working_hours: [
          { day: 0, start: "09:00", end: "17:00" },
          { day: 1, start: "09:00", end: "17:00" },
          { day: 2, start: "09:00", end: "17:00" },
          { day: 3, start: "09:00", end: "17:00" },
          { day: 4, start: "09:00", end: "17:00" },
        ],
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      const data = dataRecord(body);
      expect(data).toBeDefined();
      expect(data?.name).toBe("Integration Test Schedule");
      expect(data?.timezone).toBe("America/New_York");
      expect(data?.working_hours).toHaveLength(5);
    });
  });

  // ── GET /api/v1/event-types/:id ───────────────────────────────────────
  describe("GET /api/v1/event-types/:id", () => {
    it.skipIf(!FULL_ACCESS_KEY)("returns 404 for nonexistent event type", async () => {
      const res = await apiRequest("GET", "/event-types/00000000-0000-0000-0000-000000000000");
      expect(res.status).toBe(404);
    });

    it.skipIf(!FULL_ACCESS_KEY)("returns 200 for a valid event type", async () => {
      const listRes = await apiRequest("GET", "/event-types");
      if (listRes.status === 200) {
        const listBody = await listRes.json();
        const listData = asRecord(listBody)?.data;
        if (Array.isArray(listData) && listData.length > 0) {
          const firstId = (listData[0] as Record<string, unknown>).id as string;
          const res = await apiRequest("GET", `/event-types/${firstId}`);
          expect(res.status).toBe(200);
          const body = await res.json();
          const data = dataRecord(body);
          expect(data).toBeDefined();
          expect(data?.id).toBe(firstId);
        }
      }
    });
  });

  // ── PATCH /api/v1/event-types/:id ─────────────────────────────────────
  describe("PATCH /api/v1/event-types/:id", () => {
    it.skipIf(!FULL_ACCESS_KEY)("returns 404 for nonexistent event type", async () => {
      const res = await apiRequest(
        "PATCH",
        "/event-types/00000000-0000-0000-0000-000000000000",
        FULL_ACCESS_KEY,
        { name: "Updated Name" },
      );
      expect(res.status).toBe(404);
    });

    it.skipIf(!FULL_ACCESS_KEY)("returns 400 on invalid duration", async () => {
      const listRes = await apiRequest("GET", "/event-types");
      if (listRes.status === 200) {
        const listBody = await listRes.json();
        const listData = asRecord(listBody)?.data;
        if (Array.isArray(listData) && listData.length > 0) {
          const firstId = (listData[0] as Record<string, unknown>).id as string;
          const res = await apiRequest("PATCH", `/event-types/${firstId}`, FULL_ACCESS_KEY, {
            duration_min: -5,
          });
          expect(res.status).toBe(400);
        }
      }
    });

    it.skipIf(!FULL_ACCESS_KEY)("updates a valid event type", async () => {
      const listRes = await apiRequest("GET", "/event-types");
      if (listRes.status === 200) {
        const listBody = await listRes.json();
        const listData = asRecord(listBody)?.data;
        if (Array.isArray(listData) && listData.length > 0) {
          const firstId = (listData[0] as Record<string, unknown>).id as string;
          const res = await apiRequest("PATCH", `/event-types/${firstId}`, FULL_ACCESS_KEY, {
            name: "Updated Via Integration Test",
          });
          expect([200, 204]).toContain(res.status);
        }
      }
    });
  });

  // ── DELETE /api/v1/event-types/:id ────────────────────────────────────
  describe("DELETE /api/v1/event-types/:id", () => {
    it.skipIf(!FULL_ACCESS_KEY)("returns 404 for nonexistent event type", async () => {
      const res = await apiRequest("DELETE", "/event-types/00000000-0000-0000-0000-000000000000");
      expect(res.status).toBe(404);
    });

    it.skipIf(!FULL_ACCESS_KEY)("soft-deletes a test event type", async () => {
      const createRes = await apiRequest("POST", "/event-types", FULL_ACCESS_KEY, {
        name: "Delete Me Integration Test",
        slug: "delete-me-integration-test",
        duration_min: 30,
        description: "Temporary test event type",
      });
      if (createRes.status === 201) {
        const createBody = await createRes.json();
        const id = dataRecord(createBody)?.id as string | undefined;
        if (id) {
          const deleteRes = await apiRequest("DELETE", `/event-types/${id}`);
          expect([200, 204]).toContain(deleteRes.status);
        }
      }
    });
  });

  // ── PATCH /api/v1/schedules/:id ───────────────────────────────────────
  describe("PATCH /api/v1/schedules/:id", () => {
    it.skipIf(!FULL_ACCESS_KEY)("returns 404 for nonexistent schedule", async () => {
      const res = await apiRequest(
        "PATCH",
        "/schedules/00000000-0000-0000-0000-000000000000",
        FULL_ACCESS_KEY,
        { name: "Updated" },
      );
      expect(res.status).toBe(404);
    });

    it.skipIf(!FULL_ACCESS_KEY)("updates a valid schedule", async () => {
      const createRes = await apiRequest("POST", "/schedules", FULL_ACCESS_KEY, {
        name: "Update Me Test",
        timezone: "America/New_York",
        working_hours: [{ day: 0, start: "09:00", end: "17:00" }],
      });
      if (createRes.status === 201) {
        const createBody = await createRes.json();
        const id = dataRecord(createBody)?.id as string | undefined;
        if (id) {
          const updateRes = await apiRequest("PATCH", `/schedules/${id}`, FULL_ACCESS_KEY, {
            name: "Updated Schedule Name",
          });
          expect([200, 204]).toContain(updateRes.status);
        }
      }
    });
  });

  // ── DELETE /api/v1/schedules/:id ──────────────────────────────────────
  describe("DELETE /api/v1/schedules/:id", () => {
    it.skipIf(!FULL_ACCESS_KEY)("returns 404 for nonexistent schedule", async () => {
      const res = await apiRequest("DELETE", "/schedules/00000000-0000-0000-0000-000000000000");
      expect(res.status).toBe(404);
    });

    it.skipIf(!FULL_ACCESS_KEY)("deletes a test schedule", async () => {
      const createRes = await apiRequest("POST", "/schedules", FULL_ACCESS_KEY, {
        name: "Delete Me Schedule",
        timezone: "America/New_York",
        working_hours: [{ day: 0, start: "09:00", end: "17:00" }],
      });
      if (createRes.status === 201) {
        const createBody = await createRes.json();
        const id = dataRecord(createBody)?.id as string | undefined;
        if (id) {
          const deleteRes = await apiRequest("DELETE", `/schedules/${id}`);
          expect([200, 204]).toContain(deleteRes.status);
        }
      }
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SECURITY TESTS (run unconditionally)
// ═══════════════════════════════════════════════════════════════════════════

describe("Security: Rate limiting headers", () => {
  it("does not leak internal rate limit state in headers", async () => {
    const res = await apiRequest("GET", "/me", INVALID_KEY);
    const headers = Object.fromEntries(res.headers.entries());
    expect(headers["x-ratelimit-remaining"]).toBeUndefined();
    expect(headers["x-ratelimit-reset"]).toBeUndefined();
  });
});

describe("Security: CORS", () => {
  it("does not allow arbitrary origins for API v1", async () => {
    const res = await fetch(`${BASE_URL}/api/v1/me`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${INVALID_KEY}`,
        Origin: "https://evil-site.com",
      },
    });
    const corsHeader = res.headers.get("access-control-allow-origin");
    if (corsHeader) {
      expect(corsHeader).not.toBe("https://evil-site.com");
    }
  });
});

describe("Security: Input sanitization", () => {
  it.skipIf(!FULL_ACCESS_KEY)("handles SQL injection in schedule name safely", async () => {
    const res = await apiRequest("POST", "/schedules", FULL_ACCESS_KEY, {
      name: "Test'; DROP TABLE schedules; --",
      timezone: "America/New_York",
      working_hours: [{ day: 0, start: "09:00", end: "17:00" }],
    });
    // Should either succeed (parameterized query handles it safely)
    // or reject the input (if validation catches special chars)
    expect([201, 400]).toContain(res.status);
  });

  it.skipIf(!FULL_ACCESS_KEY)("handles XSS in schedule name safely", async () => {
    const res = await apiRequest("POST", "/schedules", FULL_ACCESS_KEY, {
      name: '<script>alert("xss")</script>',
      timezone: "America/New_York",
      working_hours: [{ day: 0, start: "09:00", end: "17:00" }],
    });
    expect([201, 400]).toContain(res.status);
  });
});
