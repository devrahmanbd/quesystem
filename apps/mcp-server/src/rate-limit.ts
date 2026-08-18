/**
 * QUE MCP Server — Rate Limiting
 *
 * Per-key, per-tool, per-minute rate limiting.
 * In-memory sliding window counter.
 */

import { RATE_LIMITS } from "./registry.js";

interface RateLimitEntry {
  count: number;
  windowStart: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

const WINDOW_MS = 60_000; // 1 minute

/**
 * Check if a tool call is within rate limits.
 * Returns null if allowed, or the retry-after seconds if rate limited.
 */
export function checkRateLimit(
  apiKey: string,
  toolName: string,
  tier: "standard" | "burst" | "heavy",
): number | null {
  const limit = RATE_LIMITS[tier] ?? RATE_LIMITS.standard;
  const key = `${apiKey}:${toolName}`;
  const now = Date.now();

  const entry = rateLimitStore.get(key);

  if (!entry || now - entry.windowStart > WINDOW_MS) {
    // New window
    rateLimitStore.set(key, { count: 1, windowStart: now });
    return null;
  }

  if (entry.count >= limit) {
    // Rate limited
    const retryAfter = Math.ceil((entry.windowStart + WINDOW_MS - now) / 1000);
    return Math.max(1, retryAfter);
  }

  entry.count++;
  return null;
}

/**
 * Clear rate limit entries (for testing).
 */
export function clearRateLimits(): void {
  rateLimitStore.clear();
}

/**
 * Get current rate limit info for a key/tool.
 */
export function getRateLimitInfo(
  apiKey: string,
  toolName: string,
  tier: "standard" | "burst" | "heavy",
): { limit: number; remaining: number; resetAt: number } {
  const limit = RATE_LIMITS[tier] ?? RATE_LIMITS.standard;
  const key = `${apiKey}:${toolName}`;
  const now = Date.now();
  const entry = rateLimitStore.get(key);

  if (!entry || now - entry.windowStart > WINDOW_MS) {
    return { limit, remaining: limit, resetAt: now + WINDOW_MS };
  }

  return {
    limit,
    remaining: Math.max(0, limit - entry.count),
    resetAt: entry.windowStart + WINDOW_MS,
  };
}
