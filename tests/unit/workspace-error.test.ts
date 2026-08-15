import { describe, expect, it } from "vitest";
import {
  classifySupabaseError,
  logWorkspaceFailure,
  messageForClient,
  WorkspaceError,
  WORKSPACE_ERROR_CLASSES,
} from "../../src/lib/workspace-error.server";

describe("WorkspaceError taxonomy", () => {
  it("defines the full, stable classification set the rest of the system keys off", () => {
    expect(WORKSPACE_ERROR_CLASSES).toEqual([
      "transient",
      "timeout",
      "not_found",
      "permission",
      "quota",
      "conflict",
      "client",
      "unknown",
    ]);
  });

  it("carries a stable klass, endpoint, retryable flag and code on every instance", () => {
    const error = new WorkspaceError({
      klass: "transient",
      endpoint: "getOwnerWorkspacePulse",
      code: "53300",
      internal: { detail: "too many connections" },
    });
    expect(error.klass).toBe("transient");
    expect(error.endpoint).toBe("getOwnerWorkspacePulse");
    expect(error.code).toBe("53300");
    expect(error.retryable).toBe(true);
    // Internal context exists for logs but never leaks into the public message.
    expect(error.internal.detail).toBe("too many connections");
    expect(error.message).not.toContain("too many connections");
  });

  it("defaults retryable by class: transient, timeout, and quota are retryable", () => {
    expect(new WorkspaceError({ klass: "transient", endpoint: "x" }).retryable).toBe(true);
    expect(new WorkspaceError({ klass: "timeout", endpoint: "x" }).retryable).toBe(true);
    expect(new WorkspaceError({ klass: "quota", endpoint: "x" }).retryable).toBe(true);
    expect(new WorkspaceError({ klass: "permission", endpoint: "x" }).retryable).toBe(false);
    expect(new WorkspaceError({ klass: "not_found", endpoint: "x" }).retryable).toBe(false);
    expect(new WorkspaceError({ klass: "client", endpoint: "x" }).retryable).toBe(false);
  });

  it("extends Error so it remains catchable and rethrowable as a normal Error", () => {
    const error = new WorkspaceError({ klass: "unknown", endpoint: "x" });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("WorkspaceError");
  });
});

describe("classifySupabaseError", () => {
  it("maps the PostgREST/Postgres codes it knows to stable classes", () => {
    const samples: Array<[string, number | undefined, string]> = [
      ["PGRST116", undefined, "not_found"],
      [undefined, 404, "not_found"],
      [undefined, 500, "transient"],
      [undefined, 503, "transient"],
      [undefined, 401, "permission"],
      [undefined, 403, "permission"],
      [undefined, 429, "quota"],
      ["23505", undefined, "conflict"],
      ["23503", undefined, "conflict"],
      ["53300", undefined, "transient"],
      ["53400", undefined, "transient"],
      ["40P01", undefined, "transient"],
      ["40001", undefined, "transient"],
      ["57014", undefined, "timeout"],
      ["PGRST204", undefined, "client"],
      ["PGRST109", undefined, "client"],
      ["PGRST202", undefined, "client"],
      ["23514", undefined, "client"],
      ["PGRST118", undefined, "unknown"],
    ];
    for (const [code, status, expected] of samples) {
      const input = { code, message: "x", status } as never;
      expect(classifySupabaseError(input)).toBe(expected);
    }
  });

  it("classifies application admission failures (P0001) as quota or client by message", () => {
    const admission = (message: string): string =>
      classifySupabaseError({ code: "P0001", message, status: undefined } as never);
    expect(admission("Booking window overlaps an existing appointment")).toBe("quota");
    expect(admission("Daily capacity limit reached")).toBe("quota");
    expect(admission("Invalid start time")).toBe("client");
  });

  it("classifies network-shaped JS errors as transient", () => {
    expect(classifySupabaseError(new TypeError("Failed to fetch"))).toBe("transient");
    expect(
      classifySupabaseError(new DOMException("The operation was aborted.", "AbortError")),
    ).toBe("transient");
  });

  it("does not crash on anything thrown at it — null, primitives, and garbage stay unknown", () => {
    expect(classifySupabaseError(null)).toBe("unknown");
    expect(classifySupabaseError("string error")).toBe("unknown");
    expect(classifySupabaseError(5)).toBe("unknown");
    expect(classifySupabaseError({})).toBe("unknown");
    expect(classifySupabaseError(undefined)).toBe("unknown");
  });

  it("classifies a plain Error with no recognized signature as unknown", () => {
    expect(classifySupabaseError(new Error("something unrelated"))).toBe("unknown");
  });
});

describe("messageForClient", () => {
  it("returns stable, generic, credential-safe messages for every known klass", () => {
    for (const klass of WORKSPACE_ERROR_CLASSES) {
      const message = messageForClient(klass);
      expect(typeof message).toBe("string");
      expect(message.length).toBeGreaterThan(0);
      // Messages must never leak infrastructure, credentials, or internal jargon.
      expect(message).not.toMatch(
        /postgres|supabase|jwt|token|sql|connection refused|database|pgrst|40[13]|500/i,
      );
    }
  });

  it("returns distinct messages so operators can tell apart a slow service and an authorization problem", () => {
    const distinct = new Set([
      messageForClient("transient"),
      messageForClient("permission"),
      messageForClient("timeout"),
      messageForClient("not_found"),
    ]);
    expect(distinct.size).toBe(4);
  });

  it("marks transient/timeout/unknown with the right tone for the status chip", () => {
    // None of the client messages instruct the user to contact support or
    // blame themselves — the chip stays an observation, not an escalation.
    for (const klass of ["transient", "timeout", "unknown"] as const) {
      const message = messageForClient(klass);
      expect(message).not.toMatch(/contact support|call us|report this/i);
    }
  });
});

describe("logWorkspaceFailure (output contract)", () => {
  it("emits a single-line, sanitizer-bounded JSON record for console ingestion", () => {
    const lines: string[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => lines.push(String(args[0] ?? ""));
    try {
      logWorkspaceFailure({
        endpoint: "getOwnerWorkspacePulse",
        klass: "transient",
        code: "53300",
        latencyMs: 42,
        detail: "too many connections",
      });
    } finally {
      console.error = original;
    }
    expect(lines.length).toBe(1);
    const parsed = JSON.parse(lines[0]);
    expect(parsed.service).toBe("workspace-data");
    expect(parsed.endpoint).toBe("getOwnerWorkspacePulse");
    expect(parsed.error_class).toBe("transient");
    expect(parsed.error_code).toBe("53300");
    expect(parsed.latency_ms).toBe(42);
    expect(parsed.ts).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    // No newlines anywhere in the payload — one record per line, always.
    expect(lines[0].includes("\n")).toBe(false);
  });

  it("truncates and sanitizes long or control-laden boundary strings", () => {
    const lines: string[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => lines.push(String(args[0] ?? ""));
    try {
      const long = "a".repeat(500);
      const dirty = "ok\u0000null\u001Fbyte\u007Fdelete";
      logWorkspaceFailure({
        endpoint: "x".repeat(400),
        klass: "client",
        detail: long,
        hint: dirty,
      });
    } finally {
      console.error = original;
    }
    const parsed = JSON.parse(lines[0]);
    expect(parsed.endpoint.length).toBeLessThanOrEqual(120);
    expect(parsed.detail.length).toBeLessThanOrEqual(120);
    expect(parsed.hint).not.toContain("\u0000");
    expect(parsed.hint).not.toContain("\u007F");
  });
});
