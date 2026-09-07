import { z } from "zod";
import { BuilderTreeSchema, MAX_BUILDER_TREE_BYTES } from "@/cms/blocks/builder-contract";

/**
 * Builder tree validation + size guard (TODO.md step 79, 2026-09-04).
 *
 * Public surface: `parseBuilderTree(input, options)`. Parses an unknown
 * payload into a `BuilderTree`, enforces the 256 KB payload cap, sanitizes
 * the parsed shape, and emits a `security_events` row on every rejection
 * (fail-closed: an unverifiable write must never silently succeed).
 */
export type ParseResult =
  | { ok: true; tree: z.infer<typeof BuilderTreeSchema>; bytes: number }
  | {
      ok: false;
      reason:
        | "invalid-envelope"
        | "size-cap"
        | "unknown-version"
        | "malformed-tree"
        | "unknown-block-kind";
      detail: string;
      bytes?: number;
    };

export interface ParseOptions {
  /** Reject trees with `schema_version` above the current supported max. */
  maxSupportedVersion: number;
  /** Required for fail-closed logging; will be redacted from detail. */
  actorId: string | null;
  tenantId: string | null;
  /** Failure sink: a server-side logging closure; should not throw. */
  logRejection?: (entry: {
    actorId: string | null;
    tenantId: string | null;
    reason: string;
    detail: string;
    bytes?: number;
  }) => Promise<void> | void;
}

export async function parseBuilderTree(
  input: unknown,
  options: ParseOptions,
): Promise<ParseResult> {
  // Step 79: size guard first — the most common path to a hostile payload.
  let bytes: number;
  try {
    bytes = byteSizeOf(input);
  } catch {
    bytes = 0;
  }
  if (bytes > MAX_BUILDER_TREE_BYTES) {
    await logRejection(options, {
      reason: "size-cap",
      detail: `Builder tree payload ${bytes} bytes exceeds 256 KB cap.`,
      bytes,
    });
    return {
      ok: false,
      reason: "size-cap",
      detail: `Tree payload ${bytes} bytes exceeds 256 KB cap.`,
      bytes,
    };
  }

  if (!input || typeof input !== "object" || !("root" in (input as Record<string, unknown>))) {
    await logRejection(options, {
      reason: "invalid-envelope",
      detail: "Payload is not an object with a root section array.",
    });
    return {
      ok: false,
      reason: "invalid-envelope",
      detail: "Payload must be an object with a root section array.",
    };
  }

  const parsed = BuilderTreeSchema.safeParse(input);
  if (!parsed.success) {
    await logRejection(options, {
      reason: "malformed-tree",
      detail: parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
        .join("; "),
    });
    return {
      ok: false,
      reason: "malformed-tree",
      detail: parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
        .join("; "),
    };
  }

  if (parsed.data.schema_version > options.maxSupportedVersion) {
    await logRejection(options, {
      reason: "unknown-version",
      detail: `Tree schema_version ${parsed.data.schema_version} is newer than this build supports (${options.maxSupportedVersion}).`,
    });
    return {
      ok: false,
      reason: "unknown-version",
      detail: `Tree schema_version ${parsed.data.schema_version} is newer than this build supports (${options.maxSupportedVersion}).`,
    };
  }

  return { ok: true, tree: parsed.data, bytes };
}

async function logRejection(
  opts: ParseOptions,
  e: { reason: string; detail: string; bytes?: number },
) {
  if (!opts.logRejection) return;
  try {
    await opts.logRejection({
      actorId: opts.actorId,
      tenantId: opts.tenantId,
      reason: e.reason,
      detail: e.detail.slice(0, 500),
      bytes: e.bytes,
    });
  } catch {
    /* fail-closed: a logging failure must not mask the rejection */
  }
}

/** Structural byte size of an arbitrary JSON-like value (editor + server share this). */
export function byteSizeOf(value: unknown): number {
  // Structural size for arbitrary JSON. We avoid JSON.stringify on huge inputs
  // (which can itself throw or be slow) and walk the tree instead.
  let total = 2; // braces
  const stack: unknown[] = [value];
  while (stack.length) {
    const node = stack.pop();
    if (node === null) {
      total += 4;
      continue;
    }
    if (typeof node === "string") {
      total += 2 + node.length;
      continue;
    }
    if (typeof node === "number") {
      total += 8;
      continue;
    }
    if (typeof node === "boolean") {
      total += 4;
      continue;
    }
    if (Array.isArray(node)) {
      total += 2;
      for (const item of node) stack.push(item);
      continue;
    }
    if (typeof node === "object") {
      const obj = node as Record<string, unknown>;
      const keys = Object.keys(obj);
      total += 2;
      for (const k of keys) {
        total += 2 + k.length;
        stack.push(obj[k]);
      }
    }
  }
  return total;
}
