import { describe, expect, it, vi } from "vitest";
import { QueryTimeoutError, withQueryTimeout } from "@/lib/query-timeout";

describe("withQueryTimeout", () => {
  it("returns the request value when it resolves within the UI recovery window", async () => {
    await expect(withQueryTimeout(Promise.resolve("ready"), "Workspace access", 20)).resolves.toBe(
      "ready",
    );
  });

  it("rejects a stalled request with a truthful recovery error", async () => {
    vi.useFakeTimers();
    const pending = new Promise<never>(() => undefined);
    const result = withQueryTimeout(pending, "Workspace access", 12_000);
    const assertion = expect(result).rejects.toBeInstanceOf(QueryTimeoutError);

    await vi.advanceTimersByTimeAsync(12_000);
    await assertion;
    vi.useRealTimers();
  });
});
