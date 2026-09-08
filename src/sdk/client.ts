/**
 * QUE Client SDK — Core Client Implementation
 *
 * Provides a lightweight, zero-dependency client with typed resource sub-clients:
 * - `client.bookings`
 * - `client.availability`
 * - `client.eventTypes`
 * - `client.schedules`
 */

import {
  type QueClientConfig,
  type BookingDto,
  type CreateBookingInput,
  type AvailabilityQuery,
  type TimeSlot,
  type EventTypeDto,
  QueError,
  RateLimitError,
  UnauthorizedError,
  ForbiddenError,
  ConflictError,
  NotFoundError,
} from "./types";

export class QueClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly fetchImpl: typeof globalThis.fetch;
  private readonly timeoutMs: number;

  constructor(config: QueClientConfig) {
    if (!config.apiKey) {
      throw new UnauthorizedError("Invalid or missing API key");
    }
    this.apiKey = config.apiKey;
    this.baseUrl = (config.baseUrl ?? "https://api.que.app").replace(/\/$/, "");
    this.fetchImpl = config.fetch ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs = config.timeoutMs ?? 15000;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(options.headers as Record<string, string>),
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await this.fetchImpl(url, {
        ...options,
        headers,
        signal: controller.signal,
      });

      if (!res.ok) {
        await this.handleError(res);
      }

      if (res.status === 204) {
        return null as unknown as T;
      }

      return (await res.json()) as T;
    } finally {
      clearTimeout(timeout);
    }
  }

  private async handleError(res: Response): Promise<never> {
    let errorPayload: { message?: string; error?: string } = {};
    try {
      errorPayload = await res.json();
    } catch {
      /* fallback to status */
    }

    const message = errorPayload.message || errorPayload.error || res.statusText;

    if (res.status === 429) {
      const retryHeader = res.headers.get("retry-after");
      const retryAfter = retryHeader ? Number.parseInt(retryHeader, 10) || null : null;
      throw new RateLimitError(retryAfter);
    }

    if (res.status === 401) {
      throw new UnauthorizedError(message || "Invalid or missing API key");
    }

    if (res.status === 403) {
      throw new ForbiddenError(message || "Key lacks required scope(s)");
    }

    if (res.status === 404) {
      throw new NotFoundError(message || "Resource not found");
    }

    if (res.status === 409) {
      throw new ConflictError(message || "Resource already exists (duplicate)");
    }

    throw new QueError(message, res.status);
  }

  // ── Bookings Sub-client ──────────────────────────────────────────────────
  public readonly bookings = {
    list: (params?: { limit?: number; status?: string }): Promise<BookingDto[]> => {
      const query = new URLSearchParams();
      if (params?.limit) query.set("limit", String(params.limit));
      if (params?.status) query.set("status", params.status);
      const qs = query.toString() ? `?${query.toString()}` : "";
      return this.request<BookingDto[]>(`/api/v1/bookings${qs}`);
    },

    get: (id: string): Promise<BookingDto> => {
      return this.request<BookingDto>(`/api/v1/bookings/${id}`);
    },

    create: (data: CreateBookingInput): Promise<BookingDto> => {
      return this.request<BookingDto>("/api/v1/bookings", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },

    cancel: (id: string, reason?: string): Promise<BookingDto> => {
      return this.request<BookingDto>(`/api/v1/bookings/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
    },
  };

  // ── Availability Sub-client ──────────────────────────────────────────────
  public readonly availability = {
    getSlots: (query: AvailabilityQuery): Promise<TimeSlot[]> => {
      const params = new URLSearchParams({
        eventTypeId: query.eventTypeId,
        startDate: query.startDate,
        endDate: query.endDate,
      });
      if (query.timezone) params.set("timezone", query.timezone);
      return this.request<TimeSlot[]>(`/api/v1/availability?${params.toString()}`);
    },
  };

  // ── Event Types Sub-client ───────────────────────────────────────────────
  public readonly eventTypes = {
    list: (): Promise<EventTypeDto[]> => {
      return this.request<EventTypeDto[]>("/api/v1/event-types");
    },

    get: (id: string): Promise<EventTypeDto> => {
      return this.request<EventTypeDto>(`/api/v1/event-types/${id}`);
    },
  };
}

export function createQueClient(config: QueClientConfig): QueClient {
  return new QueClient(config);
}
