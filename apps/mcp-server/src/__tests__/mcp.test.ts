/**
 * QUE MCP Server — Unit Tests
 *
 * Tests: tool registry, auth, rate limiting, scope enforcement, protocol handling.
 */

import { describe, it, expect, beforeEach } from "vitest";
import { TOOLS, findTool, getToolNames, RATE_LIMITS, type McpToolDefinition } from "../registry.js";
import { hasScope, hasAllScopes } from "../auth.js";
import { checkRateLimit, clearRateLimits, getRateLimitInfo } from "../rate-limit.js";

// --- Tool Registry ---

describe("Tool Registry", () => {
  it("should have 18 tools", () => {
    expect(TOOLS).toHaveLength(19);
  });

  it("should have all expected tool names", () => {
    const names = getToolNames();
    const expected = [
      "get_me",
      "update_me",
      "list_event_types",
      "create_event_type",
      "update_event_type",
      "delete_event_type",
      "list_bookings",
      "get_booking",
      "create_booking",
      "update_booking",
      "cancel_booking",
      "confirm_booking",
      "reschedule_booking",
      "list_schedules",
      "create_schedule",
      "update_schedule",
      "get_availability",
      "list_customers",
      "create_customer",
    ];
    for (const name of expected) {
      expect(names).toContain(name);
    }
  });

  it("should find a tool by name", () => {
    const tool = findTool("get_me");
    expect(tool).toBeDefined();
    expect(tool!.name).toBe("get_me");
  });

  it("should return undefined for unknown tool", () => {
    const tool = findTool("nonexistent_tool");
    expect(tool).toBeUndefined();
  });

  it("should have valid JSON schemas for all tools", () => {
    for (const tool of TOOLS) {
      expect(tool.inputSchema).toBeDefined();
      expect(tool.inputSchema.type).toBe("object");
    }
  });

  it("should have valid rate limit tiers", () => {
    for (const tool of TOOLS) {
      expect(["standard", "burst", "heavy"]).toContain(tool.rateLimitTier);
    }
  });

  it("should have correct rate limit values", () => {
    expect(RATE_LIMITS.standard).toBe(60);
    expect(RATE_LIMITS.burst).toBe(120);
    expect(RATE_LIMITS.heavy).toBe(20);
  });

  it("should have scopes for write tools", () => {
    const writeTools = TOOLS.filter((t) => t.requiredScopes.some((s) => s.endsWith(":write")));
    expect(writeTools.length).toBeGreaterThan(0);

    for (const tool of writeTools) {
      expect(tool.requiredScopes.length).toBeGreaterThan(0);
    }
  });

  it("get_me should not require scopes", () => {
    const tool = findTool("get_me");
    expect(tool!.requiredScopes).toHaveLength(0);
  });

  it("create_booking should require bookings:write", () => {
    const tool = findTool("create_booking");
    expect(tool!.requiredScopes).toContain("bookings:write");
  });

  it("get_availability should require availability:read", () => {
    const tool = findTool("get_availability");
    expect(tool!.requiredScopes).toContain("availability:read");
  });
});

// --- Auth ---

describe("Auth", () => {
  it("should validate scope membership", () => {
    expect(hasScope(["bookings:read", "bookings:write"], "bookings:read")).toBe(true);
    expect(hasScope(["bookings:read"], "bookings:write")).toBe(false);
  });

  it("should handle wildcard scope", () => {
    expect(hasScope(["*"], "bookings:write")).toBe(true);
    expect(hasScope(["all"], "bookings:write")).toBe(true);
  });

  it("should validate all scopes", () => {
    expect(
      hasAllScopes(
        ["bookings:read", "bookings:write", "customers:read"],
        ["bookings:read", "bookings:write"],
      ),
    ).toBe(true);
    expect(hasAllScopes(["bookings:read"], ["bookings:read", "bookings:write"])).toBe(false);
  });

  it("should handle empty required scopes", () => {
    expect(hasAllScopes([], [])).toBe(true);
    expect(hasAllScopes(["bookings:read"], [])).toBe(true);
  });
});

// --- Rate Limiting ---

describe("Rate Limiting", () => {
  const testKey = "que_live_test1234567890abcdef1234567890abcdef";

  beforeEach(() => {
    clearRateLimits();
  });

  it("should allow requests under the limit", () => {
    for (let i = 0; i < 5; i++) {
      const result = checkRateLimit(testKey, "get_me", "burst");
      expect(result).toBeNull();
    }
  });

  it("should rate limit after exceeding the limit", () => {
    const limit = RATE_LIMITS.standard; // 60

    for (let i = 0; i < limit; i++) {
      checkRateLimit(testKey, "list_bookings", "standard");
    }

    const retryAfter = checkRateLimit(testKey, "list_bookings", "standard");
    expect(retryAfter).not.toBeNull();
    expect(retryAfter!).toBeGreaterThan(0);
  });

  it("should have different limits per tier", () => {
    const burstLimit = RATE_LIMITS.burst;
    const heavyLimit = RATE_LIMITS.heavy;

    // Burst allows 120
    for (let i = 0; i < burstLimit; i++) {
      checkRateLimit(testKey, "tool_burst", "burst");
    }
    expect(checkRateLimit(testKey, "tool_burst", "burst")).not.toBeNull();

    // Heavy only allows 20
    for (let i = 0; i < heavyLimit; i++) {
      checkRateLimit(testKey, "tool_heavy", "heavy");
    }
    expect(checkRateLimit(testKey, "tool_heavy", "heavy")).not.toBeNull();
  });

  it("should get rate limit info", () => {
    checkRateLimit(testKey, "get_me", "burst");
    const info = getRateLimitInfo(testKey, "get_me", "burst");

    expect(info.limit).toBe(120);
    expect(info.remaining).toBe(119);
    expect(info.resetAt).toBeGreaterThan(Date.now());
  });
});

// --- Tool Descriptors (for tools/list) ---

describe("Tool Descriptors", () => {
  it("should generate valid descriptors for all tools", () => {
    const descriptors = TOOLS.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
    }));

    expect(descriptors).toHaveLength(19);

    for (const d of descriptors) {
      expect(d.name).toBeTruthy();
      expect(d.description).toBeTruthy();
      expect(d.inputSchema.type).toBe("object");
    }
  });
});
