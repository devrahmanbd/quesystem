/**
 * Deterministic drill-contract tests: scripts/ops/dr-restore-rehearsal.sh
 * under controlled command stubs (no docker daemon, no live database).
 *
 * The stubs replace docker, psql, and pg_restore with scripts that answer
 * canned results and record their invocations. A fake HTTP listener stands
 * in for the PostgREST + Kong data plane (it binds real loopback ports
 * and answers real curl requests, checking the anon key the drill sends),
 * and a fake application server stands in for the booted app (it checks
 * the Supabase URL the drill passes it). The drill's own verdict logic,
 * checksum/manifest validation, port binding, application-check
 * orchestration, evidence serialization, and cleanup are all exercised
 * for real. The Docker-backed integration drill remains separately
 * environment-dependent (see the skipped test in
 * dr-restore-rehearsal.test.ts).
 *
 * Negative controls: every failure case below asserts the drill reports
 * FAILURE (or aborts with no evidence) while the valid-path test proves
 * the same harness can produce SUCCESS — so a failure assertion cannot
 * pass merely because the harness is broken.
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach } from "vitest";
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
kill_listener() {
  if [ -n "\${LISTENER_PID_FILE:-}" ] && [ -f "$LISTENER_PID_FILE" ]; then
    pid="$(cat "$LISTENER_PID_FILE" 2>/dev/null || echo "")"
    if [ -n "$pid" ]; then kill "$pid" 2>/dev/null || true; fi
    rm -f "$LISTENER_PID_FILE"
  fi
}
case "$1" in
  --version) echo "Docker version 99.0-stub"; exit 0 ;;
  info) exit 0 ;;
  image) echo "sha256:stubimageid0123456789abcdef"; exit 0 ;;
  inspect) echo "running"; exit 0 ;;
  network)
    case "$2" in
      create) echo "stubnetworkid"; exit 0 ;;
      rm) exit 0 ;;
    esac
    exit 0 ;;
  port)
    if [ "\${DOCKER_PORT_MODE:-}" = "fail-kong" ]; then
      case "$2" in *kong*) exit 1 ;; esac
    fi
    if [ "\${DOCKER_PORT_MODE:-}" = "fail-pgrst" ]; then
      case "$2" in *pgrst*) exit 1 ;; esac
    fi
    case "$2" in
      *pgrst*) echo "127.0.0.1:35556"; exit 0 ;;
      *kong*) echo "127.0.0.1:35557"; exit 0 ;;
      *) echo "127.0.0.1:35555"; exit 0 ;;
    esac ;;
  run)
    last="\${@: -1}"
    if [[ "$last" == *postgrest/postgrest* ]] && [ -n "\${LISTENER_PY:-}" ]; then
      if [ -z "\${LISTENER_PID_FILE:-}" ] || [ ! -f "$LISTENER_PID_FILE" ]; then
        nohup python3 "$LISTENER_PY" >/dev/null 2>&1 &
        echo $! > "\${LISTENER_PID_FILE:?}"
      fi
    fi
    echo "stubcontainerid"; exit 0 ;;
  logs) exit 0 ;;
  stop|rm) kill_listener; exit 0 ;;
  *) exit 0 ;;
esac
`;

  // Fake PostgREST + Kong data plane: binds real loopback ports and
  // answers real curl requests. 35556 serves /plans (PostgREST);
  // 35557 serves /rest/v1/plans (Kong). Modes via the drill's env:
  // PGRST_MODE=fail -> 500; KONG_MODE=fail -> 500 on /rest/v1/*;
  // KONG_MODE=down -> the Kong port is never bound; PGRST_EXPECT_TOKEN
  // set -> the Authorization header must match or the answer is 401.
  const LISTENER_PY = `import json, os, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PGRST_MODE = os.environ.get("PGRST_MODE", "ok")
KONG_MODE = os.environ.get("KONG_MODE", "ok")
EXPECT_TOKEN = os.environ.get("PGRST_EXPECT_TOKEN", "")

class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        port = self.server.server_address[1]
        path = self.path
        if port == 35557:
            if not path.startswith("/rest/v1/"):
                self.send_response(404)
                self.end_headers()
                return
            if KONG_MODE == "fail":
                self.send_response(500)
                self.end_headers()
                self.wfile.write(b"kong fail")
                return
            path = path[len("/rest/v1"):]
        if EXPECT_TOKEN:
            auth = self.headers.get("Authorization", "")
            if auth != "Bearer " + EXPECT_TOKEN:
                self.send_response(401)
                self.end_headers()
                self.wfile.write(b"unauthorized")
                return
        if PGRST_MODE == "fail":
            self.send_response(500)
            self.end_headers()
            self.wfile.write(b"pgrst fail")
            return
        if path.startswith("/plans"):
            body = json.dumps([{"id": 1}]).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_response(404)
        self.end_headers()

servers = [ThreadingHTTPServer(("127.0.0.1", 35556), H)]
if KONG_MODE != "down":
    servers.append(ThreadingHTTPServer(("127.0.0.1", 35557), H))
threads = [threading.Thread(target=s.serve_forever, daemon=True) for s in servers]
for t in threads:
    t.start()
for t in threads:
    t.join()
`;

  // Fake application server: answers the health endpoint only when the
  // drill passed it the expected Supabase URL (the Kong address).
  // FAKE_APP_MODE=fail -> 500; =die -> exit before serving.
  const FAKE_APP_PY = `import json, os, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MODE = os.environ.get("FAKE_APP_MODE", "ok")
EXPECT_URL = os.environ.get("FAKE_APP_EXPECT_URL", "")
if MODE == "die":
    sys.exit(3)
HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "0"))

class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path == "/api/public/healthz":
            if MODE == "fail":
                self.send_response(500)
                self.end_headers()
                self.wfile.write(b"unhealthy")
                return
            if EXPECT_URL and os.environ.get("SUPABASE_URL", "") != EXPECT_URL:
                self.send_response(500)
                self.end_headers()
                self.wfile.write(b"wrong supabase url")
                return
            body = json.dumps({"status": "ok"}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_response(404)
        self.end_headers()

ThreadingHTTPServer((HOST, PORT), H).serve_forever()
`;

  const NODE_STUB = `#!/usr/bin/env bash
exec python3 "\${FAKE_APP_PY:?}" "$@"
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

  const listenerPidFile = path.join(tmpRoot, "listener.pid");
  const appFixtureDir = path.join(tmpRoot, "app-fixture");
  const kongFixture = path.join(tmpRoot, "kong-fixture.yml");
  const entrypointFixture = path.join(tmpRoot, "kong-entrypoint-fixture.sh");

  function killListener() {
    try {
      if (fs.existsSync(listenerPidFile)) {
        const pid = Number(fs.readFileSync(listenerPidFile, "utf8").trim());
        if (pid > 0) {
          try {
            process.kill(pid, "SIGKILL");
          } catch {
            // Already gone.
          }
        }
        fs.rmSync(listenerPidFile, { force: true });
      }
    } catch {
      // Ignore cleanup error.
    }
  }

  beforeAll(() => {
    // A crashed earlier run can leave a fake listener holding the fixed
    // stub ports; reclaim them so this run's listener binds cleanly.
    for (const pattern of ["listener\\.py", "fake-app\\.py"]) {
      try {
        execSync(`pkill -f "${pattern}"`, { stdio: "ignore" });
      } catch {
        // Nothing matched (pkill exits 1) — the ports are free.
      }
    }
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
    // The node stub lives OUTSIDE stubDir (which is first on PATH): only
    // the drill's Tier-2 launch may resolve node to the fake app server.
    const nodeStubPath = path.join(tmpRoot, "node-stub");
    writeFileSync(nodeStubPath, NODE_STUB);
    chmodSync(nodeStubPath, 0o755);
    writeFileSync(path.join(stubDir, "listener.py"), LISTENER_PY);
    writeFileSync(path.join(stubDir, "fake-app.py"), FAKE_APP_PY);
    // Tier-2 fixtures: the drill checks the app entry and the Kong
    // config exist; the stubs never read their contents.
    fs.mkdirSync(path.join(appFixtureDir, ".output", "server"), { recursive: true });
    writeFileSync(path.join(appFixtureDir, ".output", "server", "index.mjs"), "");
    writeFileSync(kongFixture, "# fixture kong config\n");
    writeFileSync(entrypointFixture, "#!/bin/sh\n# fixture kong entrypoint\n");
  });

  beforeEach(() => {
    killListener();
  });

  afterEach(() => {
    killListener();
  });

  afterAll(() => {
    killListener();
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
    const env: Record<string, string | undefined> = {
      ...rest,
      PATH: `${stubDir}:${process.env.PATH ?? ""}`,
      DOCKER_LOG: path.join(runDir, "docker.log"),
      LISTENER_PY: path.join(stubDir, "listener.py"),
      LISTENER_PID_FILE: listenerPidFile,
      FAKE_APP_PY: path.join(stubDir, "fake-app.py"),
      // Application-check defaults: every test runs the full drill
      // unless it overrides these. Short timeouts keep failure-path
      // tests fast; the poll loops still exercise the real logic.
      DR_APP_JWT_SECRET: "test-jwt-secret",
      DR_APP_ANON_KEY: "test-anon-key",
      PGRST_EXPECT_TOKEN: "test-anon-key",
      DR_APP_DIR: appFixtureDir,
      DR_KONG_CONFIG: kongFixture,
      DR_APP_NODE: path.join(tmpRoot, "node-stub"),
      FAKE_APP_EXPECT_URL: "http://127.0.0.1:35557",
      DR_PGRST_TIMEOUT_SECONDS: "3",
      DR_KONG_TIMEOUT_SECONDS: "3",
      DR_APP_TIMEOUT_SECONDS: "5",
    };
    for (const [key, value] of Object.entries(extra)) {
      if (value === undefined) {
        delete env[key];
      } else {
        env[key] = value;
      }
    }
    return env;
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
    expect(doc.schema_version).toBe(2);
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
    // The application check ran against the stub data plane and app
    // server: every tier passed, and the service recovery was measured.
    expect(doc.smoke_probe).toBe("passed");
    expect(doc.app_recovery).toBe("passed");
    expect(doc.app_check_detail).toEqual({
      postgrest: "passed",
      kong: "passed",
      app_server: "passed",
    });
    expect(typeof doc.service_recovery_seconds).toBe("number");
    expect(doc.service_recovery_seconds).toBeGreaterThanOrEqual(0);
    // No approved service-RTO target was supplied: no claim either way.
    expect(doc.service_rto_target_seconds).toBeNull();
    expect(doc.service_rto_compliant).toBeNull();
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

    // The container ports were published loopback-only on dynamic ports,
    // the private network was created and removed, and cleanup stopped
    // and removed the containers.
    const dockerLog = fs.readFileSync(path.join(runDir, "docker.log"), "utf8");
    expect(dockerLog).toContain("-p 127.0.0.1::5432");
    expect(dockerLog).toContain("-p 127.0.0.1::3000");
    expect(dockerLog).toContain("-p 127.0.0.1::8000");
    // The staging kong.yml uses expression routes: Kong must run with
    // the expressions router or it exits 1 on the declarative config.
    expect(dockerLog).toContain("KONG_ROUTER_FLAVOR=expressions");
    // The stack runs Kong Inc.'s image, not the short-name image: only
    // kong/kong ships /entrypoint.sh, which the stack entrypoint execs.
    expect(dockerLog).toContain("kong/kong:3.9.1");
    expect(dockerLog).not.toMatch(/(^|\s)-P(\s|$)/);
    expect(dockerLog).toContain("docker network create ");
    expect(dockerLog).toContain("docker network rm ");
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
    // restore still gates the verdict. The application check passed
    // against the stub data plane: the two outcomes stay separate.
    expect(doc.table_count).toBe(150);
    expect(doc.tables_missing).toEqual([]);
    expect(doc.app_recovery).toBe("passed");
    expect(doc.smoke_probe).toBe("passed");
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
  }, 20000);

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

  it("records service-RTO compliance only against an approved target", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status } = runDrill(
      archive,
      evidence,
      { DR_SERVICE_RTO_TARGET_SECONDS: "300" },
      runDir,
    );
    expect(status).toBe(0);
    const doc = readEvidence(evidence);
    expect(doc.service_rto_target_seconds).toBe(300);
    expect(doc.service_rto_compliant).toBe(true);
  });

  it("rejects an invalid service-RTO target before any container work", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status, output } = runDrill(
      archive,
      evidence,
      { DR_SERVICE_RTO_TARGET_SECONDS: "0" },
      runDir,
    );
    expect(status).toBe(1);
    expect(output).toContain("positive integer");
    expect(fs.readdirSync(evidence)).toEqual([]);
    // Docker was never invoked at all: the stub log was never created.
    expect(fs.existsSync(path.join(runDir, "docker.log"))).toBe(false);
  });

  it("an explicitly skipped application check is recorded as not_run", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status } = runDrill(archive, evidence, { DR_APP_CHECK: "0" }, runDir);
    expect(status).toBe(0);
    const doc = readEvidence(evidence);
    expect(doc.status).toBe("SUCCESS");
    expect(doc.app_recovery).toBe("not_run");
    expect(doc.app_check_detail).toEqual({
      postgrest: "not_run",
      kong: "not_configured",
      app_server: "not_configured",
    });
    expect(doc.service_recovery_seconds).toBeNull();
    expect(doc.service_rto_compliant).toBeNull();
    expect(doc.smoke_probe).toBe("not_run");
    const dockerLog = fs.readFileSync(path.join(runDir, "docker.log"), "utf8");
    expect(dockerLog).not.toContain("postgrest/postgrest");
    expect(dockerLog).not.toContain("kong/kong:3.9.1");
  });

  it("a data-plane-only drill passes without the application server configured", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status } = runDrill(
      archive,
      evidence,
      { DR_APP_DIR: undefined, DR_KONG_CONFIG: undefined },
      runDir,
    );
    expect(status).toBe(0);
    const doc = readEvidence(evidence);
    expect(doc.app_recovery).toBe("passed");
    expect(doc.app_check_detail).toEqual({
      postgrest: "passed",
      kong: "not_configured",
      app_server: "not_configured",
    });
    expect(typeof doc.service_recovery_seconds).toBe("number");
  });

  it("a failed data plane fails the drill without rewriting the database verdict", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status } = runDrill(archive, evidence, { PGRST_MODE: "fail" }, runDir);
    expect(status).toBe(1);
    const doc = readEvidence(evidence);
    // The database restore succeeded; the application check did not.
    expect(doc.status).toBe("SUCCESS");
    expect(doc.restore_exit).toBe(0);
    expect(doc.table_count).toBe(150);
    expect(doc.app_recovery).toBe("failed");
    expect(doc.app_check_detail).toEqual({
      postgrest: "failed",
      kong: "not_run",
      app_server: "not_run",
    });
    expect(doc.service_recovery_seconds).toBeNull();
    expect(doc.smoke_probe).toBe("failed");
    // The document parses (the database fields are consistent); vault
    // health is database-scoped and the console shows the failed
    // application check separately.
    const parsed = parseDrillEvidenceFile(JSON.stringify(doc));
    expect(parsed).not.toBeNull();
    expect(parsed).toMatchObject({ status: "SUCCESS", appRecovery: "failed" });
    expect(
      deriveVaultHealthStatus({
        countsAvailable: true,
        lastDrillEvidence: parsed,
        nowMs: Date.now(),
      }),
    ).toBe("HEALTHY_OPTIMAL");
  });

  it("a failed Kong tier fails the drill while the data plane passes", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status } = runDrill(archive, evidence, { KONG_MODE: "fail" }, runDir);
    expect(status).toBe(1);
    const doc = readEvidence(evidence);
    expect(doc.status).toBe("SUCCESS");
    expect(doc.app_recovery).toBe("failed");
    expect(doc.app_check_detail).toEqual({
      postgrest: "passed",
      kong: "failed",
      app_server: "not_run",
    });
  });

  it("an unreachable Kong fails the drill", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status } = runDrill(archive, evidence, { KONG_MODE: "down" }, runDir);
    expect(status).toBe(1);
    const doc = readEvidence(evidence);
    expect(doc.app_recovery).toBe("failed");
    expect(doc.app_check_detail.kong).toBe("failed");
    expect(doc.app_check_detail.postgrest).toBe("passed");
  });

  it("a failed application server fails the drill and preserves its log", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status } = runDrill(
      archive,
      evidence,
      { FAKE_APP_MODE: "fail" },
      runDir,
    );
    expect(status).toBe(1);
    const doc = readEvidence(evidence);
    expect(doc.app_recovery).toBe("failed");
    expect(doc.app_check_detail).toEqual({
      postgrest: "passed",
      kong: "passed",
      app_server: "failed",
    });
    const logs = fs
      .readdirSync(evidence)
      .filter((f) => f.startsWith("app_") && f.endsWith(".log"));
    expect(logs).toHaveLength(1);
  }, 20000);

  it("an application server that exits early fails the drill", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status } = runDrill(archive, evidence, { FAKE_APP_MODE: "die" }, runDir);
    expect(status).toBe(1);
    const doc = readEvidence(evidence);
    expect(doc.app_recovery).toBe("failed");
    expect(doc.app_check_detail.app_server).toBe("failed");
  });

  it("a missing JWT secret fails the application check before launching PostgREST", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status } = runDrill(
      archive,
      evidence,
      { DR_APP_JWT_SECRET: undefined },
      runDir,
    );
    expect(status).toBe(1);
    const doc = readEvidence(evidence);
    expect(doc.app_recovery).toBe("failed");
    expect(doc.app_check_detail.postgrest).toBe("failed");
    const dockerLog = fs.readFileSync(path.join(runDir, "docker.log"), "utf8");
    expect(dockerLog).not.toContain("postgrest/postgrest");
  });

  it("a wrong anon key is rejected by the data plane", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status } = runDrill(
      archive,
      evidence,
      { PGRST_EXPECT_TOKEN: "someone-else" },
      runDir,
    );
    expect(status).toBe(1);
    const doc = readEvidence(evidence);
    expect(doc.app_recovery).toBe("failed");
    expect(doc.app_check_detail.postgrest).toBe("failed");
  });

  it("DR_KEEP_CONTAINERS leaves drill containers running", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status } = runDrill(
      archive,
      evidence,
      { DR_KEEP_CONTAINERS: "1" },
      runDir,
    );
    expect(status).toBe(0);
    const dockerLog = fs.readFileSync(path.join(runDir, "docker.log"), "utf8");
    expect(dockerLog).not.toContain("docker stop ");
    expect(dockerLog).not.toContain("docker rm ");
    expect(dockerLog).not.toContain("docker network rm ");
  });

  it("entrypoint mode mounts the template and passes keys via an env file", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status } = runDrill(
      archive,
      evidence,
      { DR_KONG_ENTRYPOINT: entrypointFixture },
      runDir,
    );
    expect(status).toBe(0);
    const doc = readEvidence(evidence);
    expect(doc.app_recovery).toBe("passed");
    const dockerLog = fs.readFileSync(path.join(runDir, "docker.log"), "utf8");
    expect(dockerLog).toContain("/home/kong/temp.yml");
    expect(dockerLog).toContain("/home/kong/kong-entrypoint.sh");
    expect(dockerLog).toContain("--entrypoint");
    expect(dockerLog).toContain("--env-file");
    // The substitution keys travel via the env file, never on argv.
    expect(dockerLog).not.toContain("test-anon-key");
  });

  it("a missing entrypoint file fails the Kong tier without launching it", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status, output } = runDrill(
      archive,
      evidence,
      { DR_KONG_ENTRYPOINT: path.join(runDir, "no-such-entrypoint.sh") },
      runDir,
    );
    expect(status).toBe(1);
    expect(output).toContain("DR_KONG_ENTRYPOINT file not found");
    const doc = readEvidence(evidence);
    expect(doc.status).toBe("SUCCESS");
    expect(doc.app_recovery).toBe("failed");
    expect(doc.app_check_detail).toEqual({
      postgrest: "passed",
      kong: "failed",
      app_server: "not_run",
    });
    const dockerLog = fs.readFileSync(path.join(runDir, "docker.log"), "utf8");
    expect(dockerLog).not.toContain("kong/kong:3.9.1");
  });

  it("a failed Kong port query fails the tier with evidence, not a silent abort", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status, output } = runDrill(
      archive,
      evidence,
      { DOCKER_PORT_MODE: "fail-kong" },
      runDir,
    );
    expect(status).toBe(1);
    expect(output).toContain("Kong port is not bound to 127.0.0.1");
    const doc = readEvidence(evidence);
    expect(doc.status).toBe("SUCCESS");
    expect(doc.app_recovery).toBe("failed");
    expect(doc.app_check_detail.kong).toBe("failed");
  });

  it("a failed PostgREST port query fails the tier with evidence, not a silent abort", () => {
    const { runDir, backups, evidence } = freshDirs();
    const archive = buildFixture({ dir: backups });
    const { status, output } = runDrill(
      archive,
      evidence,
      { DOCKER_PORT_MODE: "fail-pgrst" },
      runDir,
    );
    expect(status).toBe(1);
    expect(output).toContain("PostgREST port is not bound to 127.0.0.1");
    const doc = readEvidence(evidence);
    expect(doc.status).toBe("SUCCESS");
    expect(doc.app_recovery).toBe("failed");
    expect(doc.app_check_detail).toEqual({
      postgrest: "failed",
      kong: "not_run",
      app_server: "not_run",
    });
  });
});
