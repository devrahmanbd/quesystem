/**
 * QUE MCP Server — Tool Registry
 *
 * Defines all MCP tools mirroring the cal.com surface.
 * Each tool has: name, description, JSON Schema, required scopes, rate limit tier, handler.
 */

import type { ApiKeyInfo } from "./auth.js";

// --- Types ---

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  requiredScopes: string[];
  rateLimitTier: "standard" | "burst" | "heavy";
  handler: (
    input: Record<string, unknown>,
    keyInfo: ApiKeyInfo,
    apiUrl: string,
  ) => Promise<unknown>;
}

// --- Rate Limits (per tool, per minute) ---

export const RATE_LIMITS: Record<string, number> = {
  standard: 60, // Most tools
  burst: 120, // Read-heavy tools
  heavy: 20, // Write tools
};

// --- Helper: call API v1 ---

async function callApiV1(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  keyInfo: ApiKeyInfo,
  apiUrl: string,
  body?: unknown,
  params?: Record<string, string>,
): Promise<unknown> {
  let url = `${apiUrl}/api/v1${path}`;

  if (params) {
    const qs = new URLSearchParams(params).toString();
    if (qs) url += `?${qs}`;
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${keyInfo.apiKey}`,
    "Content-Type": "application/json",
    "X-MCP-Source": "que-mcp-server",
  };

  const init: RequestInit = { method, headers };
  if (body !== undefined) init.body = JSON.stringify(body);

  const response = await fetch(url, init);

  if (response.status >= 200 && response.status < 300) {
    return await response.json();
  }

  const errorBody = await response
    .json()
    .catch(() => ({ error: { message: `HTTP ${response.status}` } }));
  throw new McpToolError(response.status, errorBody);
}

export class McpToolError extends Error {
  constructor(
    public readonly httpStatus: number,
    public readonly body: unknown,
  ) {
    super(body ? JSON.stringify(body) : `HTTP ${httpStatus}`);
    this.name = "McpToolError";
  }
}

// --- Tool Definitions ---

export const TOOLS: McpToolDefinition[] = [
  // Profile
  {
    name: "get_me",
    description: "Get the authenticated user's profile and company context.",
    inputSchema: { type: "object", properties: {}, required: [] },
    requiredScopes: [],
    rateLimitTier: "burst",
    handler: (_input, keyInfo, apiUrl) => callApiV1("GET", "/me", keyInfo, apiUrl),
  },
  {
    name: "update_me",
    description: "Update the authenticated user's profile (name, timezone, etc.).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        timezone: { type: "string" },
        locale: { type: "string" },
      },
      required: [],
    },
    requiredScopes: [],
    rateLimitTier: "standard",
    handler: (input, keyInfo, apiUrl) => callApiV1("PATCH", "/me", keyInfo, apiUrl, input),
  },

  // Event Types
  {
    name: "list_event_types",
    description: "List all event types (services) for the company.",
    inputSchema: {
      type: "object",
      properties: {
        active_only: { type: "boolean" },
        page: { type: "integer" },
        limit: { type: "integer" },
      },
      required: [],
    },
    requiredScopes: ["event_types:read"],
    rateLimitTier: "burst",
    handler: (input, keyInfo, apiUrl) => {
      const params: Record<string, string> = {};
      if (input.active_only) params.active = "true";
      if (input.page) params.page = String(input.page);
      if (input.limit) params.limit = String(input.limit);
      return callApiV1(
        "GET",
        "/event-types",
        keyInfo,
        apiUrl,
        undefined,
        Object.keys(params).length > 0 ? params : undefined,
      );
    },
  },
  {
    name: "create_event_type",
    description: "Create a new event type (service).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Event type name" },
        slug: { type: "string", description: "URL-friendly slug" },
        duration_min: { type: "integer", description: "Duration in minutes" },
        description: { type: "string" },
        booking_window_days: { type: "integer" },
        buffer_before_min: { type: "integer" },
        buffer_after_min: { type: "integer" },
      },
      required: ["name", "slug", "duration_min"],
    },
    requiredScopes: ["event_types:write"],
    rateLimitTier: "heavy",
    handler: (input, keyInfo, apiUrl) => callApiV1("POST", "/event-types", keyInfo, apiUrl, input),
  },
  {
    name: "update_event_type",
    description: "Update an existing event type.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Event type UUID" },
        name: { type: "string" },
        slug: { type: "string" },
        duration_min: { type: "integer" },
        description: { type: "string" },
        is_active: { type: "boolean" },
      },
      required: ["id"],
    },
    requiredScopes: ["event_types:write"],
    rateLimitTier: "heavy",
    handler: (input, keyInfo, apiUrl) => {
      const { id, ...rest } = input;
      return callApiV1("PATCH", `/event-types/${id}`, keyInfo, apiUrl, rest);
    },
  },
  {
    name: "delete_event_type",
    description: "Delete (deactivate) an event type.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Event type UUID" },
      },
      required: ["id"],
    },
    requiredScopes: ["event_types:write"],
    rateLimitTier: "heavy",
    handler: (input, keyInfo, apiUrl) =>
      callApiV1("DELETE", `/event-types/${input.id}`, keyInfo, apiUrl),
  },

  // Bookings
  {
    name: "list_bookings",
    description: "List bookings with optional filters (status, date range, pagination).",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", description: "Filter by status" },
        from: { type: "string", description: "Start date (ISO 8601)" },
        to: { type: "string", description: "End date (ISO 8601)" },
        page: { type: "integer" },
        limit: { type: "integer" },
      },
      required: [],
    },
    requiredScopes: ["bookings:read"],
    rateLimitTier: "burst",
    handler: (input, keyInfo, apiUrl) => {
      const params: Record<string, string> = {};
      if (input.status) params.status = String(input.status);
      if (input.from) params.from = String(input.from);
      if (input.to) params.to = String(input.to);
      if (input.page) params.page = String(input.page);
      if (input.limit) params.limit = String(input.limit);
      return callApiV1(
        "GET",
        "/bookings",
        keyInfo,
        apiUrl,
        undefined,
        Object.keys(params).length > 0 ? params : undefined,
      );
    },
  },
  {
    name: "get_booking",
    description: "Get a single booking by ID.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Booking UUID" },
      },
      required: ["id"],
    },
    requiredScopes: ["bookings:read"],
    rateLimitTier: "burst",
    handler: (input, keyInfo, apiUrl) => callApiV1("GET", `/bookings/${input.id}`, keyInfo, apiUrl),
  },
  {
    name: "create_booking",
    description: "Create a new booking for a service.",
    inputSchema: {
      type: "object",
      properties: {
        service_id: { type: "string", description: "Service/event type UUID" },
        staff_id: { type: "string" },
        start_time: { type: "string", description: "ISO 8601 datetime" },
        duration_min: { type: "integer" },
        customer_name: { type: "string" },
        customer_email: { type: "string" },
        customer_phone: { type: "string" },
        notes: { type: "string" },
      },
      required: ["service_id", "start_time", "duration_min", "customer_name", "customer_email"],
    },
    requiredScopes: ["bookings:write"],
    rateLimitTier: "heavy",
    handler: (input, keyInfo, apiUrl) => callApiV1("POST", "/bookings", keyInfo, apiUrl, input),
  },
  {
    name: "update_booking",
    description: "Update a booking (status change, reschedule, etc.).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Booking UUID" },
        status: { type: "string", description: "New status" },
        new_start_time: { type: "string", description: "New start time (ISO 8601)" },
      },
      required: ["id"],
    },
    requiredScopes: ["bookings:write"],
    rateLimitTier: "heavy",
    handler: (input, keyInfo, apiUrl) => {
      const { id, ...rest } = input;
      return callApiV1("PATCH", `/bookings/${id}`, keyInfo, apiUrl, rest);
    },
  },
  {
    name: "cancel_booking",
    description: "Cancel a booking (sets status to cancelled).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Booking UUID" },
        reason: { type: "string" },
      },
      required: ["id"],
    },
    requiredScopes: ["bookings:write"],
    rateLimitTier: "heavy",
    handler: (input, keyInfo, apiUrl) =>
      callApiV1("PATCH", `/bookings/${input.id}`, keyInfo, apiUrl, { status: "cancelled" }),
  },
  {
    name: "confirm_booking",
    description: "Confirm a pending booking.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Booking UUID" },
      },
      required: ["id"],
    },
    requiredScopes: ["bookings:write"],
    rateLimitTier: "heavy",
    handler: (input, keyInfo, apiUrl) =>
      callApiV1("PATCH", `/bookings/${input.id}`, keyInfo, apiUrl, { status: "confirmed" }),
  },
  {
    name: "reschedule_booking",
    description: "Reschedule a booking to a new time.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Booking UUID" },
        new_start_time: { type: "string", description: "New start time (ISO 8601)" },
      },
      required: ["id", "new_start_time"],
    },
    requiredScopes: ["bookings:write"],
    rateLimitTier: "heavy",
    handler: (input, keyInfo, apiUrl) => {
      const { id, new_start_time } = input;
      return callApiV1("PATCH", `/bookings/${id}`, keyInfo, apiUrl, { new_start_time });
    },
  },

  // Schedules
  {
    name: "list_schedules",
    description: "List all schedules for the company.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "integer" },
        limit: { type: "integer" },
      },
      required: [],
    },
    requiredScopes: ["schedules:read"],
    rateLimitTier: "burst",
    handler: (input, keyInfo, apiUrl) => {
      const params: Record<string, string> = {};
      if (input.page) params.page = String(input.page);
      if (input.limit) params.limit = String(input.limit);
      return callApiV1(
        "GET",
        "/schedules",
        keyInfo,
        apiUrl,
        undefined,
        Object.keys(params).length > 0 ? params : undefined,
      );
    },
  },
  {
    name: "create_schedule",
    description: "Create a new schedule.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        timezone: { type: "string" },
        working_hours: {
          type: "array",
          items: {
            type: "object",
            properties: {
              day: { type: "integer" },
              start: { type: "string" },
              end: { type: "string" },
            },
          },
        },
      },
      required: ["name", "timezone"],
    },
    requiredScopes: ["schedules:write"],
    rateLimitTier: "heavy",
    handler: (input, keyInfo, apiUrl) => callApiV1("POST", "/schedules", keyInfo, apiUrl, input),
  },
  {
    name: "update_schedule",
    description: "Update an existing schedule.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Schedule UUID" },
        name: { type: "string" },
        timezone: { type: "string" },
        working_hours: { type: "array" },
        is_active: { type: "boolean" },
      },
      required: ["id"],
    },
    requiredScopes: ["schedules:write"],
    rateLimitTier: "heavy",
    handler: (input, keyInfo, apiUrl) => {
      const { id, ...rest } = input;
      return callApiV1("PATCH", `/schedules/${id}`, keyInfo, apiUrl, rest);
    },
  },

  // Availability
  {
    name: "get_availability",
    description: "Get available time slots for a given date and service.",
    inputSchema: {
      type: "object",
      properties: {
        date: { type: "string", description: "Date in YYYY-MM-DD format" },
        service_id: { type: "string" },
        staff_id: { type: "string" },
      },
      required: ["date"],
    },
    requiredScopes: ["availability:read"],
    rateLimitTier: "burst",
    handler: (input, keyInfo, apiUrl) => {
      const params: Record<string, string> = { date: String(input.date) };
      if (input.service_id) params.service_id = String(input.service_id);
      if (input.staff_id) params.staff_id = String(input.staff_id);
      return callApiV1("GET", "/availability", keyInfo, apiUrl, undefined, params);
    },
  },

  // Customers
  {
    name: "list_customers",
    description: "List customers with optional search.",
    inputSchema: {
      type: "object",
      properties: {
        search: { type: "string", description: "Search by name or email" },
        page: { type: "integer" },
        limit: { type: "integer" },
      },
      required: [],
    },
    requiredScopes: ["customers:read"],
    rateLimitTier: "burst",
    handler: (input, keyInfo, apiUrl) => {
      const params: Record<string, string> = {};
      if (input.search) params.search = String(input.search);
      if (input.page) params.page = String(input.page);
      if (input.limit) params.limit = String(input.limit);
      return callApiV1(
        "GET",
        "/customers",
        keyInfo,
        apiUrl,
        undefined,
        Object.keys(params).length > 0 ? params : undefined,
      );
    },
  },
  {
    name: "create_customer",
    description: "Create a new customer.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        notes: { type: "string" },
      },
      required: ["name", "email"],
    },
    requiredScopes: ["customers:write"],
    rateLimitTier: "heavy",
    handler: (input, keyInfo, apiUrl) => callApiV1("POST", "/customers", keyInfo, apiUrl, input),
  },
];

/**
 * Find a tool by name.
 */
export function findTool(name: string): McpToolDefinition | undefined {
  return TOOLS.find((t) => t.name === name);
}

/**
 * Get all tool names.
 */
export function getToolNames(): string[] {
  return TOOLS.map((t) => t.name);
}
