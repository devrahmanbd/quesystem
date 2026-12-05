// Phase 11 static audit — observability-stack contract.
// The registry, metric names, alert rules, and Sentry contract are frozen
// closed sets; these tests ensure nothing drifts and that the redaction and
// DSN logic behaves honestly (never synthesizes a pass).
import { describe, expect, it } from "vitest";
import {
  ALERTMANAGER_INHIBITION_SOURCE,
  ALERTMANAGER_RULES,
  EXPOSURE_CLASSES,
  OBSERVABILITY_METRIC_NAMES,
  OBSERVABILITY_METRIC_NAMESPACE,
  OBSERVABILITY_SERVICES,
  OBSERVABILITY_STACK_CONTRACT_VERSION,
  PUBLIC_SERVICE_COUNT_PERMITTED,
  REDACTION_MARKER,
  SENTRY_DSN_RE,
  SENTRY_FORBIDDEN_CONTEXT_KEYS,
  SENTRY_PLATFORM,
  SENTRY_RELEASE_RE,
  SENTRY_SDK_NAME,
  SENTRY_SDK_VERSION,
  buildSentryServerEvent,
  classifyServiceExposure,
  computeSealHash,
  cryptoRandomHex,
  findMissingServices,
  findOrphanAlerts,
  findOrphanServices,
  sanitizeMetricLine,
  sanitizeSentryContext,
  validateSentryDsn,
} from "../../src/lib/observability-stack";

describe("OBSERVABILITY_STACK_CONTRACT_VERSION", () => {
  it("pins the contract at 11.0.0", () => {
    expect(OBSERVABILITY_STACK_CONTRACT_VERSION).toBe("11.0.0");
  });
  it("exposes exactly five lawful exposure classes", () => {
    expect(EXPOSURE_CLASSES.length).toBe(5);
    expect(EXPOSURE_CLASSES).toContain("public");
    expect(EXPOSURE_CLASSES).toContain("private_services");
  });
  it("permits exactly one public service", () => {
    expect(PUBLIC_SERVICE_COUNT_PERMITTED).toBe(1);
  });
});

describe("OBSERVABILITY_SERVICES registry", () => {
  it("covers the ten-service self-hosted matrix", () => {
    const names = Object.keys(OBSERVABILITY_SERVICES);
    expect(names.sort()).toEqual([
      "alertmanager",
      "app",
      "edge",
      "grafana",
      "loki",
      "prometheus",
      "promtail",
      "redis",
      "sentry",
      "supabase",
    ]);
  });
  it("freezes the registry so phases cannot mutate it at runtime", () => {
    expect(Object.isFrozen(OBSERVABILITY_SERVICES)).toBe(true);
  });
  it("allows exactly one public service — the edge", () => {
    const publicServices = Object.entries(OBSERVABILITY_SERVICES).filter(
      ([, spec]) => spec.exposure === "public",
    );
    expect(publicServices.map(([n]) => n)).toEqual(["edge"]);
  });
  it("binds every non-public service to loopback, private network, or daemon class", () => {
    const lawful = new Set(["loopback", "private_services", "daemon"]);
    for (const [name, spec] of Object.entries(OBSERVABILITY_SERVICES)) {
      if (spec.exposure !== "public") {
        expect(lawful.has(spec.exposure), `${name} uses ${spec.exposure}`).toBe(true);
      }
    }
  });
  it("pins image families so :latest cannot slip through compose files", () => {
    const pinned = Object.entries(OBSERVABILITY_SERVICES).filter(
      ([, spec]) => spec.imageFamily !== "",
    );
    // app and edge are built locally from ops/ Dockerfiles; everything else
    // must declare a registry family ending in ":" (official hub image) or
    // "/" (vendor namespace) so a bare ":latest" reference is impossible.
    expect(pinned.length).toBeGreaterThan(5);
    for (const [name, spec] of pinned) {
      const lawful =
        spec.imageFamily.endsWith(":") ||
        spec.imageFamily.endsWith("/") ||
        spec.imageFamily === "que-";
      expect(
        lawful,
        `${name}: imageFamily "${spec.imageFamily}" must end in : or / (or be que- for locally built images)`,
      ).toBe(true);
    }
  });
  it("findMissingServices reports any service absent from a deployment", () => {
    const missing = findMissingServices(["edge", "app"]);
    expect(missing.length).toBe(8);
    expect(missing).toContain("prometheus");
  });
  it("findOrphanServices rejects unknown service names", () => {
    const orphans = findOrphanServices(["edge", "not-a-real-service"]);
    expect(orphans).toEqual(["not-a-real-service"]);
  });
});

describe("metric contract", () => {
  it("keeps the que_ namespace as the canonical prefix", () => {
    expect(OBSERVABILITY_METRIC_NAMESPACE).toBe("que_");
  });
  it("freezes the closed sanctioned metric name set", () => {
    expect(Array.isArray(OBSERVABILITY_METRIC_NAMES)).toBe(true);
    expect(OBSERVABILITY_METRIC_NAMES.length).toBeGreaterThan(10);
    expect(OBSERVABILITY_METRIC_NAMES).toContain("que_errors_total");
    expect(OBSERVABILITY_METRIC_NAMES).toContain("app_errors_total"); // §9.1 legacy, pinned
  });
  it("accepts every sanctioned name and every que_-prefixed line", () => {
    for (const name of OBSERVABILITY_METRIC_NAMES) {
      expect(sanitizeMetricLine(`${name}{project="que"} 1`).ok).toBe(true);
    }
    expect(sanitizeMetricLine('que_custom_metric{a="b"} 42').ok).toBe(true);
  });
  it("rejects bare names outside the sanctioned set", () => {
    expect(sanitizeMetricLine("node_load1 0.3").ok).toBe(false);
    expect(sanitizeMetricLine("rogue_counter 5").ok).toBe(false);
  });
  it("never gates comments, blank lines, or label-only lines", () => {
    expect(sanitizeMetricLine("# HELP x comment").ok).toBe(true);
    expect(sanitizeMetricLine("").ok).toBe(true);
    expect(sanitizeMetricLine("   ").ok).toBe(true);
  });
  it("reports the parsed metric name on gated lines", () => {
    const result = sanitizeMetricLine('rogue_metric{x="1"} 7');
    expect(result.name).toBe("rogue_metric");
  });
});

describe("alert contract", () => {
  it("pins the closed alert set (20 alerts: 11 core + 9 Phase-28 secops)", () => {
    expect(ALERTMANAGER_RULES.length).toBe(20);
    expect(ALERTMANAGER_RULES.every((r) => r.name.startsWith("Que"))).toBe(true);
  });
  it("types every severity as critical or warning", () => {
    expect(
      ALERTMANAGER_RULES.every((r) => r.severity === "critical" || r.severity === "warning"),
    ).toBe(true);
  });
  it("anchors inhibition on QueAppDown", () => {
    expect(ALERTMANAGER_INHIBITION_SOURCE).toBe("QueAppDown");
    expect(ALERTMANAGER_RULES.some((r) => r.name === ALERTMANAGER_INHIBITION_SOURCE)).toBe(true);
  });
  it("rejects alerts not in the closed set", () => {
    const orphans = findOrphanAlerts(["QueAppDown", "SomeHomegrownAlert"]);
    expect(orphans).toEqual(["SomeHomegrownAlert"]);
  });
  it("findOrphanAlerts never condemns documentation prose", () => {
    // The same honesty guard as R10: prose like "when a booking fails" can
    // never look like a registered alert name.
    const prose = "When a booking fails repeatedly the oncall page fires";
    const orphans = findOrphanAlerts(prose.split(/\s+/));
    expect(orphans.length).toBe(prose.split(/\s+/).length);
    expect(orphans).not.toContain(expect.stringContaining("Que"));
  });
});

describe("Sentry contract", () => {
  it("pins the server SDK identity", () => {
    expect(SENTRY_SDK_NAME).toBe("que-server");
    expect(SENTRY_SDK_VERSION).toBe("11.0.0");
    expect(SENTRY_PLATFORM).toBe("javascript");
  });
  it("accepts well-formed sentry.io and self-hosted DSNs", () => {
    expect(validateSentryDsn("https://abc123def456@sentry.example.com/3").ok).toBe(true);
    expect(validateSentryDsn("https://abc123def456@sentry.io/3").ok).toBe(true);
    expect(validateSentryDsn("https://abc123def456@selfhost:9000/2").ok).toBe(true);
  });
  it("rejects malformed and empty DSNs without throwing", () => {
    expect(validateSentryDsn("").ok).toBe(false);
    expect(validateSentryDsn("not-a-dsn").ok).toBe(false);
    expect(validateSentryDsn("https://no-key@sentry.io").ok).toBe(false);
    expect(validateSentryDsn("http://abc@sentry.io/not-a-number").ok).toBe(false);
  });
  it("validates release identifiers against the semver/commit regex", () => {
    expect(SENTRY_RELEASE_RE.test("1.2.3")).toBe(true);
    expect(SENTRY_RELEASE_RE.test("1.2.3-rc.1")).toBe(true);
    expect(SENTRY_RELEASE_RE.test("f6cc35b72")).toBe(true);
    expect(SENTRY_RELEASE_RE.test("not a release")).toBe(false);
    expect(SENTRY_RELEASE_RE.test("v1.2.3")).toBe(false);
  });
  it("lists all forbidden context keys and redacts them case-insensitively", () => {
    expect(SENTRY_FORBIDDEN_CONTEXT_KEYS).toContain("serviceRoleKey");
    expect(SENTRY_FORBIDDEN_CONTEXT_KEYS).toContain("email");
    const ctx = {
      bookingId: 5,
      ServiceRoleKey: "sb_role_abc",
      nested: { Email: "ops@example.com", safe: true },
    };
    const clean = sanitizeSentryContext(ctx) as Record<string, unknown>;
    expect(clean.ServiceRoleKey).toBe(REDACTION_MARKER);
    expect((clean.nested as Record<string, unknown>).Email).toBe(REDACTION_MARKER);
    expect((clean.nested as Record<string, unknown>).safe).toBe(true);
    expect(clean.bookingId).toBe(5);
  });
  it("enforces a recursion budget so pathological payloads cannot hang", () => {
    const deep: unknown[] = [];
    let cursor: unknown[] = deep;
    for (let i = 0; i < 60; i += 1) {
      const next: unknown[] = [];
      cursor.push(next);
      cursor = next;
    }
    expect(sanitizeSentryContext(deep)).not.toBe(deep);
  });
  it("builds a full Sentry envelope event with the fixed SDK identifiers", () => {
    const built = buildSentryServerEvent({
      dsn: "https://abc123def456@sentry.example.com/3",
      err: new Error("boom"),
      context: { authToken: "should-vanish" },
      release: "1.2.3",
    });
    expect(built.ok).toBe(true);
    expect(built.payload).not.toBeNull();
    const event = built.payload as Record<string, unknown>;
    expect(event.platform).toBe("javascript");
    expect((event.sdk as Record<string, unknown>).name).toBe("que-server@11.0.0");
    expect((event.exception as { values: { value: string }[] }).values[0].value).toBe("boom");
    const extra = event.extra as { context: Record<string, unknown> };
    expect(extra.context.authToken).toBe(REDACTION_MARKER);
    expect(String(event.event_id).length).toBe(32);
  });
  it("never synthesizes an event for a malformed DSN", () => {
    const built = buildSentryServerEvent({ dsn: "garbage", err: new Error("x") });
    expect(built.ok).toBe(false);
    expect(built.payload).toBeNull();
  });
  it("rejects events with a malformed release identifier", () => {
    const built = buildSentryServerEvent({
      dsn: "https://abc123def456@sentry.example.com/3",
      err: new Error("x"),
      release: "release with spaces",
    });
    expect(built.ok).toBe(false);
  });
  it("produces deterministic seal hashes for identical inputs", () => {
    const a = computeSealHash(["11.0.0", "sealed"]);
    const b = computeSealHash(["11.0.0", "sealed"]);
    expect(a).toBe(b);
    expect(a.startsWith("que-obs-")).toBe(true);
  });
  it("changes the seal hash when any input differs", () => {
    expect(computeSealHash(["11.0.0", "sealed"])).not.toBe(computeSealHash(["11.0.1", "sealed"]));
  });
  it("cryptoRandomHex returns 32 hex characters", () => {
    expect(/^[0-9a-f]{32}$/.test(cryptoRandomHex(16))).toBe(true);
  });
});

describe("exposure classification", () => {
  it("classifies the edge as public and flags nothing", () => {
    const result = classifyServiceExposure("edge", ["80:80", "443:443"]);
    expect(result.exposure).toBe("public");
    expect(result.issues.length).toBe(0);
  });
  it("flags loopback-and-private services that publish publicly", () => {
    const result = classifyServiceExposure("prometheus", ["0.0.0.0:9090:9090"]);
    expect(result.exposure).toBe("loopback");
    expect(result.issues.length).toBeGreaterThan(0);
  });
  it("is silent when loopback services are bound correctly", () => {
    const result = classifyServiceExposure("loki", ["127.0.0.1:3100:3100"]);
    expect(result.issues.length).toBe(0);
  });
  it("reports unknown services as registry orphans", () => {
    const result = classifyServiceExposure("weird-proxy", []);
    expect(result.issues[0]).toContain("not in OBSERVABILITY_SERVICES");
  });
});
