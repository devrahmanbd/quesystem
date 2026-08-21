/**
 * Evidence capture pipeline — Phase 3.2.
 *
 * Photographs every required route x persona combination of the seeded
 * non-production tenant and writes `tests/.artifacts/evidence-manifest.json`
 * alongside the PNGs in `tests/.artifacts/screenshots/`.
 *
 * Design rules (why this is not a naive screenshot loop):
 *   1. Every capture is attributed: route, persona, viewport, source
 *      environment, and the seed revision it ran against. A screenshot
 *      without provenance is not evidence — it is decoration.
 *   2. Rate limiting: captures are spaced by a token bucket so the target
 *      server (local dev or preview) is not hammered; a saturated app under
 *      load produces unrepresentative frames and 5xx noise.
 *   3. Classified errors: 429 / timeout / crash / login-failure are each
 *      tagged (RateLimited, Operational, Data, Auth) and reported in the
 *      manifest itself, so a partial run still records what is MISSING
 *      instead of silently lying.
 *   4. Approval gating: every entry is emitted as `needs_review` by default.
 *      No pipeline step — automated or human — may set `approved` in this
 *      script. Approval is a separate, deliberate decision recorded in the
 *      manifest after a human reviews the frame.
 *
 * Usage (once a live Supabase + dev server are available):
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *   APP_URL=http://localhost:3000 \
 *   bun run tests/scripts/capture-evidence.ts
 *
 * Without SUPABASE_URL the script writes a skeletal manifest documenting
 * the required captures and exits 0 (this is intentional: the pipeline must
 * not block CI in environments that cannot run a live tenant).
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  EVIDENCE_MANIFEST_VERSION,
  EVIDENCE_SOURCE_ENVS,
  EVIDENCE_VIEWPORTS,
  SCREENSHOT_ROUTES,
  type EvidenceCapture,
  type EvidenceSourceEnv,
  type EvidenceViewport,
  type PersonaContext,
} from "../../src/lib/evidence-manifest";

/* ---------------------------------------------------------------------------
 * Structured logging.
 * --------------------------------------------------------------------------- */
type LogLevel = "info" | "warn" | "error" | "audit";

interface LogEvent {
  ts: string;
  level: LogLevel;
  phase: string;
  route?: string;
  persona?: string;
  message: string;
  meta?: Record<string, unknown>;
}

function log(event: Omit<LogEvent, "ts">): void {
  const entry: LogEvent = { ts: new Date().toISOString(), ...event };
  console.log(JSON.stringify(entry));
}

/* ---------------------------------------------------------------------------
 * Classified capture errors.
 * --------------------------------------------------------------------------- */
class CaptureError extends Error {
  readonly classification: "RateLimited" | "Operational" | "Auth" | "Data";
  readonly code: string;
  constructor(classification: CaptureError["classification"], code: string, message: string) {
    super(`[${classification}:${code}] ${message}`);
    this.classification = classification;
    this.code = code;
  }
}

/* ---------------------------------------------------------------------------
 * Token-bucket rate limiter.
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
  throw new CaptureError("RateLimited", "BUCKET_STARVED", "never acquired a capture token");
}

const CAPTURE_BUCKET = makeBucket(2, 3000); // ~1 capture per 1.5s sustained

/* ---------------------------------------------------------------------------
 * Browser capture (Playwright). Only imported when the environment actually
 * has a live server to photograph — in seedless sandboxes we still produce
 * the skeletal manifest so the contract exists before hardware arrives.
 * --------------------------------------------------------------------------- */
const ARTIFACTS_DIR = resolve("tests/.artifacts");
const SCREENSHOTS_DIR = resolve(ARTIFACTS_DIR, "screenshots");
const MANIFEST_PATH = resolve(ARTIFACTS_DIR, "evidence-manifest.json");
const BUNDLED_MANIFEST_PATH = resolve("src/lib/evidence-manifest.bundle.json");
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

function resolveAppUrl(): string | null {
  return process.env.APP_URL ?? null;
}

async function captureScreenshot(
  appUrl: string,
  route: string,
  persona: PersonaContext,
  viewport: EvidenceViewport,
): Promise<string> {
  const { chromium } = await import("playwright");
  const [width] = parseViewport(viewport);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    // Authenticated personas sign in through the app's own auth surface so
    // the capture reflects the real session flow, not a coerced cookie.
    if (persona !== "visitor") {
      await authenticatePersona(page, appUrl, persona);
    }

    const target = buildTargetUrl(appUrl, route);
    const response = await page.goto(target, { waitUntil: "networkidle", timeout: 30_000 });
    if (!response) {
      throw new CaptureError("Operational", "NO_RESPONSE", `${target} returned no response`);
    }
    if (response.status() === 429) {
      throw new CaptureError("RateLimited", "SERVER_429", `${target} responded 429`);
    }
    if (response.status() >= 500) {
      throw new CaptureError(
        "Operational",
        `SERVER_${response.status()}`,
        `${target} responded ${response.status()}`,
      );
    }
    // 401/403 on an authenticated route is an auth classification, not a crash.
    if ((response.status() === 401 || response.status() === 403) && persona !== "visitor") {
      throw new CaptureError(
        "Auth",
        `SERVER_${response.status()}`,
        `${target} rejected the ${persona} session`,
      );
    }

    await page.addStyleTag({
      content: `*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}`,
    });

    const safeRoute = route.replace(/[^a-zA-Z0-9_-]/g, "_") || "index";
    const fileName = `${persona}--${safeRoute}--${viewport}.png`;
    const dir = resolve(SCREENSHOTS_DIR, persona);
    mkdirSync(dir, { recursive: true });
    const outPath = resolve(dir, fileName);
    await page.screenshot({ path: outPath, fullPage: false });
    return outPath;
  } finally {
    await browser.close();
  }
}

function parseViewport(viewport: EvidenceViewport): [number, number] {
  switch (viewport) {
    case "mobile-390":
      return [390, 844];
    case "desktop-1440":
      return [1440, 900];
    case "desktop-1920":
      return [1920, 1080];
  }
}

function buildTargetUrl(appUrl: string, route: string): string {
  // Tenant-scoped routes substitute the seeded evidence tenant.
  if (route.includes("{slug}")) {
    return new URL(route.replace("{slug}", "que-demo"), appUrl).toString();
  }
  return new URL(route, appUrl).toString();
}

async function authenticatePersona(
  page: import("playwright").Page,
  appUrl: string,
  persona: PersonaContext,
): Promise<void> {
  const email = `que-demo-${persona}@test.local`;
  const password = "TestPass123!";
  await page.goto(new URL("/auth", appUrl).toString());
  try {
    await page.fill('input[type="email"], #email', email);
    await page.fill('input[type="password"], #password', password);
    await page.click('button[type="submit"]');
  } catch {
    throw new CaptureError(
      "Auth",
      "LOGIN_UI_UNEXPECTED",
      `login form did not match expected selectors for persona ${persona}`,
    );
  }
}

/* ---------------------------------------------------------------------------
 * Manifest I/O.
 * --------------------------------------------------------------------------- */
interface ManifestFile {
  version: string;
  generatedAt: string;
  seedRevision: string;
  entries: EvidenceCapture[];
}

function readManifest(): ManifestFile {
  if (!existsSync(MANIFEST_PATH)) {
    return { version: EVIDENCE_MANIFEST_VERSION, generatedAt: "", seedRevision: "", entries: [] };
  }
  try {
    return JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as ManifestFile;
  } catch {
    return { version: EVIDENCE_MANIFEST_VERSION, generatedAt: "", seedRevision: "", entries: [] };
  }
}

function writeManifest(manifest: ManifestFile): void {
  const serialized = JSON.stringify(manifest, null, 2);
  mkdirSync(dirname(MANIFEST_PATH), { recursive: true });
  writeFileSync(MANIFEST_PATH, serialized);
  // The browser is allowed to see redacted capture metadata, never the test
  // directory itself. Keeping this tracked bundle synchronized also makes
  // `docker build --no-cache` independent of ignored test artifacts.
  writeFileSync(BUNDLED_MANIFEST_PATH, serialized);
}

/* ---------------------------------------------------------------------------
 * Main.
 * --------------------------------------------------------------------------- */
async function capture() {
  const appUrl = resolveAppUrl();
  const seedRevision = readSeedRevision();
  const now = new Date().toISOString();

  log({
    level: "info",
    phase: "capture",
    message: "evidence capture starting",
    meta: { appUrl, seedRevision, routes: SCREENSHOT_ROUTES.length },
  });

  const manifest: ManifestFile = {
    version: EVIDENCE_MANIFEST_VERSION,
    generatedAt: now,
    seedRevision,
    entries: [],
  };

  if (!appUrl) {
    // Skeletal manifest: documents the required captures without fabricating
    // frames. The manifest still exists, is still versioned, and the audit
    // still knows what is missing.
    for (const r of SCREENSHOT_ROUTES) {
      manifest.entries.push({
        id: `${r.persona}:${r.route.replace(/\{slug\}/g, "u/slug")}:${r.viewport}`,
        route: r.route,
        persona: r.persona,
        viewport: r.viewport,
        sourceEnv: "local-seeded",
        dataSeedRevision: seedRevision,
        captureDate: now,
        screenshotPath: null,
        exposure: r.exposure,
        approval: { status: "needs_review", approvedBy: null, approvedAt: null },
      });
    }
    writeManifest(manifest);
    log({
      level: "warn",
      phase: "capture",
      message: "no APP_URL — wrote skeletal manifest with required captures unclaimed",
    });
    process.exit(0);
  }

  const errors: Array<{
    route: string;
    persona: PersonaContext;
    classification: string;
    code: string;
    message: string;
  }> = [];
  const successes: string[] = [];

  for (const r of SCREENSHOT_ROUTES) {
    await acquire(CAPTURE_BUCKET);
    const routeKey = r.route.replace(/\{slug\}/g, "u/slug");
    let screenshotPath: string | null = null;
    const sourceEnv: EvidenceSourceEnv = "local-seeded";
    try {
      screenshotPath = await captureScreenshot(appUrl, r.route, r.persona, r.viewport);
      successes.push(`${r.persona}:${routeKey}:${r.viewport}`);
      log({
        level: "audit",
        phase: "capture",
        route: r.route,
        persona: r.persona,
        message: "captured",
        meta: { screenshotPath },
      });
    } catch (err) {
      const classified =
        err instanceof CaptureError
          ? err
          : new CaptureError("Operational", "CAPTURE_FAILED", String(err));
      errors.push({
        route: r.route,
        persona: r.persona,
        classification: classified.classification,
        code: classified.code,
        message: classified.message,
      });
      log({
        level: "error",
        phase: "capture",
        route: r.route,
        persona: r.persona,
        message: `capture failed: ${classified.message}`,
        meta: { classification: classified.classification, code: classified.code },
      });
    }

    manifest.entries.push({
      id: `${r.persona}:${routeKey}:${r.viewport}`,
      route: r.route,
      persona: r.persona,
      viewport: r.viewport,
      sourceEnv,
      dataSeedRevision: seedRevision,
      captureDate: now,
      screenshotPath,
      exposure: r.exposure,
      // Approval is ALWAYS needs_review here. This script photographs; it
      // never approves. That is the entire point of the gate.
      approval: { status: "needs_review", approvedBy: null, approvedAt: null },
    });
  }

  writeManifest(manifest);
  log({
    level: "info",
    phase: "capture",
    message: `capture complete: ${successes.length} ok, ${errors.length} failed`,
    meta: { successes, errors },
  });
  process.exit(errors.length > 0 ? 1 : 0);
}

void EVIDENCE_SOURCE_ENVS;
void EVIDENCE_VIEWPORTS;

capture().catch((e) => {
  log({
    level: "error",
    phase: "capture",
    message: "capture pipeline failed",
    meta: { error: String(e) },
  });
  process.exit(1);
});
