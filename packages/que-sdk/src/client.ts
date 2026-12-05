/**
 * @que/sdk — Official QUE API v1 TypeScript Client
 *
 * Typed client for the QUE Public API v1 with:
 * - Per-scope typed methods
 * - Automatic 429 retry with Retry-After respect
 * - Explicit error types
 * - Node and browser compatible
 */

// --- Error Types ---

export class QueApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly body?: unknown,
  ) {
    super(message);
    this.name = "QueApiError";
  }
}

export class RateLimitError extends QueApiError {
  public readonly retryAfter: number | null;

  constructor(retryAfter: number | null, body?: unknown) {
    super(
      `Rate limit exceeded${retryAfter ? `. Retry after ${retryAfter}s` : ""}.`,
      429,
      "RATE_LIMITED",
      body,
    );
    this.name = "RateLimitError";
    this.retryAfter = retryAfter;
  }
}

export class UnauthorizedError extends QueApiError {
  constructor(message = "Invalid or missing API key", body?: unknown) {
    super(message, 401, "UNAUTHORIZED", body);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends QueApiError {
  constructor(message = "Key lacks required scope(s)", body?: unknown) {
    super(message, 403, "FORBIDDEN", body);
    this.name = "ForbiddenError";
  }
}

export class ConflictError extends QueApiError {
  constructor(message = "Resource already exists (duplicate)", body?: unknown) {
    super(message, 409, "CONFLICT", body);
    this.name = "ConflictError";
  }
}

// --- Types ---

export type BookingStatus =
  "confirmed" | "cancelled" | "rescheduled" | "pending" | "completed" | "no_show";

export interface Booking {
  id: string;
  service_id: string;
  staff_id: string | null;
  start_time: string;
  duration_min: number;
  status: BookingStatus;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  notes: string | null;
  source: string | null;
  created_at: string;
}

export interface EventType {
  id: string;
  name: string;
  slug: string;
  duration_min: number;
  description: string | null;
  booking_window_days: number;
  buffer_before_min: number;
  buffer_after_min: number;
  is_active: boolean;
  created_at: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  notes: string | null;
  created_at: string;
}

export interface WebhookSubscription {
  id: string;
  url: string;
  secret: string | null;
  headers: Record<string, string>;
  kind: string;
  events: string[];
  enabled: boolean;
  created_at: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccess<T> {
  data: T;
  pagination?: PaginationMeta;
}

// --- Options ---

export interface QueClientOptions {
  apiKey: string;
  baseUrl?: string;
  /** Max retries on 429. Default: 3 */
  maxRetries?: number;
  /** Custom fetch implementation (for testing/browser polyfill) */
  fetchFn?: typeof fetch;
}

// --- Helper ---

function buildError(status: number, body: unknown): QueApiError {
  const errorBody = body as { error?: { code?: string; message?: string } } | null;
  const code = errorBody?.error?.code;
  const message = errorBody?.error?.message ?? `HTTP ${status}`;

  switch (status) {
    case 429:
      return new RateLimitError(null, body);
    case 401:
      return new UnauthorizedError(message, body);
    case 403:
      return new ForbiddenError(message, body);
    case 409:
      return new ConflictError(message, body);
    default:
      return new QueApiError(message, status, code, body);
  }
}

// --- Client ---

export class QueClient {
  private apiKey: string;
  private baseUrl: string;
  private maxRetries: number;
  private fetchFn: typeof fetch;

  constructor(options: QueClientOptions) {
    this.apiKey = options.apiKey;
    this.baseUrl = (options.baseUrl ?? "https://que.qubickle.com/api/v1").replace(/\/+$/, "");
    this.maxRetries = options.maxRetries ?? 3;
    this.fetchFn = options.fetchFn ?? globalThis.fetch;
  }

  // --- Internal request ---

  private async request<T>(
    method: "GET" | "POST" | "PATCH",
    path: string,
    body?: unknown,
    params?: Record<string, string | number | boolean | undefined>,
  ): Promise<ApiSuccess<T>> {
    let url = `${this.baseUrl}${path}`;

    // Build query string
    if (params) {
      const searchParams = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined) searchParams.set(key, String(value));
      }
      const qs = searchParams.toString();
      if (qs) url += `?${qs}`;
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    };

    const init: RequestInit = { method, headers };
    if (body !== undefined) init.body = JSON.stringify(body);

    const lastError: QueApiError | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const response = await this.fetchFn(url, init);

      if (response.status === 429 && attempt < this.maxRetries) {
        // Parse Retry-After header
        const retryAfter = response.headers.get("Retry-After");
        const delaySec = retryAfter ? parseInt(retryAfter, 10) : Math.pow(2, attempt + 1);
        await new Promise((resolve) => setTimeout(resolve, delaySec * 1000));
        continue;
      }

      if (response.status >= 200 && response.status < 300) {
        const json = (await response.json()) as ApiSuccess<T>;
        return json;
      }

      // Non-retryable error
      const errorBody = await response
        .json()
        .catch(() => ({ error: { message: `HTTP ${response.status}` } }));
      throw buildError(response.status, errorBody);
    }

    // Exhausted all retries
    throw lastError ?? new RateLimitError(null);
  }

  // --- Bookings ---

  async listBookings(params?: {
    status?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }): Promise<ApiSuccess<Booking[]>> {
    return this.request<Booking[]>(
      "GET",
      "/bookings",
      undefined,
      params as Record<string, string | number | boolean | undefined>,
    );
  }

  async getBooking(id: string): Promise<ApiSuccess<Booking>> {
    return this.request<Booking>("GET", `/bookings/${id}`);
  }

  async createBooking(input: {
    service_id: string;
    staff_id?: string;
    start_time: string;
    duration_min: number;
    customer_name: string;
    customer_email: string;
    customer_phone?: string;
    notes?: string;
  }): Promise<ApiSuccess<Booking>> {
    return this.request<Booking>("POST", "/bookings", input);
  }

  async updateBooking(
    id: string,
    input: { status?: string; new_start_time?: string },
  ): Promise<ApiSuccess<Booking>> {
    return this.request<Booking>("PATCH", `/bookings/${id}`, input);
  }

  async cancelBooking(id: string): Promise<ApiSuccess<Booking>> {
    return this.updateBooking(id, { status: "cancelled" });
  }

  async confirmBooking(id: string): Promise<ApiSuccess<Booking>> {
    return this.updateBooking(id, { status: "confirmed" });
  }

  async rescheduleBooking(id: string, newStartTime: string): Promise<ApiSuccess<Booking>> {
    return this.updateBooking(id, { new_start_time: newStartTime });
  }

  // --- Event Types ---

  async listEventTypes(): Promise<ApiSuccess<EventType[]>> {
    return this.request<EventType[]>("GET", "/event-types");
  }

  async createEventType(input: {
    name: string;
    slug: string;
    duration_min: number;
    description?: string;
    booking_window_days?: number;
    buffer_before_min?: number;
    buffer_after_min?: number;
  }): Promise<ApiSuccess<EventType>> {
    return this.request<EventType>("POST", "/event-types", input);
  }

  // --- Availability ---

  async getAvailability(params: {
    date: string;
    service_id?: string;
    staff_id?: string;
  }): Promise<ApiSuccess<unknown>> {
    return this.request<unknown>(
      "GET",
      "/availability",
      undefined,
      params as Record<string, string | number | boolean | undefined>,
    );
  }

  // --- Customers ---

  async listCustomers(params?: {
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<ApiSuccess<Customer[]>> {
    return this.request<Customer[]>(
      "GET",
      "/customers",
      undefined,
      params as Record<string, string | number | boolean | undefined>,
    );
  }

  async createCustomer(input: {
    name: string;
    email: string;
    phone?: string;
    notes?: string;
  }): Promise<ApiSuccess<Customer>> {
    return this.request<Customer>("POST", "/customers", input);
  }

  // --- Webhooks ---

  async listWebhooks(): Promise<ApiSuccess<WebhookSubscription[]>> {
    return this.request<WebhookSubscription[]>("GET", "/webhooks");
  }

  async createWebhook(input: {
    url: string;
    secret?: string;
    kind?: string;
    events: string[];
  }): Promise<ApiSuccess<WebhookSubscription>> {
    return this.request<WebhookSubscription>("POST", "/webhooks", input);
  }
}

// --- Default export ---

export function createClient(options: QueClientOptions): QueClient {
  return new QueClient(options);
}
