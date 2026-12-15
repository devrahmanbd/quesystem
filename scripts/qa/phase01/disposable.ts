/**
 * Disposable local stack for the Phase 01 / Q1 / Q2 QA harnesses.
 *
 * Staging was removed 2026-12-05, so the acceptance runner now stands
 * up the repository's disposable environment itself — the same shape
 * the release gate uses (.github/actions/disposable-que):
 *   1. `supabase start` (CLI pinned to the gate's version) applying
 *      the repository migration chain to a throwaway local stack;
 *   2. tests/scripts/seed-ci.ts fixture verification;
 *   3. `bun run build:node` with browser Supabase values pointing at
 *      the loopback proxy origin;
 *   4. the Node app server + scripts/ci/que-loopback-proxy.mjs, so
 *      the browser reaches app and Supabase on one loopback origin.
 *
 * Everything binds 127.0.0.1 only, on QA-specific ports that never
 * collide with production (8013) or the retired staging stack (8011).
 * A stack this process started is stopped again on cleanup unless
 * --keep-stack was passed; a kept stack writes stack.env (0600) so
 * later runs (phase01 again, Q1, Q2) reuse the same environment, and
 * `bun scripts/qa/phase01/run.ts --stop-stack` tears it down.
 *
 * An externally supplied disposable stack (QUE_QA_ENV_FILE or
 * QUE_QA_SUPABASE_URL, e.g. the CI disposable stack) is validated by
 * env.ts and never started or stopped here.
 */
import { execFileSync, spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DISPOSABLE_PROJECT_ID,
  QaIdentityError,
  assertDisposableIdentity,
  hasExternalQaEnv,
  isLoopbackHost,
  loadEnvFile,
  probeDisposableDatabase,
  qaEnvFromValues,
  resolveQaEnv,
  type QaEnv,
} from "./env";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, "..", "..", "..");

/** Supabase CLI version pinned by .github/actions/disposable-que. */
export const SUPABASE_CLI_VERSION = "2.45.5";

export interface DisposableStack {
  env: QaEnv;
  /** True when this process started the stack (and may stop it). */
  owned: boolean;
  /** True when an already-running kept stack was reused. */
  reused: boolean;
  stackDir: string;
  /** Stop app, proxy and Supabase; no-op for external/reused stacks. */
  cleanup: () => Promise<void>;
}

export interface EnsureStackOptions {
  log: (msg: string) => void;
  /** Leave a stack this process started running (writes stack.env). */
  keepStack?: boolean;
  /** Q2-style API-only runs may skip building/starting the app. */
  needApp?: boolean;
}

function stackDirPath(): string {
  return (
    process.env.QUE_QA_STACK_DIR?.trim() ||
    path.join(REPO_ROOT, "tests", ".artifacts", "phase01-stack")
  );
}

function portFromEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const port = Number(raw);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new QaIdentityError(`${name} is not a valid port. Refusing to continue.`);
  }
  return port;
}

interface StackPorts {
  qaPort: number;
  appPort: number;
  supabasePort: number;
  dbPort: number;
}

function resolvePorts(): StackPorts {
  const qaPort = portFromEnv("QUE_QA_PORT", 3222);
  const supabasePort = portFromEnv("QUE_QA_SUPABASE_PORT", 55421);
  return {
    qaPort,
    appPort: portFromEnv("QUE_QA_APP_PORT", qaPort + 1),
    supabasePort,
    dbPort: portFromEnv("QUE_QA_DB_PORT", supabasePort + 1),
  };
}

function pidOnPort(port: number): number | null {
  try {
    const out = execFileSync("ss", ["-tlnp"], { encoding: "utf8" });
    for (const line of out.split("\n")) {
      if (new RegExp(`127\\.0\\.0\\.1:${port}\\s|\\[::1\\]:${port}\\s|\\*:${port}\\s`).test(line)) {
        const m = line.match(/pid=(\d+)/);
        if (m) return Number(m[1]);
      }
    }
  } catch {
    // ss unavailable — treated as "no listener we can identify".
  }
  return null;
}

function processCwd(pid: number): string {
  try {
    return fs.readlinkSync(`/proc/${pid}/cwd`);
  } catch {
    return "";
  }
}

function processCmdline(pid: number): string {
  try {
    return fs.readFileSync(`/proc/${pid}/cmdline`, "utf8").replace(/\0/g, " ");
  } catch {
    return "";
  }
}

export async function healthzOk(baseUrl: string): Promise<boolean> {
  try {
    const url = new URL("/api/public/healthz", baseUrl);
    if (!isLoopbackHost(url.hostname)) return false;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return false;
    const body = (await res.json()) as { status?: string; db?: string };
    return body.status === "ok" && body.db === "ok";
  } catch {
    return false;
  }
}

function gitHeadSha(): string {
  return execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO_ROOT, encoding: "utf8" }).trim();
}

function runSync(
  cmd: string,
  args: string[],
  opts: { cwd?: string; env?: NodeJS.ProcessEnv; logFile?: string; timeoutMs?: number },
): string {
  const result = spawnSyncCapture(cmd, args, opts);
  if (result.status !== 0) {
    const tail = result.output.split("\n").slice(-40).join("\n");
    throw new Error(
      `${cmd} ${args.join(" ")} failed with exit ${result.status}` +
        (opts.logFile ? ` (full log: ${opts.logFile})` : "") +
        `\n${tail}`,
    );
  }
  return result.output;
}

function spawnSyncCapture(
  cmd: string,
  args: string[],
  opts: { cwd?: string; env?: NodeJS.ProcessEnv; logFile?: string; timeoutMs?: number },
): { status: number | null; output: string; stdout: string } {
  // Synchronous capture keeps stack bring-up linear and fail-closed.
  const result = spawnSync(cmd, args, {
    cwd: opts.cwd ?? REPO_ROOT,
    env: opts.env ?? process.env,
    encoding: "utf8",
    timeout: opts.timeoutMs ?? 15 * 60_000,
    maxBuffer: 64 * 1024 * 1024,
  });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  if (opts.logFile) fs.writeFileSync(opts.logFile, output, { mode: 0o600 });
  return { status: result.status, output, stdout: result.stdout ?? "" };
}

/**
 * Resolve the Supabase CLI: QUE_SUPABASE_CLI, then PATH, then a pinned
 * release binary cached under the stack directory (downloaded once
 * from the official GitHub release, checksum-verified when the
 * release publishes checksums).
 */
async function resolveSupabaseCli(stackDir: string, log: (m: string) => void): Promise<string> {
  const explicit = process.env.QUE_SUPABASE_CLI?.trim();
  if (explicit) return explicit;
  try {
    const found = execFileSync("which", ["supabase"], { encoding: "utf8" }).trim();
    if (found) return found;
  } catch {
    // Not on PATH — fall through to the pinned download.
  }
  const binDir = path.join(stackDir, "bin");
  const cached = path.join(binDir, "supabase");
  if (fs.existsSync(cached)) return cached;
  const arch = process.arch === "arm64" ? "arm64" : "amd64";
  const platform = process.platform === "darwin" ? "darwin" : "linux";
  const asset = `supabase_${platform}_${arch}.tar.gz`;
  const base = `https://github.com/supabase/cli/releases/download/v${SUPABASE_CLI_VERSION}`;
  log(`stack: downloading Supabase CLI v${SUPABASE_CLI_VERSION} (${asset})`);
  fs.mkdirSync(binDir, { recursive: true });
  const res = await fetch(`${base}/${asset}`, { signal: AbortSignal.timeout(180_000) });
  if (!res.ok) throw new Error(`Supabase CLI download failed: HTTP ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  // Verify against the release checksums BEFORE anything downloaded is
  // written to disk or executed; unverifiable downloads are refused.
  const sumsRes = await fetch(`${base}/supabase_${SUPABASE_CLI_VERSION}_checksums.txt`, {
    signal: AbortSignal.timeout(60_000),
  });
  if (!sumsRes.ok) {
    throw new Error("Supabase CLI checksums unavailable. Refusing unverified download.");
  }
  const sums = await sumsRes.text();
  const line = sums.split("\n").find((l) => l.trim().endsWith(asset));
  if (!line) {
    throw new Error("Supabase CLI checksum entry missing. Refusing unverified download.");
  }
  const expected = line.trim().split(/\s+/)[0];
  const actual = createHash("sha256").update(bytes).digest("hex");
  if (actual !== expected) {
    throw new Error("Supabase CLI download checksum mismatch. Refusing to run it.");
  }
  log("stack: Supabase CLI checksum verified");
  const extract = spawnSync("tar", ["xzf", "-", "-C", binDir, "supabase"], { input: bytes });
  if (extract.status !== 0) throw new Error("Supabase CLI extraction failed.");
  fs.chmodSync(cached, 0o755);
  return cached;
}

function writeSupabaseConfig(stackDir: string, ports: StackPorts, baseUrl: string): void {
  const supabaseDir = path.join(stackDir, "supabase");
  fs.mkdirSync(supabaseDir, { recursive: true });
  const migrationsLink = path.join(supabaseDir, "migrations");
  const migrationsTarget = path.join(REPO_ROOT, "supabase", "migrations");
  try {
    if (fs.readlinkSync(migrationsLink) !== migrationsTarget) {
      fs.rmSync(migrationsLink, { recursive: true, force: true });
      fs.symlinkSync(migrationsTarget, migrationsLink, "dir");
    }
  } catch {
    fs.rmSync(migrationsLink, { recursive: true, force: true });
    fs.symlinkSync(migrationsTarget, migrationsLink, "dir");
  }
  const config = [
    `project_id = "${DISPOSABLE_PROJECT_ID}"`,
    "",
    "[api]",
    `port = ${ports.supabasePort}`,
    'schemas = ["public", "graphql_public"]',
    'extra_search_path = ["public", "extensions"]',
    "max_rows = 1000",
    "",
    "[db]",
    `port = ${ports.dbPort}`,
    "major_version = 17",
    "",
    "[db.seed]",
    "enabled = false",
    "",
    "[auth]",
    `site_url = "${baseUrl}"`,
    `additional_redirect_urls = ["${baseUrl}"]`,
    "enable_signup = true",
    "minimum_password_length = 6",
    "",
    "[auth.email]",
    "enable_signup = true",
    "enable_confirmations = false",
    "double_confirm_changes = true",
    "secure_password_change = true",
    "",
    // Repo provider-protection keys (supabase/config.toml) at
    // fixture-safe values: many personas sign in from one loopback IP.
    "[auth.rate_limit]",
    "email_sent = 1000",
    "sms_sent = 1000",
    "anonymous_users = 1000",
    "token_refresh = 10000",
    "sign_in_sign_ups = 1000",
    "token_verifications = 1000",
    "web3 = 1000",
    "",
    "[auth.mfa.totp]",
    "enroll_enabled = true",
    "verify_enabled = true",
    "",
    "[storage]",
    "enabled = true",
    "",
    "[realtime]",
    "enabled = true",
    "",
  ].join("\n");
  fs.writeFileSync(path.join(supabaseDir, "config.toml"), config);
}

interface SupabaseStatus {
  API_URL?: string;
  ANON_KEY?: string;
  SERVICE_ROLE_KEY?: string;
}

function supabaseStatus(cli: string, stackDir: string): SupabaseStatus | null {
  const result = spawnSyncCapture(cli, ["status", "--workdir", stackDir, "-o", "json"], {
    timeoutMs: 60_000,
  });
  if (result.status !== 0) return null;
  // Parse stdout only: the CLI prints its version notice to stderr,
  // which would corrupt the JSON if the streams were merged.
  const start = result.stdout.indexOf("{");
  const end = result.stdout.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(result.stdout.slice(start, end + 1)) as SupabaseStatus;
  } catch {
    return null;
  }
}

function readPidFile(stackDir: string, name: string): number | null {
  try {
    const pid = Number(fs.readFileSync(path.join(stackDir, `${name}.pid`), "utf8").trim());
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

function killOwnedProcess(stackDir: string, name: string, log: (m: string) => void): void {
  const pid = readPidFile(stackDir, name);
  if (!pid) return;
  try {
    process.kill(pid, 0);
  } catch {
    return; // Already stopped (e.g. its parent unit exited).
  }
  const cmdline = processCmdline(pid);
  if (!cmdline.trim()) return; // Zombie or already stopped.
  const cwd = processCwd(pid);
  const ours =
    cwd === REPO_ROOT &&
    (cmdline.includes(".output/server/index.mjs") || cmdline.includes("que-loopback-proxy.mjs"));
  if (!ours) {
    log(`stack: pid ${pid} (${name}) is not this worktree's process; leaving it alone`);
    return;
  }
  try {
    process.kill(pid, "SIGTERM");
    log(`stack: stopped ${name} pid ${pid}`);
  } catch {
    // Already gone.
  }
}

/** Tear down a kept stack (app, proxy, Supabase, env file). */
export async function stopDisposableStack(log: (msg: string) => void): Promise<void> {
  const stackDir = stackDirPath();
  killOwnedProcess(stackDir, "que-proxy", log);
  killOwnedProcess(stackDir, "que-node", log);
  await new Promise((r) => setTimeout(r, 1_500));
  const cli = await resolveSupabaseCli(stackDir, log).catch(() => null);
  if (cli) {
    const result = spawnSyncCapture(cli, ["stop", "--workdir", stackDir, "--no-backup"], {
      logFile: path.join(stackDir, "supabase-stop.log"),
      timeoutMs: 5 * 60_000,
    });
    log(`stack: supabase stop exit ${result.status}`);
  }
  for (const name of ["stack.env", "que-proxy.pid", "que-node.pid"]) {
    fs.rmSync(path.join(stackDir, name), { force: true });
  }
}

async function tryReuseKeptStack(
  stackDir: string,
  needApp: boolean,
  log: (m: string) => void,
): Promise<QaEnv | null> {
  const envPath = path.join(stackDir, "stack.env");
  if (!fs.existsSync(envPath)) return null;
  let env: QaEnv;
  try {
    env = qaEnvFromValues(loadEnvFile(envPath), envPath);
    assertDisposableIdentity(env);
    await probeDisposableDatabase(env);
  } catch {
    return null;
  }
  if (needApp && !(await healthzOk(env.baseUrl))) return null;
  // The running build must match this checkout, or specs would test
  // stale code. The stamp is written at build time by startStack.
  if (needApp) {
    try {
      const stamp = JSON.parse(
        fs.readFileSync(path.join(stackDir, "build-stamp.json"), "utf8"),
      ) as { sha?: string; baseUrl?: string };
      if (stamp.sha !== gitHeadSha() || stamp.baseUrl !== env.baseUrl) return null;
    } catch {
      return null;
    }
  }
  log(`stack: reusing kept disposable stack at ${env.baseUrl} (supabase ${env.supabaseUrl})`);
  return env;
}

export async function ensureDisposableStack(opts: EnsureStackOptions): Promise<DisposableStack> {
  const log = opts.log;
  const needApp = opts.needApp ?? true;
  const stackDir = stackDirPath();

  if (hasExternalQaEnv()) {
    const env = resolveQaEnv();
    assertDisposableIdentity(env);
    await probeDisposableDatabase(env);
    if (needApp && !(await healthzOk(env.baseUrl))) {
      throw new Error(
        `External disposable stack app at ${env.baseUrl} is not healthy ` +
          "(/api/public/healthz). Refusing to run against it.",
      );
    }
    log(`stack: using externally supplied disposable stack at ${env.baseUrl}`);
    return { env, owned: false, reused: true, stackDir, cleanup: async () => {} };
  }

  const reused = await tryReuseKeptStack(stackDir, needApp, log);
  if (reused) {
    return { env: reused, owned: false, reused: true, stackDir, cleanup: async () => {} };
  }

  const ports = resolvePorts();
  const baseUrl = `http://127.0.0.1:${ports.qaPort}`;
  const supabaseUrl = `http://127.0.0.1:${ports.supabasePort}`;
  fs.mkdirSync(stackDir, { recursive: true });
  const cli = await resolveSupabaseCli(stackDir, log);
  writeSupabaseConfig(stackDir, ports, baseUrl);
  // A previous --keep-stack (or interrupted) run may have left the
  // disposable Supabase running without a usable stack.env; adopt it
  // when its API identity matches the requested loopback target.
  const priorStatus = supabaseStatus(cli, stackDir);
  const adoptSupabase = priorStatus?.API_URL === supabaseUrl;
  if (adoptSupabase) {
    log(`stack: adopting already-running disposable Supabase at ${supabaseUrl}`);
  }
  for (const [label, port] of [
    ["QA proxy", ports.qaPort],
    ["app", ports.appPort],
    ...(adoptSupabase
      ? []
      : ([
          ["Supabase API", ports.supabasePort],
          ["Supabase DB", ports.dbPort],
        ] as const)),
  ] as const) {
    const pid = pidOnPort(port);
    if (pid !== null) {
      throw new Error(
        `${label} port ${port} is held by pid ${pid} (cwd ${processCwd(pid) || "unknown"}), ` +
          "which is not a kept QA stack. Refusing to disturb it; set QUE_QA_PORT / " +
          "QUE_QA_SUPABASE_PORT to free loopback ports.",
      );
    }
  }

  const children: ChildProcess[] = [];
  let started = false;
  const cleanup = async (): Promise<void> => {
    if (opts.keepStack) {
      log(
        `stack: kept running (--keep-stack); env file ${path.join(stackDir, "stack.env")}; ` +
          "stop it with: bun scripts/qa/phase01/run.ts --stop-stack",
      );
      return;
    }
    for (const child of children) {
      if (child.pid && !child.killed) {
        try {
          process.kill(child.pid, "SIGTERM");
        } catch {
          // Already gone.
        }
      }
    }
    await stopDisposableStack(log);
  };

  try {
    if (!adoptSupabase) {
      log(
        `stack: starting disposable Supabase (project ${DISPOSABLE_PROJECT_ID}, ` +
          `api ${supabaseUrl}, db 127.0.0.1:${ports.dbPort})`,
      );
      runSync(
        cli,
        [
          "start",
          "--workdir",
          stackDir,
          "-x",
          "studio,imgproxy,edge-runtime,logflare,vector,supavisor,postgres-meta,mailpit",
        ],
        { logFile: path.join(stackDir, "supabase-start.log"), timeoutMs: 20 * 60_000 },
      );
    }
    started = true;
    const status = supabaseStatus(cli, stackDir);
    if (!status?.API_URL || !status.ANON_KEY || !status.SERVICE_ROLE_KEY) {
      throw new Error("Disposable Supabase status did not return API URL and keys.");
    }
    if (status.API_URL !== supabaseUrl) {
      throw new Error(
        `Disposable Supabase API URL ${status.API_URL} does not match the ` +
          `requested loopback target ${supabaseUrl}. Refusing.`,
      );
    }

    const cronSecret = randomBytes(24).toString("hex");
    const integrationSecret = randomBytes(32).toString("hex");
    const values: Record<string, string> = {
      SUPABASE_URL: supabaseUrl,
      SUPABASE_PUBLISHABLE_KEY: status.ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
      SUPABASE_PROJECT_ID: DISPOSABLE_PROJECT_ID,
      VITE_SUPABASE_URL: baseUrl,
      VITE_SUPABASE_PUBLISHABLE_KEY: status.ANON_KEY,
      VITE_SUPABASE_PROJECT_ID: DISPOSABLE_PROJECT_ID,
      BASE_URL: baseUrl,
      SITE_URL: baseUrl,
      PUBLIC_SITE_URL: baseUrl,
      QUE_QA_PORT: String(ports.qaPort),
      QUE_QA_APP_PORT: String(ports.appPort),
      QUE_QA_SUPABASE_PORT: String(ports.supabasePort),
      NOTIFICATIONS_CRON_SECRET: cronSecret,
      INTEGRATION_SECRET_KEY: integrationSecret,
    };
    const envPath = path.join(stackDir, "stack.env");
    fs.writeFileSync(
      envPath,
      Object.entries(values)
        .map(([k, v]) => `${k}=${v}`)
        .join("\n") + "\n",
      { mode: 0o600 },
    );
    const env = qaEnvFromValues(values, envPath);
    assertDisposableIdentity(env);
    await probeDisposableDatabase(env);

    log("stack: verifying disposable fixtures (tests/scripts/seed-ci.ts)");
    runSync("bun", ["run", "tests/scripts/seed-ci.ts"], {
      env: { ...process.env, ...values },
      logFile: path.join(stackDir, "seed-ci.log"),
      timeoutMs: 5 * 60_000,
    });

    if (needApp) {
      const sha = gitHeadSha();
      const stampPath = path.join(stackDir, "build-stamp.json");
      const fingerprint = createHash("sha256")
        .update(`${sha}|${baseUrl}|${status.ANON_KEY}`)
        .digest("hex");
      let stampOk = false;
      try {
        const stamp = JSON.parse(fs.readFileSync(stampPath, "utf8")) as {
          fingerprint?: string;
        };
        stampOk =
          stamp.fingerprint === fingerprint &&
          fs.existsSync(path.join(REPO_ROOT, ".output", "server", "index.mjs"));
      } catch {
        stampOk = false;
      }
      if (!stampOk) {
        log("stack: building app for the disposable stack (bun run build:node)");
        runSync("bun", ["run", "build:node"], {
          env: { ...process.env, ...values },
          logFile: path.join(stackDir, "build.log"),
          timeoutMs: 20 * 60_000,
        });
        fs.writeFileSync(
          stampPath,
          JSON.stringify({ sha, baseUrl, fingerprint, builtAt: new Date().toISOString() }, null, 2),
        );
      } else {
        log(`stack: reusing build of ${sha.slice(0, 8)} for ${baseUrl}`);
      }

      const appLog = fs.openSync(path.join(stackDir, "que-node.log"), "a");
      const app = spawn("node", [".output/server/index.mjs"], {
        cwd: REPO_ROOT,
        env: {
          ...process.env,
          ...values,
          PORT: String(ports.appPort),
          HOST: "127.0.0.1",
          RUNTIME: "node",
          NODE_ENV: "production",
        },
        detached: true,
        stdio: ["ignore", appLog, appLog],
      });
      app.unref();
      children.push(app);
      if (app.pid) fs.writeFileSync(path.join(stackDir, "que-node.pid"), `${app.pid}\n`);

      const proxyLog = fs.openSync(path.join(stackDir, "que-proxy.log"), "a");
      const proxy = spawn("node", ["scripts/ci/que-loopback-proxy.mjs"], {
        cwd: REPO_ROOT,
        env: {
          ...process.env,
          QUE_PROXY_PORT: String(ports.qaPort),
          QUE_APP_PORT: String(ports.appPort),
          QUE_SUPABASE_PORT: String(ports.supabasePort),
        },
        detached: true,
        stdio: ["ignore", proxyLog, proxyLog],
      });
      proxy.unref();
      children.push(proxy);
      if (proxy.pid) fs.writeFileSync(path.join(stackDir, "que-proxy.pid"), `${proxy.pid}\n`);

      const deadline = Date.now() + 120_000;
      let healthy = false;
      while (Date.now() < deadline) {
        if (await healthzOk(baseUrl)) {
          healthy = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 2_000));
      }
      if (!healthy) {
        throw new Error(
          `Disposable app did not become healthy at ${baseUrl} within 120s; ` +
            `see ${path.join(stackDir, "que-node.log")}`,
        );
      }
      log(`stack: disposable app healthy at ${baseUrl}`);
    }

    return { env, owned: true, reused: false, stackDir, cleanup };
  } catch (err) {
    if (started && !opts.keepStack) {
      await cleanup().catch(() => {});
    }
    throw err;
  }
}
