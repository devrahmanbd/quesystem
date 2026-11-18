/**
 * Deterministic drill-contract tests: scripts/ops/dr-restore-rehearsal.sh
 * under controlled command stubs (no docker daemon, no live database).
 *
 * The stubs replace docker, psql, and pg_restore with scripts that answer
 * canned results and record their invocations. The drill's own verdict
 * logic, checksum/manifest validation, port binding, evidence
 * serialization, and cleanup are all exercised for real. The Docker-backed
 * integration drill remains separately environment-dependent (see the
 * skipped test in dr-restore-rehearsal.test.ts).
 *
 * Negative controls: every failure case below asserts the drill reports
 * FAILURE (or aborts with no evidence) while the valid-path test proves
 * the same harness can produce SUCCESS — so a failure assertion cannot
 * pass merely because the harness is broken.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execSync, spawn } from "node:child_process";
import { chmodSync, writeFileSync } from "node:fs";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";

import {
  deriveVaultHealthStatus,
  parseDrillEvidenceFile,
} from "../../src/lib/time-machine.functions";

describe("DR drill contract under stubs", () => {
  const projectRoot = path.resolve(__dirname, "../..");
  const drillScript = path.join(projectRoot, "scripts/ops/dr-restore-rehearsal.sh");
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "que_test_drill_"));
  const stubDir = path.join(tmpRoot, "stubs");

  const DOCKER_STUB = `#!/usr/bin/env bash
echo "docker $*" >> "\${DOCKER_LOG:?}"
case "$1" in
  --version) echo "Docker version 99.0-stub"; exit 0 ;;
  info) exit 0 ;;
  image) echo "sha256:stubimageid0123456789abcdef"; exit 0 ;;
  inspect) echo "running"; exit 0 ;;
  port) echo "127.0.0.1:35555"; exit 0 ;;
  run) echo "stubcontainerid"; exit 0 ;;
  logs) exit 0 ;;
  stop|rm) exit 0 ;;
  *) exit 0 ;;
esac
`;

  const PSQL_STUB = `#!/usr/bin/env bash
if [ "$1" = "--version" ]; then echo "psql (PostgreSQL) 17.6-stub"; exit 0; fi
sql=""
prev=""
for arg in "$@"; do
  if [ "$prev" = "-c" ] || [ "$prev" = "-tAc" ]; then sql="$arg"; break; fi
  prev="$arg"
done
mode="\${PSQL_MODE:-ok}"
case "$sql" in
  "SELECT 1")
    if [ "$mode" = "never-ready" ]; then exit 1; fi
    echo "1"; exit 0 ;;
  "SELECT version();") echo "PostgreSQL 17.6-stub on x86_64"; exit 0 ;;
  *"count(*) FROM information_schema.tables"*) echo "150"; exit 0 ;;
  *"SELECT table_name FROM information_schema.tables"*)
    if [ "$mode" = "missing-table" ]; then
      printf '%s\\n' companies customer_accounts services staff_members conversation_sessions conversation_messages visitor_personas
    else
      printf '%s\\n' companies customer_accounts bookings services staff_members conversation_sessions conversation_messages visitor_personas
    fi
    exit 0 ;;
  *"count(*) FROM public."*)
    table="$(echo "$sql" | sed -n 's/.*public\\."\\([^"]*\\)".*/\\1/p')"
    if [ "$mode" = "fail-counts" ] && [ "$table" = "\${PSQL_COUNT_FAIL_TABLE:-}" ]; then exit 1; fi
    echo "3"; exit 0 ;;
  *"pg_constraint"*) echo "8"; exit 0 ;;
esac
exit 0
`;

  const PG_RESTORE_STUB = `#!/usr/bin/env bash
if [ "$1" = "--version" ]; then echo "pg_restore (PostgreSQL) 17.6-stub"; exit 0; fi
if [ -n "\${PG_RESTORE_MARKER:-}" ]; then touch "$PG_RESTORE_MARKER"; fi
if [ -n "\${PG_RESTORE_ARGV_LOG:-}" ]; then echo "pg_restore $*" >> "$PG_RESTORE_ARGV_LOG"; fi
exit "\${PG_RESTORE_EXIT:-0}"
`;

  beforeAll(() => {
    fs.mkdirSync(stubDir, { recursive: true });
    for (const [name, content] of [
      ["docker", DOCKER_STUB],
      ["psql", PSQL_STUB],
      ["pg_restore", PG_RESTORE_STUB],
    ] as const) {
      const stubPath = path.join(stubDir, name);
      writeFileSync(stubPath, content);
      chmodSync(stubPath, 0o755);
    }
  });

  afterAll(() => {
    try {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    } catch {
      // Ignore cleanup error
    }
  });

  function freshDirs() {
    const runDir = fs.mkdtempSync(path.join(tmpRoot, "run_"));
    const backups = path.join(runDir, "backups");
    const evidence = path.join(runDir, "evidence");
    fs.mkdirSync(backups, { recursive: true });
    fs.mkdirSync(evidence, { recursive: true });
    return { runDir, backups, evidence };
  }

  // Build a .tar.gz fixture: manifest.json + one dump file, named like a
  // real snapshot. Returns the archive path. The sidecar is genuine
  // (computed with the real sha256sum) unless sidecar: "none" | "tampered".
  function buildFixture(options: {
    dir: string;
    filenameSha?: string;
    manifestSha?: string;
    withManifest?: boolean;
    dumpName?: string;
    sidecar?: "valid" | "none" | "tampered" | "malformed" | "wrong-file";
  }): string {
    const filenameSha = options.filenameSha ?? "fixture11";
    const manifestSha = options.manifestSha ?? filenameSha;
    const dumpName = options.dumpName ?? "db_fallback.sql";
    const withManifest = options.withManifest ?? true;
    const archivePath = path.join(
      options.dir,
      `snapshot_${filenameSha}_20261118_000000Z.tar.gz`,
    );
    const scriptPath = path.join(options.dir, "craft_fixture.py");
    const program = [
      "import io, json, tarfile, sys",
      "out, sha, dump_name, with_manifest = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] == '1'",
      "manifest = json.dumps({'commit_sha': sha, 'dump_file': dump_name, 'timestamp': '20261118_000000Z'}).encode()",
      "dump = b'SELECT 1;'",
      "with tarfile.open(out, 'w:gz') as tf:",
      "    if with_manifest:",
      "        info = tarfile.TarInfo('./manifest.json'); info.size = len(manifest)",
      "        tf.addfile(info, io.BytesIO(manifest))",
      "    info = tarfile.TarInfo('./' + dump_name); info.size = len(dump)",
      "    tf.addfile(info, io.BytesIO(dump))",
      "",
    ].join("\n");
    writeFileSync(scriptPath, program);
    execSync(
      `python3 "${scriptPath}" "${archivePath}" "${manifestSha}" "${dumpName}" "${withManifest ? "1" : "0"}"`,
      { encoding: "utf8" },
    );
    const sidecar = options.sidecar ?? "valid";
    if (sidecar === "valid") {
      const line = execSync(`sha256sum "${archivePath}"`, { encoding: "utf8" });
      fs.writeFileSync(`${archivePath}.sha256`, line);
    } else if (sidecar === "tampered") {
      fs.writeFileSync(
        `${archivePath}.sha256`,
        "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  " + archivePath + "\n",
      );
    } else if (sidecar === "malformed") {
      fs.writeFileSync(`${archivePath}.sha256`, "not a checksum entry\n");
    } else if (sidecar === "wrong-file") {
      const other = path.join(options.dir, "other.bin");
      fs.writeFileSync(other, "other bytes");
      const line = execSync(`sha256sum "${other}"`, { encoding: "utf8" });
      fs.writeFileSync(`${archivePath}.sha256`, line);
    }
    return archivePath;
  }

  function drillEnv(extra: Record<string, string | undefined>, runDir: string) {
    const { DATABASE_URL: _d, RESTORE_CONFIRM_TARGET: _r, ...rest } = process.env;
    return {
      ...rest,
      PATH: `${stubDir}:${process.env.PATH ?? ""}`,
      DOCKER_LOG: path.join(runDir, "docker.log"),
      ...extra,
    };
  }

  function runDrill(
    archivePath: string,
    evidenceDir: string,
    extraEnv: Record<string, string | undefined>,
    runDir: string,
  ): { status: number | null; output: string } {
    try {
      const output = execSync(`bash "${drillScript}" "${archivePath}"`, {
        cwd: projectRoot,
        env: drillEnv(
          { ...extraEnv, EVIDENCE_TARGET_DIR: evidenceDir },
          runDir,
        ),
        encoding: "utf8",
        stdio: "pipe",
      });
      return { status: 0, output: String(output) };
    } catch (err: any) {
      return {
        status: err.status ?? null,
        output: String(err.stdout ?? "") + String(err.stderr ?? ""),
      };
    }
  }

  function readEvidence(evidenceDir: string): Record<string, any> {
    const files = fs
      .readdirSync(evidenceDir)
      .filter((f) => f.startsWith("rehearsal_") && f.endsWith(".json"));
    expect(files).toHaveLength(1);
    return JSON.parse(
      fs.readFileSync(path.join(evidenceDir, files[0]), "utf8"),
    );
  }

  it("produces SUCCESS evidence for a valid restore path", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status } = runDrill(archive, evidence, {}, runDir);
    expect(status).toBe(0);

    const files = fs.readdirSync(evidence);
    expect(files.filter((f) => f.endsWith(".json"))).toHaveLength(1);
    expect(files.filter((f) => f.endsWith(".md"))).toHaveLength(1);
    const doc = readEvidence(evidence);
    expect(doc.schema_version).toBe(1);
    expect(doc.status).toBe("SUCCESS");
    expect(doc.restore_exit).toBe(0);
    expect(doc.checksum_verified).toBe("true");
    expect(doc.table_count).toBe(150);
    expect(doc.tables_missing).toEqual([]);
    expect(doc.tables_unverified).toEqual([]);
    for (const value of Object.values(doc.row_counts)) {
      expect(typeof value).toBe("number");
    }
    expect(doc.fk_set_null_count).toBe(8);
    // The smoke check was not performed: never recorded as passed.
    expect(doc.smoke_probe).toBe("not_run");
    expect(doc.commit_sha).toBe("fixture11");
    expect(doc.image).toBe("supabase/postgres:17.6.1.136");
    expect(doc.image_id).toBe("sha256:stubimageid0123456789abcdef");
    expect(doc.postgres_version).toContain("17.6-stub");
    expect(doc.tool_versions.docker).toContain("99.0-stub");
    expect(doc.tool_versions.psql).toContain("17.6-stub");
    expect(doc.tool_versions.pg_restore).toContain("17.6-stub");
    expect(doc.tool_versions.python3).toMatch(/Python 3/);
    expect(doc.drill_id).toMatch(/^drill_\d{8}_\d{6}Z_[0-9a-f]{8}$/);

    // The console parser accepts this document and derives health from it.
    const content = fs.readFileSync(
      path.join(
        evidence,
        files.find((f) => f.endsWith(".json"))!,
      ),
      "utf8",
    );
    const parsed = parseDrillEvidenceFile(content);
    expect(parsed).not.toBeNull();
    expect(
      deriveVaultHealthStatus({
        countsAvailable: true,
        lastDrillEvidence: parsed,
        nowMs: Date.now(),
      }),
    ).toBe("HEALTHY_OPTIMAL");

    // The container port was published loopback-only on a dynamic port,
    // and cleanup stopped and removed the container.
    const dockerLog = fs.readFileSync(path.join(runDir, "docker.log"), "utf8");
    expect(dockerLog).toContain("-p 127.0.0.1::5432");
    expect(dockerLog).not.toMatch(/(^|\s)-P(\s|$)/);
    expect(dockerLog).toContain("docker stop ");
    expect(dockerLog).toContain("docker rm ");
  });

  it("a failed restore cannot report SUCCESS even when queries find tables", () => {
    const { runDir, backups, evidence } = freshDirs();
    // db_cluster.dump forces the pg_restore path so PG_RESTORE_EXIT bites.
    const archive = buildFixture({ dir: backups, dumpName: "db_cluster.dump" });
    const { status } = runDrill(
      archive,
      evidence,
      { PG_RESTORE_EXIT: "1" },
      runDir,
    );
    expect(status).toBe(1);
    const doc = readEvidence(evidence);
    expect(doc.status).toBe("FAILURE");
    expect(doc.restore_exit).toBe(1);
    // The tables ARE there (the stub queries answer normally); the failed
    // restore still gates the verdict.
    expect(doc.table_count).toBe(150);
    expect(doc.tables_missing).toEqual([]);
    expect(doc.smoke_probe).toBe("not_run");
    const parsed = parseDrillEvidenceFile(JSON.stringify(doc));
    expect(parsed).not.toBeNull();
    expect(
      deriveVaultHealthStatus({
        countsAvailable: true,
        lastDrillEvidence: parsed,
        nowMs: Date.now(),
      }),
    ).toBe("DEGRADED");
  });

  it("a missing required table cannot report SUCCESS", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status } = runDrill(
      archive,
      evidence,
      { PSQL_MODE: "missing-table" },
      runDir,
    );
    expect(status).toBe(1);
    const doc = readEvidence(evidence);
    expect(doc.status).toBe("FAILURE");
    expect(doc.tables_missing).toEqual(["bookings"]);
    expect(doc.row_counts.bookings).toBeNull();
  });

  it("a failed measurement query is recorded as null, never zero", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status } = runDrill(
      archive,
      evidence,
      { PSQL_MODE: "fail-counts", PSQL_COUNT_FAIL_TABLE: "bookings" },
      runDir,
    );
    expect(status).toBe(1);
    const doc = readEvidence(evidence);
    expect(doc.status).toBe("FAILURE");
    expect(doc.tables_unverified).toEqual(["bookings"]);
    expect(doc.row_counts.bookings).toBeNull();
    expect(doc.row_counts.bookings).not.toBe(0);
    expect(doc.row_counts.companies).toBe(3);
  });

  it("a tampered archive aborts before any container work", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups, sidecar: "tampered" });
    const { status, output } = runDrill(archive, evidence, {}, runDir);
    expect(status).toBe(1);
    expect(output).toContain("checksum verification failed");
    expect(fs.readdirSync(evidence)).toEqual([]);
    const dockerLog = fs.readFileSync(path.join(runDir, "docker.log"), "utf8");
    expect(dockerLog).not.toContain("docker run ");
    expect(dockerLog).not.toContain("docker stop ");
    expect(dockerLog).not.toContain("docker rm ");
  });

  it("a missing sidecar cannot report SUCCESS", () => {
    const { runDir, backups, evidence } = freshDirs();
    // db_cluster.dump forces the pg_restore path so the marker assertion
    // is meaningful: pg_restore would have run had the refusal not fired.
    const archive = buildFixture({
      dir: backups,
      sidecar: "none",
      dumpName: "db_cluster.dump",
    });
    const marker = path.join(runDir, "pg_restore.marker");
    const { status } = runDrill(
      archive,
      evidence,
      { PG_RESTORE_MARKER: marker },
      runDir,
    );
    expect(status).toBe(1);
    const doc = readEvidence(evidence);
    expect(doc.status).toBe("FAILURE");
    expect(doc.checksum_verified).toBe("no_sidecar");
    expect(doc.restore_exit).not.toBe(0);
    // The restore script refused the unverified archive before pg_restore.
    expect(fs.existsSync(marker)).toBe(false);
  });

  it("a malformed sidecar aborts before any container work", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups, sidecar: "malformed" });
    const { status, output } = runDrill(archive, evidence, {}, runDir);
    expect(status).toBe(1);
    expect(output).toContain("malformed checksum sidecar");
    expect(fs.readdirSync(evidence)).toEqual([]);
    const dockerLog = fs.readFileSync(path.join(runDir, "docker.log"), "utf8");
    expect(dockerLog).not.toContain("docker run ");
  });

  it("a sidecar naming a different archive aborts before any container work", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups, sidecar: "wrong-file" });
    const { status, output } = runDrill(archive, evidence, {}, runDir);
    expect(status).toBe(1);
    expect(output).toContain("not the archive being checked");
    expect(fs.readdirSync(evidence)).toEqual([]);
    const dockerLog = fs.readFileSync(path.join(runDir, "docker.log"), "utf8");
    expect(dockerLog).not.toContain("docker run ");
  });

  it("a manifest/filename commit mismatch aborts before any container work", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({
      dir: backups,
      filenameSha: "aaaa1111",
      manifestSha: "bbbb2222",
    });
    const { status, output } = runDrill(archive, evidence, {}, runDir);
    expect(status).toBe(1);
    expect(output).toContain("disagrees with manifest commit");
    expect(fs.readdirSync(evidence)).toEqual([]);
    const dockerLog = fs.readFileSync(path.join(runDir, "docker.log"), "utf8");
    expect(dockerLog).not.toContain("docker run ");
  });

  it("a missing manifest aborts before any container work", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups, withManifest: false });
    const { status, output } = runDrill(archive, evidence, {}, runDir);
    expect(status).toBe(1);
    expect(output).toContain("no readable manifest.json");
    expect(fs.readdirSync(evidence)).toEqual([]);
    const dockerLog = fs.readFileSync(path.join(runDir, "docker.log"), "utf8");
    expect(dockerLog).not.toContain("docker run ");
  });

  it("two drills write distinct evidence and distinct drill ids", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const first = runDrill(archive, evidence, {}, runDir);
    const second = runDrill(archive, evidence, {}, runDir);
    expect(first.status).toBe(0);
    expect(second.status).toBe(0);
    const jsonFiles = fs
      .readdirSync(evidence)
      .filter((f) => f.startsWith("rehearsal_") && f.endsWith(".json"));
    expect(jsonFiles).toHaveLength(2);
    const ids = jsonFiles.map(
      (f) =>
        JSON.parse(fs.readFileSync(path.join(evidence, f), "utf8")).drill_id,
    );
    expect(new Set(ids).size).toBe(2);
  });

  it("the drill never inherits a production target from the environment", () => {
    const { runDir, backups, evidence } = freshDirs();
    // db_cluster.dump forces the pg_restore path so its argv is observable.
    const archive = buildFixture({ dir: backups, dumpName: "db_cluster.dump" });
    const argvLog = path.join(runDir, "pg_restore.argv");
    const { status } = runDrill(
      archive,
      evidence,
      {
        DATABASE_URL: "postgresql://user:pass@prod.example.com:5432/production",
        RESTORE_CONFIRM_TARGET: "production",
        PG_RESTORE_ARGV_LOG: argvLog,
      },
      runDir,
    );
    expect(status).toBe(0);
    const argv = fs.readFileSync(argvLog, "utf8");
    expect(argv).toContain("que_recovery_drill");
    expect(argv).not.toContain("production");
    expect(argv).not.toContain("prod.example.com");
  });

  it("cleanup runs when the drill is interrupted", async () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const env = drillEnv(
      {
        EVIDENCE_TARGET_DIR: evidence,
        PSQL_MODE: "never-ready",
      },
      runDir,
    );
    const child = spawn("bash", [drillScript, archive], {
      cwd: projectRoot,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let killed = false;
    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
      // Once the container is up and the readiness loop is running,
      // interrupt the drill.
      if (!killed && stdout.includes("Ephemeral PostgreSQL container on")) {
        killed = true;
        child.kill("SIGTERM");
      }
    });
    child.stderr?.on("data", () => {});
    const exitCode = await new Promise<number | null>((resolve) => {
      const guard = setTimeout(() => {
        child.kill("SIGKILL");
        resolve(null);
      }, 15000);
      child.on("exit", (code) => {
        clearTimeout(guard);
        resolve(code);
      });
    });
    expect(exitCode).toBe(143);
    const dockerLog = fs.readFileSync(path.join(runDir, "docker.log"), "utf8");
    expect(dockerLog).toContain("docker stop ");
    expect(dockerLog).toContain("docker rm ");
    expect(fs.readdirSync(evidence)).toEqual([]);
  }, 20000);
});
