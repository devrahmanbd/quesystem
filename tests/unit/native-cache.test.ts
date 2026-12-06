import { describe, it, expect, beforeEach } from "vitest";
import { NativeTagCache } from "../../src/lib/native-cache.server";

describe("NativeTagCache (Zero-Fee In-Memory Engine)", () => {
  let cache: NativeTagCache;

  beforeEach(() => {
    cache = new NativeTagCache(10);
  });

  it("generates deterministic ETags", () => {
    const etag1 = cache.generateETag({ foo: "bar", num: 42 });
    const etag2 = cache.generateETag({ foo: "bar", num: 42 });
    expect(etag1).toBe(etag2);
    expect(etag1.startsWith('"')).toBe(true);
    expect(etag1.endsWith('"')).toBe(true);
  });

  it("evaluates If-None-Match correctly with weak and strong tags", () => {
    const etag = '"abc12345"';
    expect(cache.isNotModified('"abc12345"', etag)).toBe(true);
    expect(cache.isNotModified('W/"abc12345"', etag)).toBe(true);
    expect(cache.isNotModified('"different", "abc12345"', etag)).toBe(true);
    expect(cache.isNotModified("*", etag)).toBe(true);
    expect(cache.isNotModified('"mismatch"', etag)).toBe(false);
    expect(cache.isNotModified(null, etag)).toBe(false);
  });

  it("stores and retrieves fresh items", () => {
    cache.set(
      "page:/u/drjane",
      { title: "Dr. Jane Clinic" },
      {
        ttlSeconds: 60,
        tags: ["tenant:jane", "page:home"],
      },
    );

    const result = cache.get<{ title: string }>("page:/u/drjane");
    expect(result).not.toBeNull();
    expect(result?.isStale).toBe(false);
    expect(result?.value.title).toBe("Dr. Jane Clinic");
    expect(result?.etag).toBeTruthy();
  });

  it("invalidates all entries linked to specific tags upon publish", () => {
    cache.set("page:1", "Home Page", { tags: ["tenant:alpha", "page:home"] });
    cache.set("page:2", "About Page", { tags: ["tenant:alpha", "page:about"] });
    cache.set("page:3", "Beta Home", { tags: ["tenant:beta", "page:home"] });

    // Purge only tenant:alpha
    const purged = cache.invalidateTags(["tenant:alpha"]);
    expect(purged).toBe(2);

    expect(cache.get("page:1")).toBeNull();
    expect(cache.get("page:2")).toBeNull();
    expect(cache.get("page:3")).not.toBeNull();
  });

  it("enforces FIFO eviction when capacity is exceeded", () => {
    const smallCache = new NativeTagCache(3);
    smallCache.set("k1", "v1");
    smallCache.set("k2", "v2");
    smallCache.set("k3", "v3");
    smallCache.set("k4", "v4");

    expect(smallCache.get("k1")).toBeNull(); // evicted
    expect(smallCache.get("k4")?.value).toBe("v4");
  });

  it("handles stale-while-revalidate window correctly", async () => {
    // 0.05s TTL, 0.2s SWR
    cache.set("short-lived", "content", {
      ttlSeconds: 0.05,
      swrSeconds: 0.2,
    });

    // Fresh immediately
    expect(cache.get("short-lived")?.isStale).toBe(false);

    // Wait 70ms -> should be stale but within SWR window
    await new Promise((resolve) => setTimeout(resolve, 70));
    const staleResult = cache.get("short-lived");
    expect(staleResult).not.toBeNull();
    expect(staleResult?.isStale).toBe(true);

    // Wait another 200ms -> completely expired and evicted
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(cache.get("short-lived")).toBeNull();
  });
});
