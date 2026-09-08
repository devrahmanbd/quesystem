/**
 * QUE Client SDK — Type Definitions & Error Hierarchy
 *
 * Zero-dependency types for the public API v1 endpoints:
 * - Bookings
 * - Availability
 * - Event Types
 * - Schedules
 * - Customers
 */

export interface QueClientConfig {
  apiKey: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetch?: typeof globalThis.fetch;
}

export class QueError extends Error {
  constructor(
    message: string,
    public status?: number,
    public code?: string,
  ) {
    super(message);
    this.name = "QueError";
  }
}

export class RateLimitError extends QueError {
  constructor(public retryAfter: number | null = null) {
    super(
      `Rate limit exceeded${retryAfter ? `. Retry after ${retryAfter}s` : ""}.`,
      429,
      "RATE_LIMIT_EXCEEDED",
    );
    this.name = "RateLimitError";
  }
}

export class UnauthorizedError extends QueError {
  constructor(message = "Invalid or missing API key") {
    super(message, 401, "UNAUTHORIZED");
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends QueError {
  constructor(message = "Key lacks required scope(s)") {
    super(message, 403, "FORBIDDEN");
    this.name = "ForbiddenError";
  }
}

export class ConflictError extends QueError {
  constructor(message = "Resource already exists (duplicate)") {
    super(message, 409, "CONFLICT");
    this.name = "ConflictError";
  }
}

export class NotFoundError extends QueError {
  constructor(message = "Resource not found") {
    super(message, 404, "NOT_FOUND");
    this.name = "NotFoundError";
  }
}

// API DTOs
export interface BookingDto {
  id: string;
  event_type_id: string;
  customer_name: string;
  customer_email: string;
  start_time: string;
  end_time: string;
  status: "confirmed" | "cancelled" | "pending" | "rescheduled";
  metadata?: Record<string, unknown>;
}

export interface CreateBookingInput {
  eventTypeId: string;
  customerName: string;
  customerEmail: string;
  startTime: string;
  endTime: string;
  customerPhone?: string;
  notes?: string;
  metadata?: Record<string, unknown>;
}

export interface TimeSlot {
  startTime: string;
  endTime: string;
  available: boolean;
}

export interface AvailabilityQuery {
  eventTypeId: string;
  startDate: string;
  endDate: string;
  timezone?: string;
}

export interface EventTypeDto {
  id: string;
  title: string;
  slug: string;
  duration_minutes: number;
  price_cents: number;
  currency: string;
  is_active: boolean;
}
