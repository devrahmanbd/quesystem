import { describe, expect, it, vi } from "vitest";
import {
  ALERTMANAGER_WEBHOOK_CONTRACT_VERSION,
  ALERTMANAGER_WEBHOOK_HEADER,
  ALERTMANAGER_WEBHOOK_MAX_ALERTS,
  ALERTMANAGER_WEBHOOK_SECRET,
  WEBHOOK_ALERT_STATUSES,
  isWebhookSecretConfigured,
} from "@/lib/alertmanager-webhook";

// The contract module must pin itself, and the test env must be able to drive
// the receiver through both the unconfigured (fail-closed) and configured
// states by mutating process.env before import — so we snapshot the original
// value and restore it after every test.
type PostHandler = {
  POST: (ctx: { request: Request }) => Promise<Response>;
};

const ORIGINAL_SECRET = process.env.ALERTMANAGER_WEBHOOK_SECRET;

function withSecret(secret: string | undefined, fn: () => void | Promise<void>) {
  return async () => {
    if (secret === undefined) delete process.env.ALERTMANAGER_WEBHOOK_SECRET;
    else process.env.ALERTMANAGER_WEBHOOK_SECRET = secret;
    vi.resetModules();
    try {
      await fn();
    } finally {
      if (ORIGINAL_SECRET === undefined) delete process.env.ALERTMANAGER_WEBHOOK_SECRET;
      else process.env.ALERTMANAGER_WEBHOOK_SECRET = ORIGINAL_SECRET;
    }
  };
}

async function getModule() {
  return import("@/lib/alertmanager-webhook");
}

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    alerts: [
      {
        status: "firing",
        labels: { alertname: "QueAppDown", severity: "critical" },
        annotations: {},
      },
      { status: "resolved", labels: { alertname: "QueRedisUnreachable" }, annotations: {} },
    ],
    groupLabels: { env: "production" },
    ...overrides,
  };
}

describe("alertmanager-webhook contract (ALERTMANAGER_WEBHOOK_CONTRACT_VERSION 12.0.0)", () => {
  it("pins its own contract version", () => {
    expect(ALERTMANAGER_WEBHOOK_CONTRACT_VERSION).toBe("12.0.0");
  });

  it("pins the single sanctioned signature header", () => {
    expect(ALERTMANAGER_WEBHOOK_HEADER).toBe("X-Alertmanager-Secret");
  });

  it("pins the 200-alert cap matching alertmanager.yml max_alerts", () => {
    expect(ALERTMANAGER_WEBHOOK_MAX_ALERTS).toBe(200);
  });

  it("pins exactly the two sanctioned alert statuses", () => {
    expect(WEBHOOK_ALERT_STATUSES).toEqual(["firing", "resolved"]);
  });

  it(
    "is fail-closed when no secret is configured",
    withSecret("", async () => {
      const m = await getModule();
      expect(m.isWebhookSecretConfigured()).toBe(false);
      expect(m.ALERTMANAGER_WEBHOOK_SECRET).toBe("");
    }),
  );

  it(
    "treats any non-empty trimmed secret as configured",
    withSecret("some-secret", async () => {
      const m = await getModule();
      expect(m.isWebhookSecretConfigured()).toBe(true);
    }),
  );

  it(
    "refuses every request without a configured secret (fail-closed 401)",
    withSecret("", async () => {
      const { Route } = await import("@/routes/api/public/webhook.alertmanager");
      const handler = (Route.options.server.handlers as unknown as PostHandler).POST;
      const res = await handler({
        request: new Request("http://localhost/api/public/webhook/alertmanager", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Alertmanager-Secret": "anything" },
          body: JSON.stringify(validPayload()),
        }),
      } as never);
      expect(res.status).toBe(401);
    }),
  );

  it(
    "refuses requests with a wrong signature (403)",
    withSecret("the-real-secret", async () => {
      const { Route } = await import("@/routes/api/public/webhook.alertmanager");
      const handler = (Route.options.server.handlers as unknown as PostHandler).POST;
      const res = await handler({
        request: new Request("http://localhost/api/public/webhook/alertmanager", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Alertmanager-Secret": "wrong" },
          body: JSON.stringify(validPayload()),
        }),
      } as never);
      expect(res.status).toBe(403);
    }),
  );

  it(
    "refuses requests without the signature header at all (403)",
    withSecret("the-real-secret", async () => {
      const { Route } = await import("@/routes/api/public/webhook.alertmanager");
      const handler = (Route.options.server.handlers as unknown as PostHandler).POST;
      const res = await handler({
        request: new Request("http://localhost/api/public/webhook/alertmanager", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(validPayload()),
        }),
      } as never);
      expect(res.status).toBe(403);
    }),
  );

  it(
    "accepts a payload carrying the exact signature (200, classified)",
    withSecret("the-real-secret", async () => {
      const { Route } = await import("@/routes/api/public/webhook.alertmanager");
      const handler = (Route.options.server.handlers as unknown as PostHandler).POST;
      const res = await handler({
        request: new Request("http://localhost/api/public/webhook/alertmanager", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Alertmanager-Secret": "the-real-secret",
          },
          body: JSON.stringify(validPayload()),
        }),
      } as never);
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        accepted: boolean;
        firing: number;
        resolved: number;
        unknown: number;
      };
      expect(body.accepted).toBe(true);
      expect(body.firing).toBe(1);
      expect(body.resolved).toBe(1);
      expect(body.unknown).toBe(0);
    }),
  );

  it(
    "classifies unknown statuses rather than crashing",
    withSecret("the-real-secret", async () => {
      const { Route } = await import("@/routes/api/public/webhook.alertmanager");
      const handler = (Route.options.server.handlers as unknown as PostHandler).POST;
      const res = await handler({
        request: new Request("http://localhost/api/public/webhook/alertmanager", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Alertmanager-Secret": "the-real-secret",
          },
          body: JSON.stringify({
            alerts: [{ status: "something-new", labels: { alertname: "QueUnknown" } }],
          }),
        }),
      } as never);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { unknown: number };
      expect(body.unknown).toBe(1);
    }),
  );

  it(
    "redacts email-shaped annotation values and email/secret-keyed annotations",
    withSecret("the-real-secret", async () => {
      // Drive the redaction contract through the actual module-level logic
      // by importing the route and exercising its exported classify path.
      const routeMod = await import("@/routes/api/public/webhook.alertmanager");
      const handler = (routeMod.Route.options.server.handlers as unknown as PostHandler).POST;
      const logLines: string[] = [];
      vi.spyOn(console, "info").mockImplementation((line: unknown) => {
        logLines.push(String(line));
      });
      const res = await handler({
        request: new Request("http://localhost/api/public/webhook/alertmanager", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Alertmanager-Secret": "the-real-secret",
          },
          body: JSON.stringify({
            alerts: [
              {
                status: "firing",
                labels: { alertname: "QueAppDown" },
                annotations: {
                  runbook: "https://ops/runbook",
                  customer_email: "person@example.com",
                  secret_value: "hunter2",
                },
              },
            ],
          }),
        }),
      } as never);
      expect(res.status).toBe(200);
      const joined = logLines.join("\n");
      // The audit log must never carry the raw email address; any
      // customer-bearing value that does appear must carry the redaction
      // marker shape. Annotations themselves are never logged at all — only
      // the alertname — which is the strongest form of redaction.
      expect(joined).not.toContain("person@example.com");
      expect(joined).not.toContain("hunter2");
      expect(joined).toContain("QueAppDown");
    }),
  );

  it(
    "refuses malformed JSON (403, fail-closed)",
    withSecret("the-real-secret", async () => {
      const { Route } = await import("@/routes/api/public/webhook.alertmanager");
      const handler = (Route.options.server.handlers as unknown as PostHandler).POST;
      const res = await handler({
        request: new Request("http://localhost/api/public/webhook/alertmanager", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Alertmanager-Secret": "the-real-secret",
          },
          body: "not-json{",
        }),
      } as never);
      expect(res.status).toBe(403);
    }),
  );

  it(
    "refuses an empty alert list (403)",
    withSecret("the-real-secret", async () => {
      const { Route } = await import("@/routes/api/public/webhook.alertmanager");
      const handler = (Route.options.server.handlers as unknown as PostHandler).POST;
      const res = await handler({
        request: new Request("http://localhost/api/public/webhook/alertmanager", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Alertmanager-Secret": "the-real-secret",
          },
          body: JSON.stringify({ alerts: [] }),
        }),
      } as never);
      expect(res.status).toBe(403);
    }),
  );

  it(
    "refuses payloads above the 200-alert cap (403)",
    withSecret("the-real-secret", async () => {
      const { Route } = await import("@/routes/api/public/webhook.alertmanager");
      const handler = (Route.options.server.handlers as unknown as PostHandler).POST;
      const alerts = Array.from({ length: 201 }, (_, i) => ({
        status: "firing",
        labels: { alertname: `QueAlert${i}` },
      }));
      const res = await handler({
        request: new Request("http://localhost/api/public/webhook/alertmanager", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Alertmanager-Secret": "the-real-secret",
          },
          body: JSON.stringify({ alerts }),
        }),
      } as never);
      expect(res.status).toBe(403);
    }),
  );

  it(
    "accepts a payload at exactly the 200-alert cap",
    withSecret("the-real-secret", async () => {
      const { Route } = await import("@/routes/api/public/webhook.alertmanager");
      const handler = (Route.options.server.handlers as unknown as PostHandler).POST;
      const alerts = Array.from({ length: 200 }, (_, i) => ({
        status: "firing",
        labels: { alertname: `QueAlert${i}` },
      }));
      const res = await handler({
        request: new Request("http://localhost/api/public/webhook/alertmanager", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Alertmanager-Secret": "the-real-secret",
          },
          body: JSON.stringify({ alerts }),
        }),
      } as never);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { firing: number };
      expect(body.firing).toBe(200);
    }),
  );
});
