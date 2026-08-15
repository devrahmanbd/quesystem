#!/usr/bin/env node
// Phase 11 runner — validates the observability stack contract end-to-end.
//
// It composes three independent checks and writes a sealed artifact:
//   1. Static contract check  — imports OBSERVABILITY_SERVICES / ALERTMANAGER_RULES
//      and verifies the closed registries are internally consistent.
//   2. Provisioning audit     — shells out to scripts/ops/validate-observability-infra.py
//      and reads its verdict (the Python auditor owns YAML parsing).
//   3. Sentry pipeline probe  — builds a server event and confirms the envelope
//      payload frames correctly against a well-formed DSN.
//
// Verdict: "sealed" only when the Python auditor is sealed AND the static
// registry check passes AND the envelope probe succeeds. Writes
// tests/.artifacts/observability-stack.json.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  ALERTMANAGER_INHIBITION_SOURCE,
  ALERTMANAGER_RULES,
  OBSERVABILITY_SERVICES,
  OBSERVABILITY_STACK_CONTRACT_VERSION,
  buildEnvelopeForTest,
  buildSentryServerEvent,
  computeSealHash,
  validateSentryDsn,
} from "../../src/lib/observability-stack";
import { buildEnvelopeForTest } from "../../src/lib/observability-report.server";

const REPO_ROOT = resolve(import.meta.dirname ?? process.cwd(), "../..");
const ARTIFACT_PATH = resolve(REPO_ROOT, "tests/.artifacts/observability-stack.json");

function checkStaticRegistry(): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  const publicServices = Object.entries(OBSERVABILITY_SERVICES).filter(
    ([, spec]) => spec.exposure === "public",
  );
  if (publicServices.length !== 1) {
    issues.push(`expected exactly one public service, found ${publicServices.length}`);
  }
  for (const rule of ALERTMANAGER_RULES) {
    if (!rule.name) issues.push("alert rule missing name");
    if (rule.severity !== "critical" && rule.severity !== "warning") {
      issues.push(`alert ${rule.name} has invalid severity ${rule.severity}`);
    }
  }
  const ruleNames = ALERTMANAGER_RULES.map((r) => r.name);
  if (!ruleNames.includes(ALERTMANAGER_INHIBITION_SOURCE)) {
    issues.push("ALERTMANAGER_INHIBITION_SOURCE not present in ALERTMANAGER_RULES");
  }
  if (new Set(ruleNames).size !== ruleNames.length) {
    issues.push("duplicate alert rule names");
  }
  return { ok: issues.length === 0, issues };
}

function checkProvisioningAudit(): { ok: boolean; issues: string[]; verdict: string | null } {
  const auditor = resolve(REPO_ROOT, "scripts/ops/validate-observability-infra.py");
  if (!existsSync(auditor)) {
    return { ok: false, issues: ["auditor script missing: " + auditor], verdict: null };
  }
  let stdout = "";
  try {
    stdout = execFileSync("python3", [auditor], { encoding: "utf8", cwd: REPO_ROOT });
  } catch (err) {
    // The auditor exits non-zero for partial verdicts; its JSON report still
    // lands in tests/.artifacts/observability-infrastructure.json — read it.
    stdout = (err as { stdout?: string }).stdout ?? "";
  }
  const reportPath = resolve(REPO_ROOT, "tests/.artifacts/observability-infrastructure.json");
  if (!existsSync(reportPath)) {
    return { ok: false, issues: ["infra audit report not written"], verdict: null };
  }
  const report = JSON.parse(readFileSync(reportPath, "utf8")) as {
    verdict: string;
    issues: string[];
  };
  const issues = (report.issues ?? []).map((i) => `infra: ${i}`);
  return { ok: report.verdict === "sealed", issues, verdict: report.verdict };
}

function checkSentryPipeline(): { ok: boolean; issues: string[] } {
  const dsn = "https://a1b2c3d4e5f6@selfhost.que.local/7";
  const issues: string[] = [];
  const dsnCheck = validateSentryDsn(dsn);
  if (!dsnCheck.ok) issues.push(`DSN validation: ${dsnCheck.reason}`);
  const event = buildSentryServerEvent({
    dsn,
    err: new Error("pipeline probe"),
    context: { serviceRoleKey: "must-not-ship" },
    release: "11.0.0",
  });
  if (!event.ok || !event.payload) {
    issues.push("server event build failed: " + event.reason);
  } else {
    const extra = (event.payload as Record<string, unknown>).extra as {
      context: Record<string, unknown>;
    };
    if (extra?.context?.serviceRoleKey !== "[REDACTED]") {
      issues.push("context redaction did not fire on serviceRoleKey");
    }
    const envelope = buildEnvelopeForTest(dsn, event.payload as Record<string, unknown>);
    const parts = envelope.split("\n");
    if (parts.length !== 3) issues.push("envelope must have 3 parts (headers, item, payload)");
    const itemHeaders = JSON.parse(parts[1] ?? "{}") as { type: string; length: number };
    const payloadBytes = Buffer.byteLength(parts[2] ?? "");
    if (itemHeaders.type !== "event") issues.push("envelope item type must be 'event'");
    if (itemHeaders.length !== payloadBytes) {
      issues.push(`envelope item length mismatch: ${itemHeaders.length} vs ${payloadBytes}`);
    }
  }
  return { ok: issues.length === 0, issues };
}

function main(): number {
  const staticCheck = checkStaticRegistry();
  const infraCheck = checkProvisioningAudit();
  const sentryCheck = checkSentryPipeline();

  const allIssues = [...staticCheck.issues, ...infraCheck.issues, ...sentryCheck.issues];
  const verdict = allIssues.length === 0 ? "sealed" : "partial";
  const sealHash = computeSealHash([OBSERVABILITY_STACK_CONTRACT_VERSION, verdict]);

  const artifact = {
    contract: "OBSERVABILITY_STACK_CONTRACT_VERSION " + OBSERVABILITY_STACK_CONTRACT_VERSION,
    verdict,
    sealHash,
    checks: {
      staticRegistry: { ok: staticCheck.ok, issues: staticCheck.issues },
      provisioningAudit: {
        ok: infraCheck.ok,
        verdict: infraCheck.verdict,
        issues: infraCheck.issues,
      },
      sentryPipeline: { ok: sentryCheck.ok, issues: sentryCheck.issues },
    },
    issues: allIssues,
    timestamp: new Date().toISOString(),
  };

  writeFileSync(ARTIFACT_PATH, JSON.stringify(artifact, null, 2) + "\n");
  console.log(
    `[observability-stack] verdict=${verdict} seal=${sealHash} issues=${allIssues.length}`,
  );
  for (const issue of allIssues.slice(0, 20)) console.log(`  - ${issue}`);
  console.log(`artifact: ${ARTIFACT_PATH}`);
  return verdict === "sealed" ? 0 : 1;
}

// Run when executed directly (tsx/node) — import.meta.main is unreliable in
// some ESM transpilation paths, so also honor --run explicitly.
const isEntry = import.meta.main === true || process.argv.includes("--run");
if (isEntry) process.exit(main());
