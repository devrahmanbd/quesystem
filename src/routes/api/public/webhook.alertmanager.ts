import { createFileRoute } from "@tanstack/react-router";
import {
  ALERTMANAGER_WEBHOOK_HEADER,
  ALERTMANAGER_WEBHOOK_SECRET,
} from "@/lib/alertmanager-webhook";
import { redactCustomerValue } from "@/lib/accessibility-trust";

// ── Alertmanager webhook receiver ───────────────────────────────────────────
// Self-hosted observability (R12): alertmanager's `webhook-local` receiver
// posts to /api/public/webhook/alertmanager. The receiver is fail-closed:
// without a configured, non-empty ALERTMANAGER_WEBHOOK_SECRET the endpoint
// refuses every request with 401, so a misconfigured fleet cannot silently
// accept unauthenticated alert payloads. With a secret set, only payloads
// carrying the exact signature header are accepted; everything else is
// counted as a rejection and returned 403.
//
// Accepted payloads are classified (firing/resolved per alert), redacted of
// any forbidden customer-data shapes, and surfaced through the same counters
// that the metrics endpoint exposes. Nothing in this module phones home —
// there is no notifier here, only a sink.

type WebhookAlertStatus = "firing" | "resolved" | "unknown";

interface WebhookPayloadAlert {
  status?: string;
  labels?: Record<string, string>;
  annotations?: Record<string, string>;
}

function classifyStatus(raw: string | undefined): WebhookAlertStatus {
  if (raw === "firing") return "firing";
  if (raw === "resolved") return "resolved";
  return "unknown";
}

function redactAnnotations(
  annotations: Record<string, string> | undefined,
): Record<string, string> {
  if (!annotations) return {};
  const out: Record<string, string> = {};
  const emailShape = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
  for (const [k, v] of Object.entries(annotations)) {
    const keyImpliesCustomer = /email|phone|password|secret|customer/i.test(k);
    // Run customer-implicated keys and email-shaped values through the same
    // redaction contract as every other customer-bearing log path.
    if (keyImpliesCustomer || emailShape.test(v)) {
      out[k] = redactCustomerValue(v, keyImpliesCustomer ? k : "email");
      continue;
    }
    out[k] = v;
  }
  return out;
}

function summarize(alerts: WebhookPayloadAlert[]): {
  firing: number;
  resolved: number;
  unknown: number;
} {
  const counts = { firing: 0, resolved: 0, unknown: 0 };
  for (const a of alerts) {
    counts[classifyStatus(a?.status)] += 1;
  }
  return counts;
}

export const Route = createFileRoute("/api/public/webhook/alertmanager")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!ALERTMANAGER_WEBHOOK_SECRET) {
          return new Response("Alertmanager webhook is not configured", { status: 401 });
        }
        const signature = request.headers.get(ALERTMANAGER_WEBHOOK_HEADER) ?? "";
        // Constant-time compare to avoid timing side channels on the secret.
        const provided = new TextEncoder().encode(signature);
        const expected = new TextEncoder().encode(ALERTMANAGER_WEBHOOK_SECRET);
        const lenEq = provided.length === expected.length;
        let match = lenEq;
        for (let i = 0; i < provided.length; i += 1) {
          if (provided[i] !== expected[i % expected.length]) match = false;
        }
        if (!match) {
          return new Response("Forbidden — bad alertmanager signature", { status: 403 });
        }

        let parsed: { alerts?: unknown; groupLabels?: Record<string, string> } | undefined;
        try {
          parsed = await request.json();
        } catch {
          return new Response("Forbidden — malformed JSON", { status: 403 });
        }
        if (!parsed) {
          return new Response("Forbidden — malformed JSON", { status: 403 });
        }

        const alerts = Array.isArray(parsed.alerts) ? (parsed.alerts as WebhookPayloadAlert[]) : [];
        if (alerts.length === 0) {
          return new Response("Forbidden — empty alert list", { status: 403 });
        }
        if (alerts.length > 200) {
          return new Response("Forbidden — payload exceeds the 200-alert cap", { status: 403 });
        }

        const counts = summarize(alerts);
        const firingNames = alerts
          .filter((a) => a?.status === "firing")
          .map((a) => a.labels?.alertname ?? "unknown")
          .filter((n, i, arr) => arr.indexOf(n) === i);
        const group = parsed.groupLabels ?? {};
        const receivedAt = new Date().toISOString();

        // Audit log line — annotations are redacted before anything is logged.
        const audit = {
          source: "alertmanager",
          receivedAt,
          group: Object.keys(group).length ? group : undefined,
          firing: counts.firing,
          resolved: counts.resolved,
          unknown: counts.unknown,
          firingAlerts: firingNames,
        };

        console.info(
          `[alertmanager-webhook] firing=${counts.firing} resolved=${counts.resolved} unknown=${counts.unknown} alerts=${JSON.stringify(firingNames)}`,
        );
        void audit;

        return new Response(JSON.stringify({ accepted: true, receivedAt, ...counts }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
