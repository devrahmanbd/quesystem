import { describe, it, expect, vi } from "vitest";
import {
  createQueClient,
  RateLimitError,
  UnauthorizedError,
  ForbiddenError,
  ConflictError,
  NotFoundError,
} from "../../src/sdk";

describe("QUE Client SDK (createQueClient)", () => {
  it("throws UnauthorizedError when initialized without an API key", () => {
    expect(() => createQueClient({ apiKey: "" })).toThrow(UnauthorizedError);
  });

  it("sends Bearer authorization header with requests", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [{ id: "booking-123", status: "confirmed" }],
    });

    const client = createQueClient({
      apiKey: "que_live_test_key_123",
      baseUrl: "https://api.test.que.app",
      fetch: mockFetch as unknown as typeof fetch,
    });

    const bookings = await client.bookings.list({ limit: 10 });
    expect(bookings.length).toBe(1);
    expect(bookings[0].id).toBe("booking-123");

    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.test.que.app/api/v1/bookings?limit=10",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer que_live_test_key_123",
        }),
      }),
    );
  });

  it("handles 429 RateLimitError with retry-after header", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      headers: new Headers({ "retry-after": "45" }),
      json: async () => ({ error: "Rate limit exceeded" }),
    });

    const client = createQueClient({
      apiKey: "que_live_test_key",
      fetch: mockFetch as unknown as typeof fetch,
    });

    await expect(client.bookings.list()).rejects.toThrow(RateLimitError);
    try {
      await client.bookings.list();
    } catch (err: unknown) {
      expect(err).toBeInstanceOf(RateLimitError);
      if (err instanceof RateLimitError) {
        expect(err.retryAfter).toBe(45);
        expect(err.name).toBe("RateLimitError");
      }
    }
  });

  it("handles 401 UnauthorizedError", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: new Headers(),
      json: async () => ({ message: "Invalid or missing API key" }),
    });

    const client = createQueClient({
      apiKey: "invalid_key",
      fetch: mockFetch as unknown as typeof fetch,
    });

    await expect(client.bookings.list()).rejects.toThrow(UnauthorizedError);
  });

  it("handles 403 ForbiddenError", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      headers: new Headers(),
      json: async () => ({ message: "Key lacks required scope(s)" }),
    });

    const client = createQueClient({
      apiKey: "read_only_key",
      fetch: mockFetch as unknown as typeof fetch,
    });

    await expect(
      client.bookings.create({
        eventTypeId: "evt_1",
        customerName: "Alice",
        customerEmail: "alice@test.com",
        startTime: "2026-09-10T10:00:00Z",
        endTime: "2026-09-10T11:00:00Z",
      }),
    ).rejects.toThrow(ForbiddenError);
  });

  it("handles 409 ConflictError for double booking", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      headers: new Headers(),
      json: async () => ({ message: "Resource already exists (duplicate)" }),
    });

    const client = createQueClient({
      apiKey: "valid_key",
      fetch: mockFetch as unknown as typeof fetch,
    });

    await expect(
      client.bookings.create({
        eventTypeId: "evt_1",
        customerName: "Alice",
        customerEmail: "alice@test.com",
        startTime: "2026-09-10T10:00:00Z",
        endTime: "2026-09-10T11:00:00Z",
      }),
    ).rejects.toThrow(ConflictError);
  });

  it("fetches availability slots with query parameters", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        { startTime: "2026-09-10T10:00:00Z", endTime: "2026-09-10T10:30:00Z", available: true },
      ],
    });

    const client = createQueClient({
      apiKey: "valid_key",
      fetch: mockFetch as unknown as typeof fetch,
    });

    const slots = await client.availability.getSlots({
      eventTypeId: "evt_100",
      startDate: "2026-09-10",
      endDate: "2026-09-11",
      timezone: "America/New_York",
    });

    expect(slots.length).toBe(1);
    expect(slots[0].available).toBe(true);
    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.que.app/api/v1/availability?eventTypeId=evt_100&startDate=2026-09-10&endDate=2026-09-11&timezone=America%2FNew_York",
      expect.anything(),
    );
  });
});
