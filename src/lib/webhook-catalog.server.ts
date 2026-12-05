/**
 * QUE Webhook Event Catalog
 *
 * Publishes the full catalog of webhook events available in the QUE ecosystem.
 * Partners can subscribe to these events via their app's webhook_url.
 *
 * This catalog is the source of truth for:
 * - Phase 23: Webhook delivery engine (retry, dead letter, signatures)
 * - Phase 32: Partner event catalog publication
 */

// ── Types ──────────────────────────────────────────────────────────────────

export interface WebhookEventDefinition {
  /** Event name (e.g., "booking.created"). */
  event: string;
  /** Human-readable description. */
  description: string;
  /** When this event fires. */
  trigger: string;
  /** Payload schema (simplified). */
  payload: Record<string, string>;
  /** Available scopes needed to receive this event. */
  requiredScope: string;
  /** Retry policy for this event type. */
  retryPolicy: "standard" | "high-priority" | "best-effort";
}

// ── Event Catalog ──────────────────────────────────────────────────────────

export const WEBHOOK_EVENTS: WebhookEventDefinition[] = [
  // Booking events
  {
    event: "booking.created",
    description: "A new booking was successfully created",
    trigger: "Customer completes a booking through any channel (web, embed, API)",
    payload: {
      id: "string (UUID)",
      event_type_id: "string (UUID)",
      customer_id: "string (UUID)",
      start_time: "string (ISO 8601)",
      end_time: "string (ISO 8601)",
      status: "string (confirmed | pending | cancelled)",
      timezone: "string (IANA)",
      metadata: "object (arbitrary key-value pairs)",
      created_at: "string (ISO 8601)",
    },
    requiredScope: "bookings:read",
    retryPolicy: "high-priority",
  },
  {
    event: "booking.updated",
    description: "An existing booking was modified (time change, details update)",
    trigger: "Booking time is rescheduled or booking details are changed",
    payload: {
      id: "string (UUID)",
      event_type_id: "string (UUID)",
      customer_id: "string (UUID)",
      start_time: "string (ISO 8601)",
      end_time: "string (ISO 8601)",
      status: "string",
      changes: "object (fields that were modified)",
      updated_at: "string (ISO 8601)",
    },
    requiredScope: "bookings:read",
    retryPolicy: "standard",
  },
  {
    event: "booking.cancelled",
    description: "A booking was cancelled by customer or organizer",
    trigger: "Booking is cancelled via cancellation link or admin action",
    payload: {
      id: "string (UUID)",
      event_type_id: "string (UUID)",
      customer_id: "string (UUID)",
      start_time: "string (ISO 8601)",
      end_time: "string (ISO 8601)",
      status: "string (cancelled)",
      cancelled_by: "string (customer | organizer | system)",
      cancellation_reason: "string | null",
      cancelled_at: "string (ISO 8601)",
    },
    requiredScope: "bookings:read",
    retryPolicy: "standard",
  },
  {
    event: "booking.completed",
    description: "A booking's scheduled time has passed",
    trigger: "Booking end_time has elapsed (fired after event concludes)",
    payload: {
      id: "string (UUID)",
      event_type_id: "string (UUID)",
      customer_id: "string (UUID)",
      start_time: "string (ISO 8601)",
      end_time: "string (ISO 8601)",
      status: "string (completed)",
      completed_at: "string (ISO 8601)",
    },
    requiredScope: "bookings:read",
    retryPolicy: "best-effort",
  },
  // Customer events
  {
    event: "customer.created",
    description: "A new customer record was created",
    trigger: "First-time booker creates an account or books without an account",
    payload: {
      id: "string (UUID)",
      name: "string",
      email: "string (may be masked for privacy)",
      phone: "string | null (may be masked)",
      timezone: "string (IANA)",
      created_at: "string (ISO 8601)",
    },
    requiredScope: "customers:read",
    retryPolicy: "standard",
  },
  {
    event: "customer.updated",
    description: "Customer profile was updated",
    trigger: "Customer changes their name, email, phone, or preferences",
    payload: {
      id: "string (UUID)",
      name: "string",
      email: "string (may be masked)",
      phone: "string | null (may be masked)",
      changes: "object (fields that were modified)",
      updated_at: "string (ISO 8601)",
    },
    requiredScope: "customers:read",
    retryPolicy: "standard",
  },
  // Event type events
  {
    event: "event_type.created",
    description: "A new event type was created",
    trigger: "Organizer creates a new meeting/event type",
    payload: {
      id: "string (UUID)",
      title: "string",
      slug: "string",
      duration: "number (minutes)",
      is_active: "boolean",
      created_at: "string (ISO 8601)",
    },
    requiredScope: "event_types:read",
    retryPolicy: "standard",
  },
  {
    event: "event_type.updated",
    description: "An event type was modified",
    trigger: "Event type settings are changed (duration, availability, etc.)",
    payload: {
      id: "string (UUID)",
      title: "string",
      slug: "string",
      changes: "object (fields that were modified)",
      updated_at: "string (ISO 8601)",
    },
    requiredScope: "event_types:read",
    retryPolicy: "standard",
  },
  {
    event: "event_type.deleted",
    description: "An event type was deleted or deactivated",
    trigger: "Organizer deletes or deactivates an event type",
    payload: {
      id: "string (UUID)",
      title: "string",
      slug: "string",
      deleted_at: "string (ISO 8601)",
    },
    requiredScope: "event_types:read",
    retryPolicy: "standard",
  },
  // Schedule events
  {
    event: "schedule.updated",
    description: "A schedule/availability was modified",
    trigger: "Working hours, exceptions, or time-off are changed",
    payload: {
      id: "string (UUID)",
      schedule_type: "string (weekly | override | time_off)",
      changes: "object (fields that were modified)",
      updated_at: "string (ISO 8601)",
    },
    requiredScope: "schedules:read",
    retryPolicy: "standard",
  },
  // Availability events
  {
    event: "availability.changed",
    description: "Available slots changed (due to schedule update or booking)",
    trigger: "Any change to the availability calendar",
    payload: {
      date: "string (ISO 8601 date)",
      event_type_id: "string (UUID)",
      available_slots: "array (ISO 8601 datetime strings)",
      changed_at: "string (ISO 8601)",
    },
    requiredScope: "availability:read",
    retryPolicy: "best-effort",
  },
  // Webhook management events
  {
    event: "webhook.delivery_failed",
    description: "A webhook delivery failed after all retries",
    trigger: "Webhook endpoint returns errors beyond retry threshold",
    payload: {
      webhook_subscription_id: "string (UUID)",
      event: "string (the event that failed to deliver)",
      attempt_count: "number",
      last_error: "string",
      failed_at: "string (ISO 8601)",
    },
    requiredScope: "webhooks:manage",
    retryPolicy: "best-effort",
  },
  // Payment events
  {
    event: "payment.completed",
    description: "A payment was successfully processed",
    trigger: "Booking payment succeeds via Stripe or other provider",
    payload: {
      booking_id: "string (UUID)",
      payment_id: "string (provider reference)",
      amount: "number (in cents)",
      currency: "string (ISO 4217)",
      status: "string (succeeded)",
      completed_at: "string (ISO 8601)",
    },
    requiredScope: "bookings:read",
    retryPolicy: "high-priority",
  },
  {
    event: "payment.failed",
    description: "A payment attempt failed",
    trigger: "Payment declined, card error, or provider failure",
    payload: {
      booking_id: "string (UUID)",
      payment_id: "string (provider reference)",
      amount: "number (in cents)",
      currency: "string (ISO 4217)",
      error_code: "string",
      error_message: "string",
      failed_at: "string (ISO 8601)",
    },
    requiredScope: "bookings:read",
    retryPolicy: "high-priority",
  },
  // Integration events
  {
    event: "integration.connected",
    description: "A calendar or video integration was connected",
    trigger: "User connects Google Calendar, Outlook, Zoom, etc.",
    payload: {
      integration_type: "string (google_calendar | outlook | zoom | teams)",
      connected_at: "string (ISO 8601)",
    },
    requiredScope: "integrations:read",
    retryPolicy: "standard",
  },
  {
    event: "integration.disconnected",
    description: "A calendar or video integration was disconnected",
    trigger: "User disconnects or revokes an integration",
    payload: {
      integration_type: "string",
      reason: "string (user_revoked | token_expired | error)",
      disconnected_at: "string (ISO 8601)",
    },
    requiredScope: "integrations:read",
    retryPolicy: "standard",
  },
  // Embed events
  {
    event: "embed.booking_created",
    description: "A booking was created through an embedded widget",
    trigger: "Customer books via QUE embed on partner's website",
    payload: {
      booking_id: "string (UUID)",
      embed_origin: "string (origin URL where embed is hosted)",
      event_type_id: "string (UUID)",
      customer_id: "string (UUID)",
      created_at: "string (ISO 8601)",
    },
    requiredScope: "embed:read",
    retryPolicy: "standard",
  },
  // Domain events
  {
    event: "domain.verified",
    description: "A custom domain was verified and activated",
    trigger: "DNS records confirmed and SSL certificate issued",
    payload: {
      domain: "string",
      tenant_id: "string (UUID)",
      verified_at: "string (ISO 8601)",
    },
    requiredScope: "domains:read",
    retryPolicy: "standard",
  },
  {
    event: "domain.revoked",
    description: "A custom domain was revoked or removed",
    trigger: "Domain record deleted or DNS verification fails",
    payload: {
      domain: "string",
      tenant_id: "string (UUID)",
      revoked_at: "string (ISO 8601)",
    },
    requiredScope: "domains:read",
    retryPolicy: "standard",
  },
];

// ── Catalog Functions ──────────────────────────────────────────────────────

/** Get the full event catalog. */
export function getWebhookEventCatalog(): WebhookEventDefinition[] {
  return WEBHOOK_EVENTS;
}

/** Get a specific event definition by name. */
export function getWebhookEvent(event: string): WebhookEventDefinition | undefined {
  return WEBHOOK_EVENTS.find((e) => e.event === event);
}

/** Get events filtered by scope. */
export function getWebhookEventsByScope(scope: string): WebhookEventDefinition[] {
  return WEBHOOK_EVENTS.filter(
    (e) => e.requiredScope === scope || e.requiredScope === "bookings:read",
  );
}

/** Get all event names. */
export function getWebhookEventNames(): string[] {
  return WEBHOOK_EVENTS.map((e) => e.event);
}

/** Check if an event name is valid. */
export function isValidWebhookEvent(event: string): boolean {
  return WEBHOOK_EVENTS.some((e) => e.event === event);
}

/** Get the catalog as a public API response shape. */
export function getWebhookCatalogResponse(): {
  version: string;
  total_events: number;
  categories: Record<string, WebhookEventDefinition[]>;
} {
  const categories: Record<string, WebhookEventDefinition[]> = {};
  for (const event of WEBHOOK_EVENTS) {
    const category = event.event.split(".")[0];
    if (!categories[category]) categories[category] = [];
    categories[category].push(event);
  }

  return {
    version: "1.0.0",
    total_events: WEBHOOK_EVENTS.length,
    categories,
  };
}
