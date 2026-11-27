import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { trustedClientIp, windowResetSeconds } from "@/lib/rate-limit.server";

/**
 * Brute-force protection for credential-based auth, layered on the
 * `check_rate_limit` RPC (epoch-aligned fixed windows):
 *
 *   1. per email+IP — 5 attempts / 15 min (the original layer);
 *   2. per IP across all emails — 50 attempts / 15 min, so rotating
 *      addresses against one account, or spraying many accounts from
 *      one address, both stay bounded.
 *
 * Fail-closed: any RPC failure denies with a short retry.
 *
 * There is NO domain-based exemption. An unconditional bypass for
 * the synthetic E2E persona domain previously skipped this check
 * entirely; it was removed in the 2026-11-27 hardening round — the
 * domain confers no authentication or verification privilege, and
 * the personas are limited exactly like any other identity. The client
 * IP comes from trusted-proxy resolution (rate-limit.server), never
 * from a raw forwarding header.
 */
export const AUTH_RATE_LIMIT_WINDOW_SECONDS = 900; // 15 min
export const AUTH_RATE_LIMIT_PER_EMAIL_IP = 5;
export const AUTH_RATE_LIMIT_PER_IP = 50;

export type AuthRateLimitDecision =
  | { allowed: true }
  | { allowed: false; retryInSeconds: number; message: string };

type AuthRateLimitRpc = (
  bucket: string,
  key: string,
  limit: number,
  windowSeconds: number,
) => Promise<boolean>;

export async function evaluateAuthRateLimit(opts: {
  email: string;
  action: string;
  ip: string;
  rpc: AuthRateLimitRpc;
}): Promise<AuthRateLimitDecision> {
  const retryInSeconds = windowResetSeconds(AUTH_RATE_LIMIT_WINDOW_SECONDS);
  try {
    const emailIpOk = await opts.rpc(
      `auth.${opts.action}`,
      `${opts.email}|${opts.ip}`,
      AUTH_RATE_LIMIT_PER_EMAIL_IP,
      AUTH_RATE_LIMIT_WINDOW_SECONDS,
    );
    if (!emailIpOk) {
      return {
        allowed: false,
        retryInSeconds,
        message: `Too many ${opts.action} attempts. Please wait 15 minutes.`,
      };
    }
    const ipOk = await opts.rpc(
      "auth.ip",
      opts.ip,
      AUTH_RATE_LIMIT_PER_IP,
      AUTH_RATE_LIMIT_WINDOW_SECONDS,
    );
    if (!ipOk) {
      return {
        allowed: false,
        retryInSeconds,
        message:
          "Too many authentication attempts from this network. Please wait 15 minutes.",
      };
    }
    return { allowed: true };
  } catch {
    return {
      allowed: false,
      retryInSeconds: 60,
      message: "Authentication temporarily unavailable. Please try again shortly.",
    };
  }
}

export const checkAuthRateLimit = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        email: z.string().email().max(320),
        action: z
          .enum(["signin", "signup", "reset", "magic_link", "otp", "forgot"])
          .default("signin"),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ip = await trustedClientIp();
    const decision = await evaluateAuthRateLimit({
      email: data.email.toLowerCase(),
      action: data.action,
      ip,
      rpc: async (bucket, key, limit, windowSeconds) => {
        const { data: ok, error } = await supabaseAdmin.rpc("check_rate_limit", {
          _bucket: bucket,
          _key: key,
          _limit: limit,
          _window_seconds: windowSeconds,
        });
        if (error) {
          console.error("rate limit rpc failed — failing closed", error);
          throw error;
        }
        return Boolean(ok);
      },
    });
    return decision.allowed
      ? { allowed: true as const }
      : {
          allowed: false as const,
          retryInSeconds: decision.retryInSeconds,
          message: decision.message,
        };
  });
