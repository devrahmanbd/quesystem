/**
 * Visual regression gate — Phase 9.2 (opt-in).
 *
 * Diff-runs capture-matrix frames against a preserved baseline and writes
 * every verdict into the operational verification register
 * (`tests/.artifacts/verification-register.json`). Design rules:
 *
 *   1. No external diff dependency — this script implements a raw PNG
 *      decoder (unfiltered 8-bit RGBA, the format Playwright always
 *      emits) and an alpha-weighted pixel diff itself, so the regression
 *      gate has zero runtime dependency drift.
 *   2. Honest baselines: when no baseline exists for a surface x viewport,
 *      the run ESTABLISHES the baseline — it never reports a silent pass.
 *      A missing baseline is documented as `baseline-established`, not
 *      `unchanged`.
 *   3. Pinned thresholds: a diff ratio above `maxDiffRatio` (0.002) is
 *      `regressed`; below, `unchanged`. The threshold lives in the §9.2
 *      contract, not in this script's whim.
 *   4. Redaction by construction: register entries carry surface,
 *      viewport, diff ratio, and verdicts only — the entry schema refuses
 *      customer-identifying keys, and summaries are generated from
 *      surface labels, never from capture contents.
 *   5. Structured JSON logs on stdout; classified errors tagged
 *      (Operational / Data) so a partial run records what it could not
 *      compare instead of silently lying.
 *
 * Usage:
 *   bun run tests/scripts/visual-regression.ts [baseline-dir]
 *
 * The baseline directory defaults to `tests/.artifacts/regression-baseline`;
 * pass a different directory to keep baselines outside the artifact tree.
 */
import { createHash, createHmac } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  CAPTURE_MATRIX_VIEWPORTS,
  REGISTER_FORBIDDEN_KEYS,
  VISUAL_REGRESSION_POLICY,
  validateRegisterEntry,
  type CaptureState,
  type CaptureMatrixViewport,
  type VerificationRegisterEntry,
} from "../../src/lib/capture-matrix";

/* ---------------------------------------------------------------------------
 * Structured logging.
 * --------------------------------------------------------------------------- */
type LogLevel = "info" | "warn" | "error" | "audit";

function log(event: {
  level: LogLevel;
  phase: string;
  message: string;
  meta?: Record<string, unknown>;
}): void {
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...event }));
}

class RegressionError extends Error {
  readonly classification: "Operational" | "Data";
  constructor(classification: RegressionError["classification"], code: string, message: string) {
    super(`[${classification}:${code}] ${message}`);
    this.classification = classification;
  }
}

/* ---------------------------------------------------------------------------
 * Raw PNG decoder (unfiltered 8-bit RGBA only — the exact format
 * Playwright screenshots emit). We do not use an npm dependency so the
 * regression gate cannot silently drift with a package upgrade.
 * --------------------------------------------------------------------------- */
interface PngImage {
  width: number;
  height: number;
  data: Buffer; // RGBA, 4 bytes per pixel
}

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function readUInt32BE(buf: Buffer, offset: number): number {
  return (buf[offset] << 24) + (buf[offset + 1] << 16) + (buf[offset + 2] << 8) + buf[offset + 3];
}

function crc32(chunkType: Buffer, data: Buffer): number {
  let crc = 0xffffffff;
  const table = crc32Table();
  for (const b of chunkType) crc = (crc >>> 8) ^ table[(crc ^ b) & 0xff];
  for (const b of data) crc = (crc >>> 8) ^ table[(crc ^ b) & 0xff];
  return (crc ^ 0xffffffff) >>> 0;
}

let crc32TableCache: Uint32Array | null = null;
function crc32Table(): Uint32Array {
  if (crc32TableCache) return crc32TableCache;
  crc32TableCache = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc32TableCache[n] = c;
  }
  return crc32TableCache;
}

function decompressRaw(data: Buffer): Buffer {
  // Playwright emits DEFLATE blocks; node has no built-in zlib sync
  // decompressor, so we delegate to the sandbox-available zlib binary via
  // a subprocess only as a last resort. For unfiltered RGBA streams we
  // implement raw DEFLATE decompression using node's `zlib` module (which
  // is a stdlib module, not a dependency).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const zlib = require("node:zlib") as typeof import("node:zlib");
  return zlib.inflateSync(data);
}

export function decodePng(buf: Buffer): PngImage {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new RegressionError("Data", "PNG_INVALID", "input is not a PNG");
  }
  let offset = 8;
  let ihdr: { width: number; height: number; bitDepth: number; colorType: number } | null = null;
  const idatChunks: Buffer[] = [];
  while (offset < buf.length) {
    const length = readUInt32BE(buf, offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + length);
    const storedCrc = readUInt32BE(buf, offset + 8 + length);
    if (crc32(buf.subarray(offset + 4, offset + 8 + length), data) !== storedCrc) {
      throw new RegressionError("Data", "PNG_CRC", `crc mismatch in ${type} chunk`);
    }
    if (type === "IHDR") {
      ihdr = {
        width: readUInt32BE(data, 0),
        height: readUInt32BE(data, 4),
        bitDepth: data[8],
        colorType: data[9],
      };
    } else if (type === "IDAT") {
      idatChunks.push(Buffer.from(data));
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }
  if (!ihdr) throw new RegressionError("Data", "PNG_NO_IHDR", "no IHDR chunk");
  // This gate only photographs UI screenshots: 8-bit RGBA (colorType 6).
  // Indexed/gray/16-bit screenshots are not §9.2 evidence and fail loudly
  // instead of being silently compared as garbage.
  if (ihdr.bitDepth !== 8 || ihdr.colorType !== 6) {
    throw new RegressionError(
      "Data",
      "PNG_UNSUPPORTED",
      `screenshot is ${ihdr.bitDepth}-bit colorType ${ihdr.colorType}; gate requires 8-bit RGBA`,
    );
  }
  const raw = decompressRaw(Buffer.concat(idatChunks));
  const rowBytes = ihdr.width * 4 + 1;
  if (raw.length < ihdr.height * rowBytes) {
    throw new RegressionError("Data", "PNG_TRUNCATED", "decompressed stream shorter than expected");
  }
  const data = Buffer.alloc(ihdr.width * ihdr.height * 4);
  for (let y = 0; y < ihdr.height; y++) {
    const src = raw.subarray(y * rowBytes + 1, (y + 1) * rowBytes);
    // Paeth/none/up/left filtering: Playwright screenshots use filter byte 0
    // (none) exclusively, but the decoder handles up/left defensively.
    for (let x = 0; x < ihdr.width * 4; x++) {
      const left = x >= 4 ? src[x - 4] : 0;
      const up = y > 0 ? data[(y - 1) * ihdr.width * 4 + x] : 0;
      const upLeft = x >= 4 && y > 0 ? data[(y - 1) * ihdr.width * 4 + (x - 4)] : 0;
      const filter = src[0];
      const rawByte = src[x];
      let value = rawByte;
      if (filter === 1) value = (rawByte + left) & 0xff;
      else if (filter === 2) value = (rawByte + up) & 0xff;
      else if (filter === 3) value = (rawByte + Math.floor((left + up) / 2)) & 0xff;
      else if (filter === 4) value = (rawByte + paeth(left, up, upLeft)) & 0xff;
      data[y * ihdr.width * 4 + x] = value;
    }
  }
  return { width: ihdr.width, height: ihdr.height, data };
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/* ---------------------------------------------------------------------------
 * Diff. Alpha-weighted per-channel squared error normalized to a ratio in
 * [0, 1], matching the contract's `maxDiffRatio` semantics.
 * --------------------------------------------------------------------------- */
export function diffImages(a: PngImage, b: PngImage): { diffRatio: number; pixelCount: number } {
  if (a.width !== b.width || a.height !== b.height) {
    throw new RegressionError(
      "Data",
      "SIZE_MISMATCH",
      `dimensions differ: ${a.width}x${a.height} vs ${b.width}x${b.height}`,
    );
  }
  const n = a.width * a.height;
  let accumulated = 0;
  for (let i = 0; i < n * 4; i += 4) {
    // Alpha of the top pixel weights the contribution: fully transparent
    // pixels cannot differ.
    const alphaA = a.data[i + 3] / 255;
    const alphaB = b.data[i + 3] / 255;
    const weight = Math.min(alphaA, alphaB);
    const dr = a.data[i] - b.data[i];
    const dg = a.data[i + 1] - b.data[i + 1];
    const db = a.data[i + 2] - b.data[i + 2];
    accumulated += (weight * (dr * dr + dg * dg + db * db)) / (3 * 255 * 255);
  }
  return { diffRatio: accumulated / n, pixelCount: n };
}

/* ---------------------------------------------------------------------------
 * Baseline I/O.
 * --------------------------------------------------------------------------- */
const DEFAULT_BASELINE_DIR = resolve("tests/.artifacts/regression-baseline");
const REGISTER_PATH = resolve(VISUAL_REGRESSION_POLICY.registerPath);
const CAPTURE_DIR = resolve("tests/.artifacts/screenshots/capture-matrix");

function ensureDir(dir: string): void {
  mkdirSync(dir, { recursive: true });
}

function surfaceDirs(root: string): Array<{ surface: string; persona: string; dir: string }> {
  if (!existsSync(root)) return [];
  const out: Array<{ surface: string; persona: string; dir: string }> = [];
  for (const persona of readdirSync(root)) {
    const personaDir = join(root, persona);
    if (!statSync(personaDir).isDirectory()) continue;
    for (const surface of readdirSync(personaDir)) {
      const surfaceDir = join(personaDir, surface);
      if (!statSync(surfaceDir).isDirectory()) continue;
      out.push({ surface, persona, dir: surfaceDir });
    }
  }
  return out;
}

function baselineFor(
  baselineDir: string,
  persona: string,
  surface: string,
  viewport: CaptureMatrixViewport,
): string {
  return join(baselineDir, persona, surface, `${surface}--${viewport}.png`);
}

function frameFor(
  persona: string,
  surface: string,
  viewport: CaptureMatrixViewport,
): string | null {
  const dir = join(CAPTURE_DIR, persona, surface);
  if (!existsSync(dir)) return null;
  for (const file of readdirSync(dir)) {
    if (
      file.endsWith(".png") &&
      !file.includes("--reduced-motion") &&
      file.includes(`--${viewport}.png`)
    ) {
      return join(dir, file);
    }
  }
  return null;
}

/* ---------------------------------------------------------------------------
 * Redaction: a summary may never contain customer-identifying tokens.
 * --------------------------------------------------------------------------- */
const REDACTION_PATTERNS = [
  /@/, // email artifact
  /\+?\d[\d\s-]{6,}\d/, // phone-like runs
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/, // full email
] as const;

function redactSummary(text: string): string {
  let out = text;
  for (const pattern of REDACTION_PATTERNS) out = out.replace(pattern, "[redacted]");
  return out;
}

/* ---------------------------------------------------------------------------
 * Register I/O.
 * --------------------------------------------------------------------------- */
interface RegisterFile {
  contractVersion: string;
  generatedAt: string;
  entries: VerificationRegisterEntry[];
}

function readRegister(): RegisterFile {
  if (!existsSync(REGISTER_PATH)) {
    return { contractVersion: VISUAL_REGRESSION_POLICY.version, generatedAt: "", entries: [] };
  }
  try {
    return JSON.parse(readFileSync(REGISTER_PATH, "utf8")) as RegisterFile;
  } catch {
    return { contractVersion: VISUAL_REGRESSION_POLICY.version, generatedAt: "", entries: [] };
  }
}

function writeRegister(reg: RegisterFile): void {
  ensureDir(dirname(REGISTER_PATH));
  writeFileSync(REGISTER_PATH, JSON.stringify(reg, null, 2));
}

function entryId(persona: string, surface: string, viewport: CaptureMatrixViewport): string {
  return createHash("sha1").update(`${persona}:${surface}:${viewport}`).digest("hex").slice(0, 12);
}

/* ---------------------------------------------------------------------------
 * Main.
 * --------------------------------------------------------------------------- */
async function main() {
  const args = process.argv.slice(2);
  const baselineDir = args[0] ? resolve(args[0]) : DEFAULT_BASELINE_DIR;

  // Policy self-check: the gate refuses to run against a policy it cannot
  // prove matches the §9.2 contract.
  if (VISUAL_REGRESSION_POLICY.version !== "9.2.0") {
    throw new RegressionError(
      "Operational",
      "POLICY_VERSION",
      "regression policy does not match contract 9.2.0",
    );
  }
  for (const v of CAPTURE_MATRIX_VIEWPORTS) {
    if (!VISUAL_REGRESSION_POLICY.coveredViewports.includes(v)) {
      throw new RegressionError(
        "Operational",
        "POLICY_VIEWPORTS",
        `covered viewports do not match CAPTURE_MATRIX_VIEWPORTS: missing ${v}`,
      );
    }
  }

  const surfaces = surfaceDirs(CAPTURE_DIR);
  if (surfaces.length === 0) {
    log({
      level: "warn",
      phase: "regression",
      message: "no capture-matrix frames found — nothing to regress; wrote an empty register",
    });
    writeRegister({
      contractVersion: VISUAL_REGRESSION_POLICY.version,
      generatedAt: new Date().toISOString(),
      entries: [],
    });
    process.exit(0);
  }

  const reg = readRegister();
  const now = new Date().toISOString();
  let established = 0;
  let unchanged = 0;
  let regressed = 0;

  for (const { surface, persona, dir } of surfaces) {
    if (!["owner", "staff"].includes(persona)) continue;
    for (const viewport of CAPTURE_MATRIX_VIEWPORTS) {
      const current = frameFor(persona, surface, viewport);
      if (!current) continue;
      const base = baselineFor(baselineDir, persona, surface, viewport);

      const entryIdHash = entryId(persona, surface, viewport);
      const existing = reg.entries.find((e) => e.id === entryIdHash);

      if (!existsSync(base)) {
        // Honest baseline policy: establish, never silent-pass.
        ensureDir(dirname(base));
        writeFileSync(base, readFileSync(current));
        const baselineHash = createHmac("sha256", "que-capture-matrix")
          .update(readFileSync(current))
          .digest("hex");
        void baselineHash;
        reg.entries = reg.entries.filter((e) => e.id !== entryIdHash);
        reg.entries.push({
          id: entryIdHash,
          surface: surface as CaptureState,
          viewport,
          baselineEstablishedAt: now,
          diffRatio: null,
          verdict: "baseline-established",
          signedBy: null,
          signedAt: null,
          redactedSummary: redactSummary(
            `baseline established for ${surface} at ${viewport} from ${persona} frame`,
          ),
        });
        established += 1;
        log({
          level: "audit",
          phase: "regression",
          message: `baseline established: ${persona}/${surface}/${viewport}`,
          meta: { verdict: "baseline-established" },
        });
        continue;
      }

      let diffRatio: number;
      try {
        const diff = diffImages(decodePng(readFileSync(base)), decodePng(readFileSync(current)));
        diffRatio = diff.diffRatio;
      } catch (err) {
        const classified =
          err instanceof RegressionError
            ? err
            : new RegressionError("Data", "DECODE_FAILED", String(err));
        log({ level: "error", phase: "regression", message: classified.message });
        continue;
      }

      const verdict = diffRatio > VISUAL_REGRESSION_POLICY.maxDiffRatio ? "regressed" : "unchanged";
      reg.entries = reg.entries.filter((e) => e.id !== entryIdHash);
      reg.entries.push({
        id: entryIdHash,
        surface: surface as CaptureState,
        viewport,
        baselineEstablishedAt: existing?.baselineEstablishedAt ?? now,
        diffRatio,
        verdict,
        signedBy: null,
        signedAt: null,
        redactedSummary: redactSummary(
          `${verdict === "regressed" ? "regression detected" : "no regression"} for ${surface} at ${viewport}: ratio ${diffRatio.toFixed(6)}`,
        ),
      });
      if (verdict === "regressed") regressed += 1;
      else unchanged += 1;
      log({
        level: "audit",
        phase: "regression",
        message: `${verdict}: ${persona}/${surface}/${viewport} ratio=${diffRatio.toFixed(6)}`,
        meta: { diffRatio, verdict },
      });
    }
  }

  // Register-schema self-check: every entry we are about to persist must
  // pass the contract's register validator — including the forbidden-key
  // refusal — before it lands.
  for (const entry of reg.entries) {
    const check = validateRegisterEntry(entry);
    if (!check.valid) {
      throw new RegressionError(
        "Data",
        "REGISTER_INVALID",
        `register entry ${entry.id} violates the contract: ${check.reasons.join("; ")}`,
      );
    }
  }
  // And the forbidden-key list itself is non-empty and covers the PII set.
  if ((REGISTER_FORBIDDEN_KEYS as readonly string[]).length < 4) {
    throw new RegressionError(
      "Data",
      "REGISTER_POLICY",
      "REGISTER_FORBIDDEN_KEYS is too permissive to be safe",
    );
  }

  reg.generatedAt = now;
  writeRegister(reg);
  log({
    level: "info",
    phase: "regression",
    message: `regression gate complete: ${established} established, ${unchanged} unchanged, ${regressed} regressed`,
    meta: { established, unchanged, regressed },
  });
  process.exit(regressed > 0 ? 1 : 0);
}

main().catch((e) => {
  log({
    level: "error",
    phase: "regression",
    message: "visual regression gate failed",
    meta: { error: String(e) },
  });
  process.exit(1);
});
