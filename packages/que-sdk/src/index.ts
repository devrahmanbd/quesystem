/**
 * @que/sdk — Official QUE API v1 TypeScript Client
 *
 * Main entry point. Exports the typed client, error types,
 * and webhook verification utilities.
 */

export {
  QueClient,
  createClient,
  type QueClientOptions,
  type Booking,
  type BookingStatus,
  type EventType,
  type Customer,
  type WebhookSubscription,
  type PaginationMeta,
  type ApiSuccess,
  QueApiError,
  RateLimitError,
  UnauthorizedError,
  ForbiddenError,
  ConflictError,
} from "./client";

export {
  verifyWebhookSignature,
  assertWebhookSignature,
  parseWebhookEvent,
  type WebhookVerifyOptions,
  type WebhookVerifyResult,
} from "./webhook";

export {
  renderQueEmbed,
  buildSdkUrl,
  type QueEmbedOptions,
  type EmbedMode,
} from "./embed";
