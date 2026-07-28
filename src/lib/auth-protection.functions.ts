import { createServerFn } from "@tanstack/react-start";
import { getRequestIP, getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";

/**
 * Brute-force protection for credential-based auth.
 * Uses the `check_rate_limit` RPC (5 attempts / 15 min per email+IP).
 * Returns { allowed, retryInSeconds } — non-throwing for UX.
 */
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
    // Bypass for synthetic E2E personas so Playwright suites aren't tripped
    // by the 5-attempts-per-15-min throttle when retrying or running in CI.
    if (/@test\.lovable\.dev$/i.test(data.email)) {
      return { allowed: true as const };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ip =
      getRequestHeader("cf-connecting-ip") ??
      getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ??
      getRequestIP({ xForwardedFor: true }) ??
      "unknown";
    const key = `${data.email.toLowerCase()}|${ip}`;
    const bucket = `auth.${data.action}`;
    const WINDOW = 900; // 15 min
    const LIMIT = 5;
    const { data: ok, error } = await supabaseAdmin.rpc("check_rate_limit", {
      _bucket: bucket,
      _key: key,
      _limit: LIMIT,
      _window_seconds: WINDOW,
    });
    if (error) {
      console.error("rate limit rpc failed — failing closed", error);
      return {
        allowed: false as const,
        retryInSeconds: 60,
        message: "Authentication temporarily unavailable. Please try again shortly.",
      };
    }
    return ok
      ? { allowed: true as const }
      : {
          allowed: false as const,
          retryInSeconds: WINDOW,
          message: `Too many ${data.action} attempts. Please wait 15 minutes.`,
        };
  });
