/**
 * Current release certification assembly runner
 *
 * Executes the release-readiness constitution from src/lib/release-readiness.ts:
 * probes every release door, reads each present artifact, refuses any that carry
 * customer data, validates the current TODO and execution-ledger boundaries, and emits
 * tests/.artifacts/release-readiness.json with an honest sealed/partial verdict.
 *
 * Exits 0 only when the release is fully sealed. A missing artifact makes the
 * door closed_absent — never a silent pass.
 */

import * as fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

import {
  RELEASE_ARTIFACT_FORBIDDEN_KEYS,
  RELEASE_CONTRACT_VERSIONS,
  RELEASE_DOORS,
  RELEASE_READINESS_CONTRACT_VERSION,
  RELEASE_READINESS_ARTIFACT_PATH,
  assembleReleaseState,
  validateExecutionLedger,
  validateReleaseChecklist,
} from "../../src/lib/release-readiness";

const ROOT = path.resolve(process.cwd());

function log(kind: string, message: string): void {
  const line = JSON.stringify({
    runner: "assemble-release",
    contractVersion: RELEASE_READINESS_CONTRACT_VERSION,
    kind,
    message,
    ts: new Date().toISOString(),
  });
  console.log(line);
}

function readArtifact(artifactPath: string): Record<string, unknown> | null {
  const resolved = path.resolve(ROOT, artifactPath);
  if (!fs.existsSync(resolved)) return null;
  try {
    const raw = fs.readFileSync(resolved, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { _broken: "not a JSON object" };
    }
    return parsed as Record<string, unknown>;
  } catch (error) {
    return { _broken: error instanceof Error ? error.message : String(error) };
  }
}

function detectCommit(): string {
  const envCommit = process.env.GIT_COMMIT ?? process.env.CI_COMMIT_SHA ?? "";
  if (/^[0-9a-f]{7,40}$/.test(envCommit)) return envCommit;
  try {
    const commit = String(execSync("git rev-parse HEAD", { cwd: ROOT }).toString().trim());
    if (/^[0-9a-f]{7,40}$/.test(commit)) return commit;
  } catch {
    // fall through to the unknown placeholder
  }
  return "unknown";
}

function main(): void {
  const commit = detectCommit();
  log("info", `assembling release state against commit ${commit}`);

  const doorStates: {
    id: string;
    state: "open" | "closed_present" | "closed_broken" | "closed_absent";
    reason: string | null;
  }[] = [];

  for (const door of RELEASE_DOORS) {
    const artifactPath = door.artifactPath;
    if (!artifactPath) {
      doorStates.push({ id: door.id, state: "closed_absent", reason: null });
      continue;
    }

    const artifact = readArtifact(artifactPath);
    if (!artifact) {
      doorStates.push({
        id: door.id,
        state: "closed_absent",
        reason: `artifact missing: ${artifactPath}`,
      });
      log("door", `door ${door.id} is closed_absent (${artifactPath} missing)`);
      continue;
    }
    if (door.id === "releaseChecklist" || door.id === "executionLedger") {
      // These governance doors are validated against their raw text, because
      // their fail-closed markers are part of the reviewable document body.
      try {
        const text = fs.readFileSync(path.resolve(ROOT, artifactPath), "utf8");
        if (door.id === "releaseChecklist") {
          validateReleaseChecklist(text);
        } else {
          validateExecutionLedger(text);
        }
        doorStates.push({ id: door.id, state: "open", reason: null });
        log("door", `door ${door.id} is open (current governance verified)`);
      } catch (error) {
        doorStates.push({
          id: door.id,
          state: "closed_broken",
          reason:
            error instanceof Error
              ? error.message.replace(/^RELEASE_READINESS \[(?:R10|RG-5)\]: /, "")
              : String(error),
        });
        log("door", `door ${door.id} is closed: ${doorStates.at(-1)?.reason}`);
      }
      continue;
    }

    if (artifact._broken) {
      doorStates.push({
        id: door.id,
        state: "closed_broken",
        reason: `artifact unparsable: ${String(artifact._broken)}`,
      });
      log("door", `door ${door.id} is closed_broken (unparsable artifact)`);
      continue;
    }

    const forbiddenKeys = RELEASE_ARTIFACT_FORBIDDEN_KEYS.filter((key) =>
      JSON.stringify(artifact).toLowerCase().includes(key.toLowerCase()),
    );
    if (forbiddenKeys.length > 0) {
      doorStates.push({
        id: door.id,
        state: "closed_broken",
        reason: `forbidden customer-data pattern(s): ${forbiddenKeys.join(", ")}`,
      });
      log("door", `door ${door.id} is closed_broken (forbidden keys: ${forbiddenKeys.join(", ")})`);
      continue;
    }

    doorStates.push({ id: door.id, state: "open", reason: null });
    log("door", `door ${door.id} is open (artifact present and redaction-clean)`);
  }

  const report = assembleReleaseState({
    doorStates: doorStates as {
      id:
        | "evidenceManifest"
        | "captureMatrix"
        | "verificationRegister"
        | "releaseSequence"
        | "seedRevision"
        | "releaseChecklist"
        | "executionLedger";
      state: "open" | "closed_present" | "closed_broken" | "closed_absent";
      reason: string | null;
    }[],
    artifactValues: Object.fromEntries(
      RELEASE_DOORS.filter((d) => d.artifactPath).map((d) => [
        d.artifactPath as string,
        d.id === "releaseChecklist" || d.id === "executionLedger"
          ? fs.readFileSync(path.resolve(ROOT, d.artifactPath as string), "utf8")
          : (readArtifact(d.artifactPath as string) ?? {}),
      ]),
    ),
    commit,
  });

  const outPath = path.resolve(ROOT, RELEASE_READINESS_ARTIFACT_PATH);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  log("info", `wrote ${outPath}`);

  for (const entry of RELEASE_CONTRACT_VERSIONS) {
    log(
      "contract",
      `registered ${entry.id}@${entry.version} (historical source §${entry.section})`,
    );
  }

  if (report.verdict === "sealed") {
    log("verdict", `RELEASE SEALED — ${report.hash}`);
    process.exit(0);
  }
  log(
    "verdict",
    `release partial — ${report.closedDoors} door(s) closed: ${report.doors
      .filter((d) => d.state !== "open")
      .map((d) => `${d.id}(${d.state})`)
      .join(", ")}`,
  );
  process.exit(1);
}

main();
