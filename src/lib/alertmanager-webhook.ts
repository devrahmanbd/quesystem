/**
 * ALERTMANAGER_WEBHOOK_CONTRACT_VERSION "12.0.0"
 *
 * Contract for the alertmanager webhook receiver
 * (`src/routes/api/public/webhook.alertmanager.ts`, R12):
 *
 *   1. ALERTMANAGER_WEBHOOK_HEADER — the single sanctioned signature header
 *      (`X-Alertmanager-Secret`). No other header is ever consulted.
 *   2. ALERTMANAGER_WEBHOOK_SECRET — configured from ALERTMANAGER_WEBHOOK_SECRET
 *      in the fleet env. When empty or unset the receiver is fail-closed:
 *      every request is refused with 401 and nothing is logged beyond that.
 *   3. ACCEPTED_PAYLOAD_SHAPE — `alerts` (non-empty array, capped at 200),
 *      optional `groupLabels`; each alert may carry status, labels,
 *      annotations. Everything else is rejected 403 with a typed reason.
 *   4. SIGNATURE_GATE — constant-time comparison of the header value against
 *      the secret; any mismatch (including length mismatch) is 403.
 *   5. REDACTION — annotations whose key mentions email/secret or whose
 *      value matches the email shape gate are replaced with
 *      `[<key>-redacted]` before anything is logged or summarized.
 *   6. NO_EGRESS — the receiver is a sink; it never dispatches, forwards,
 *      or notifies anything. Alertmanager is the notifier; QUE is the record.
 *
 * The closed metric pair `que_alertmanager_webhooks_total` /
 * `que_alertmanager_webhook_rejections_total` belongs to
 * OBSERVABILITY_METRIC_NAMES and is counted by the receiver on acceptance /
 * refusal.
 */

export const ALERTMANAGER_WEBHOOK_CONTRACT_VERSION = "12.0.0" as const;

export const ALERTMANAGER_WEBHOOK_HEADER = "X-Alertmanager-Secret" as const;

export const ALERTMANAGER_WEBHOOK_MAX_ALERTS = 200 as const;

export const ALERTMANAGER_WEBHOOK_SECRET: string =
  typeof process !== "undefined" ? (process.env.ALERTMANAGER_WEBHOOK_SECRET ?? "").trim() : "";

/** Fail-closed: the receiver refuses everything until a secret is set. */
export function isWebhookSecretConfigured(): boolean {
  return ALERTMANAGER_WEBHOOK_SECRET.length > 0;
}

/** The two sanctioned status values; anything else is classified `unknown`. */
export const WEBHOOK_ALERT_STATUSES = ["firing", "resolved"] as const;
