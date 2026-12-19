/**
 * Deploy contract tests.
 *
 * History: scripts/ops/deploy-canary.sh claimed a blue/green canary
 * deployment (snapshot, green fleet, 1%->100% traffic shift, hot
 * standby) while simulating every step — SIMULATE_FLEET defaulted on,
 * docker build failure was swallowed, health failure passed, the
 * traffic shift exported a variable in its own shell, and the circuit
 * breaker printed a hardcoded HEALTHY. It reported "100% cutover"
 * having deployed nothing (2026-12-19 audit, shard 17 finding 1).
 * The script was deleted; these tests pin its absence and the real
 * deploy contract instead. Do not revive a simulation as a deploy.
 */
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "../..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");
// Assertions about what code does must not trip on history comments
// that quote the old behaviour.
const codeOnly = (text: string) =>
  text
    .split("\n")
    .filter((l) => !l.trimStart().startsWith("#"))
    .join("\n");

describe("Fake canary deploy is gone", () => {
  it("deploy-canary.sh and the dead nginx canary ingress do not exist", () => {
    expect(existsSync(resolve(root, "scripts/ops/deploy-canary.sh"))).toBe(false);
    expect(existsSync(resolve(root, "ops/nginx/canary-upstream.conf"))).toBe(false);
  });
});

describe("Deploy workflow contract — gated systemd deploy", () => {
  const workflow = read(".github/workflows/deploy.yml");

  it("is manual-only and never invokes the retired canary pipeline", () => {
    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).not.toMatch(/on:\s*\n\s+push:/);
    expect(workflow).not.toContain("scripts/ops/deploy-canary.sh");
    expect(workflow).not.toContain("GHCR_TOKEN");
  });

  it("only deploys SHAs on main with a green release gate", () => {
    expect(workflow).toContain("merge-base --is-ancestor");
    expect(workflow).toContain("origin/main");
    expect(workflow).toContain("QUE Release Gate");
    expect(workflow).toContain("check-runs");
  });

  it("pins the SSH host key instead of trust-on-first-use keyscan", () => {
    expect(workflow).toContain("DEPLOY_HOST_KEY");
    expect(codeOnly(workflow)).not.toMatch(/^\s*ssh-keyscan/m);
  });

  it("verifies the migration ledger before serving new code", () => {
    expect(workflow).toContain("scripts/deploy/migrate.sh");
  });

  it("deploys in place via systemd with a health gate and rollback", () => {
    expect(workflow).toContain("bun install --frozen-lockfile");
    expect(workflow).toContain("bun run build:node");
    expect(workflow).toContain("systemctl restart que.service");
    expect(workflow).toContain("Health gate: 3 consecutive successes");
    expect(workflow).toContain("rollback()");
    expect(workflow).toContain('cp -r "$BACKUP" .output');
    expect(workflow).toContain('git reset --hard "$PREV_SHA"');
    expect(workflow).toContain("HOME_URL");
    expect(workflow).toContain("HEALTHZ_URL");
  });
});

describe("Migration ledger check is real, not a no-op", () => {
  const migrate = read("scripts/deploy/migrate.sh");

  it("compares repo migrations against the live ledger and fails closed", () => {
    expect(migrate).toContain("supabase_migrations.schema_migrations");
    expect(migrate).toContain("LEDGER MISMATCH");
    expect(codeOnly(migrate)).not.toContain("no host-side migrations to apply");
  });
});
