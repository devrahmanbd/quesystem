/**
 * Capture Matrix runner — Phase 9.2.
 *
 * Photographs every row of the §9.2 capture matrix (`CAPTURE_MATRICES` in
 * `src/lib/capture-matrix.ts`) against the seeded non-production tenant
 * and writes `tests/.artifacts/capture-matrix.json` alongside the frames
 * in `tests/.artifacts/screenshots/capture-matrix/`.
 *
 * Design rules (why this is not a naive screenshot loop):
 *   1. It iterates the CONTRACT, not an ad-hoc list — adding a surface to
 *      `CAPTURE_MATRICES` automatically adds its captures. An invented
 *      surface cannot reach the output: the runner validates every row
 *      against the contract at startup.
 *   2. The three TODO-mandated viewports are driven from the contract's
 *      `CAPTURE_MATRIX_VIEWPORT_SPECS` — the runner cannot drift from
 *      1440/768/375.
 *   3. Reduced-motion frames are only captured when the browser actually
 *      renders under `prefers-reduced-motion: reduce` (Playwright
 *      `forcedColors`-style media emulation) — never from a render where
 *      animation simply happens to be absent.
 *   4. Rate limiting: a token bucket spaces captures so the target server
 *      is not hammered; a saturated app under load produces unrepresentative
 *      frames and 5xx noise.
 *   5. Classified errors: 429 / timeout / crash / login-failure are each
 *      tagged (RateLimited, Operational, Data, Auth) and recorded in the
 *      output, so a partial run documents what is MISSING instead of
 *      silently lying.
 *   6. Provenance: every entry carries persona, route, viewport, seed
 *      revision, capture date, source environment, and a review status of
 *      `needs_review` — approval is always a separate human decision.
 *
 * Usage:
 *   APP_URL=http://localhost:3000 bun run tests/scripts/run-capture-matrix.ts
 *
 * Without APP_URL the runner writes a skeletal capture-matrix.json that
 * documents the required captures and exits 0 — the contract exists before
 * a live tenant does, and the pipeline must not block CI.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  CAPTURE_MATRICES,
  CAPTURE_MATRIX_VIEWPORT_SPECS,
  validateCaptureMatrixViewport,
  validateCaptureState,
  validateCaptureMatrixRows,
  type CaptureMatrixEntry,
  type CaptureMatrixRow,
  type CaptureMatrixViewport,
  type CaptureState,
} from "../../src/lib/capture-matrix";

/* ---------------------------------------------------------------------------
 * Structured logging.
 * --------------------------------------------------------------------------- */
type LogLevel = "info" | "warn" | "error" | "audit";

interface LogEvent {
  ts: string;
  level: LogLevel;
  phase: string;
  surface?: string;
  persona?: string;
  viewport?: string;
  message: string;
  meta?: Record<string, unknown>;
}

function log(event: Omit<LogEvent, "ts">): void {
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...event }));
}

/* ---------------------------------------------------------------------------
 * Classified capture errors.
 * --------------------------------------------------------------------------- */
class MatrixCaptureError extends Error {
  readonly classification: "RateLimited" | "Operational" | "Auth" | "Data";
  readonly code: string;
  constructor(classification: MatrixCaptureError["classification"], code: string, message: string) {
    super(`[${classification}:${code}] ${message}`);
    this.classification = classification;
    this.code = code;
  }
}

/* ---------------------------------------------------------------------------
 * Token-bucket rate limiter (mirrors the 3.2 pipeline's discipline).
 * --------------------------------------------------------------------------- */
interface Bucket {
  tokens: number;
  capacity: number;
  refillPerMs: number;
  lastRefill: number;
}

function makeBucket(capacity: number, refillMs: number): Bucket {
  return { tokens: capacity, capacity, refillPerMs: capacity / refillMs, lastRefill: Date.now() };
}

function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function acquire(bucket: Bucket, attempts = 8): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    const now = Date.now();
    bucket.tokens = Math.min(
      bucket.capacity,
      bucket.tokens + (now - bucket.lastRefill) * bucket.refillPerMs,
    );
    bucket.lastRefill = now;
    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      return;
    }
    const backoff = 500 * Math.pow(2, i);
    log({
      level: "warn",
      phase: "rate-limit",
      message: `bucket exhausted; backing off ${backoff}ms`,
    });
    await wait(backoff);
  }
  throw new MatrixCaptureError("RateLimited", "BUCKET_STARVED", "never acquired a capture token");
}

const CAPTURE_BUCKET = makeBucket(2, 3000); // ~1 capture per 1.5s sustained

/* ---------------------------------------------------------------------------
 * I/O paths.
 * --------------------------------------------------------------------------- */
const ARTIFACTS_DIR = resolve("tests/.artifacts");
const SCREENSHOTS_DIR = resolve(ARTIFACTS_DIR, "screenshots", "capture-matrix");
const OUTPUT_PATH = resolve(ARTIFACTS_DIR, "capture-matrix.json");
const SEED_PATH = resolve(ARTIFACTS_DIR, "seed.json");

function readSeedRevision(): string {
  if (!existsSync(SEED_PATH)) return "no-seed";
  try {
    const raw = readFileSync(SEED_PATH, "utf8");
    const parsed = JSON.parse(raw) as { tenants?: Array<{ slug: string }> };
    const demo = parsed.tenants?.find((t) => t.slug === "que-demo");
    return demo ? `seed:${demo.slug}` : "seed:missing-demo";
  } catch {
    return "seed:unreadable";
  }
}

function expandRoute(row: CaptureMatrixRow, appUrl: string): string {
  if (row.route.includes("{slug}")) {
    return new URL(row.route.replace("{slug}", "que-demo"), appUrl).toString();
  }
  return new URL(row.route, appUrl).toString();
}

/* ---------------------------------------------------------------------------
 * Per-frame capture.
 * --------------------------------------------------------------------------- */
async function captureFrame(
  appUrl: string,
  row: CaptureMatrixRow,
  viewport: CaptureMatrixViewport,
  reducedMotion: boolean,
): Promise<string> {
  const { chromium } = await import("playwright");
  const spec = CAPTURE_MATRIX_VIEWPORT_SPECS[viewport];
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: spec.width, height: spec.height },
      deviceScaleFactor: 1,
      colorScheme: reducedMotion ? undefined : undefined,
    });
    // The reduced-motion contract demands REAL media emulation — a frame
    // captured without prefers-reduced-motion: reduce is not evidence of the
    // reduced-motion posture, however still its contents happen to be.
    if (reducedMotion) {
      // Playwright's `reducedMotion` emulation forces the OS-level media
      // query inside the page, which is exactly what the §9.2 rule pins.
      await context.emulateMedia({ reducedMotion: "reduce" });
    }
    const page = await context.newPage();

    // Authenticated personas sign in through the app's own auth surface so
    // the frame reflects the real session flow, not a coerced cookie.
    if (row.persona !== "visitor") {
      await authenticatePersona(page, appUrl, row.persona);
    }

    const target = expandRoute(row, appUrl);
    const response = await page.goto(target, { waitUntil: "networkidle", timeout: 30_000 });
    if (!response) {
      throw new MatrixCaptureError("Operational", "NO_RESPONSE", `${target} returned no response`);
    }
    if (response.status() === 429) {
      throw new MatrixCaptureError("RateLimited", "SERVER_429", `${target} responded 429`);
    }
    if (response.status() >= 500) {
      throw new MatrixCaptureError(
        "Operational",
        `SERVER_${response.status()}`,
        `${target} responded ${response.status()}`,
      );
    }
    if ((response.status() === 401 || response.status() === 403) && row.persona !== "visitor") {
      throw new MatrixCaptureError(
        "Auth",
        `SERVER_${response.status()}`,
        `${target} rejected the ${row.persona} session`,
      );
    }

    // Freeze animation so the frame captures layout and content, not a
    // mid-transition frame; reduced-motion emulation (above) still governs
    // which motion is permitted.
    await page.addStyleTag({
      content: `*,*::before,*::after{transition:none!important;animation-play-state:paused!important}`,
    });

    const safeSurface = row.surface.replace(/[^a-zA-Z0-9_-]/g, "_");
    const dir = resolve(SCREENSHOTS_DIR, row.persona, safeSurface);
    mkdirSync(dir, { recursive: true });
    const fileName = `${safeSurface}--${row.persona}--${viewport}${reducedMotion ? "--reduced-motion" : ""}.png`;
    const outPath = resolve(dir, fileName);
    await page.screenshot({ path: outPath, fullPage: false });
    return outPath;
  } finally {
    await browser.close();
  }
}

async function authenticatePersona(
  page: import("playwright").Page,
  appUrl: string,
  persona: string,
): Promise<void> {
  const email = `que-demo-${persona}@test.local`;
  const password = "TestPass123!";
  await page.goto(new URL("/auth", appUrl).toString());
  try {
    await page.fill('input[type="email"], #email', email);
    await page.fill('input[type="password"], #password', password);
    await page.click('button[type="submit"]');
  } catch {
    throw new MatrixCaptureError(
      "Auth",
      "LOGIN_UI_UNEXPECTED",
      `login form did not match expected selectors for persona ${persona}`,
    );
  }
}

/* ---------------------------------------------------------------------------
 * Matrix expansion: contract rows × viewports × reduced-motion posture.
 * --------------------------------------------------------------------------- */
interface FrameJob {
  row: CaptureMatrixRow;
  viewport: CaptureMatrixViewport;
  reducedMotion: boolean;
  entryId: string;
}

function expandJobs(rows: ReadonlyArray<CaptureMatrixRow>): FrameJob[] {
  const jobs: FrameJob[] = [];
  for (const row of rows) {
    for (const viewport of row.viewports) {
      jobs.push({
        row,
        viewport,
        reducedMotion: false,
        entryId: `${row.surface}:${row.persona}:${viewport}`,
      });
    }
    // Reduced-motion captures run only at the desktop viewport — that is
    // the posture the Phase 8 reduced-motion contract validates against,
    // and the TODO.md §9.2 reduced-motion state is singular (one valid frame).
    jobs.push({
      row,
      viewport: "desktop-1440",
      reducedMotion: true,
      entryId: `${row.surface}:${row.persona}:desktop-1440:reduced-motion`,
    });
  }
  return jobs;
}

/* ---------------------------------------------------------------------------
 * Main.
 * --------------------------------------------------------------------------- */
async function main() {
  // Startup validation: the matrix must be contract-clean before any frame
  // is photographed — an invented surface or viewport fails the run here,
  // before a single HTTP request goes out.
  if (!validateCaptureMatrixRows(CAPTURE_MATRICES)) {
    log({
      level: "error",
      phase: "matrix",
      message: "CAPTURE_MATRICES failed contract validation",
    });
    process.exit(1);
  }
  for (const row of CAPTURE_MATRICES) {
    validateCaptureState(row.surface);
    for (const v of row.viewports) validateCaptureMatrixViewport(v);
  }

  const appUrl = process.env.APP_URL ?? null;
  const seedRevision = readSeedRevision();
  const now = new Date().toISOString();

  log({
    level: "info",
    phase: "matrix",
    message: "capture matrix run starting",
    meta: { appUrl, seedRevision, rows: CAPTURE_MATRICES.length },
  });

  const entries: CaptureMatrixEntry[] = [];

  if (!appUrl) {
    // Skeletal output: documents the required captures without fabricating
    // frames. The contract still exists; the audit still knows what is missing.
    for (const job of expandJobs(CAPTURE_MATRICES)) {
      entries.push({
        id: job.entryId,
        surface: job.row.surface,
        route: job.row.route,
        persona: job.row.persona,
        viewport: job.viewport,
        seedRevision,
        captureDate: now,
        sourceEnv: "local-seeded",
        screenshotPath: null,
        failure: null,
        reviewStatus: "needs_review",
        reducedMotionEmulated: job.reducedMotion,
      });
    }
    mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
    writeFileSync(
      OUTPUT_PATH,
      JSON.stringify(
        {
          contractVersion: "9.2.0",
          generatedAt: now,
          seedRevision,
          entries,
        },
        null,
        2,
      ),
    );
    log({
      level: "warn",
      phase: "matrix",
      message: "no APP_URL — wrote skeletal capture-matrix.json with required captures unclaimed",
    });
    process.exit(0);
  }

  const errors: Array<{ entryId: string; classification: string; code: string; message: string }> =
    [];
  const successes: string[] = [];

  for (const job of expandJobs(CAPTURE_MATRICES)) {
    await acquire(CAPTURE_BUCKET);
    let screenshotPath: string | null = null;
    let failure: CaptureMatrixEntry["failure"] = null;
    try {
      screenshotPath = await captureFrame(appUrl, job.row, job.viewport, job.reducedMotion);
      successes.push(job.entryId);
      log({
        level: "audit",
        phase: "matrix",
        surface: job.row.surface,
        persona: job.row.persona,
        viewport: job.viewport,
        message: "captured",
        meta: { screenshotPath, reducedMotionEmulated: job.reducedMotion },
      });
    } catch (err) {
      const classified =
        err instanceof MatrixCaptureError
          ? err
          : new MatrixCaptureError("Operational", "CAPTURE_FAILED", String(err));
      failure = {
        classification: classified.classification,
        code: classified.code,
        message: classified.message,
      };
      errors.push({
        entryId: job.entryId,
        classification: classified.classification,
        code: classified.code,
        message: classified.message,
      });
      log({
        level: "error",
        phase: "matrix",
        surface: job.row.surface,
        persona: job.row.persona,
        viewport: job.viewport,
        message: `capture failed: ${classified.message}`,
        meta: { classification: classified.classification, code: classified.code },
      });
    }

    entries.push({
      id: job.entryId,
      surface: job.row.surface,
      route: job.row.route,
      persona: job.row.persona,
      viewport: job.viewport,
      seedRevision,
      captureDate: now,
      sourceEnv: "local-seeded",
      screenshotPath,
      failure,
      reviewStatus: "needs_review",
      reducedMotionEmulated: job.reducedMotion,
    });
  }

  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(
    OUTPUT_PATH,
    JSON.stringify(
      {
        contractVersion: "9.2.0",
        generatedAt: now,
        seedRevision,
        entries,
      },
      null,
      2,
    ),
  );
  log({
    level: "info",
    phase: "matrix",
    message: `capture matrix complete: ${successes.length} ok, ${errors.length} failed`,
    meta: { successes, errors },
  });
  process.exit(errors.length > 0 ? 1 : 0);
}

main().catch((e) => {
  log({
    level: "error",
    phase: "matrix",
    message: "capture matrix runner failed",
    meta: { error: String(e) },
  });
  process.exit(1);
});
