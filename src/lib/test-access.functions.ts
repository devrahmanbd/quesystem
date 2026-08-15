/**
 * Test Access API — Phase 9.1 (Non-production visual test environment).
 *
 * One server function, one job: hand out one-time access codes for the seeded
 * non-production tenant so nobody ever pastes test credentials into chat,
 * email, or tickets.
 *
 * Usage:
 *   requestTestAccess({ persona: "owner" | "staff" | "customer" })
 *       → { ok: true, code, persona, expiresAt, ttlMinutes, issuedId }
 *       → throws Response 400 { class: "Auth" }        (persona forbidden / malformed)
 *       → throws Response 429 { class: "RateLimited" } (per-IP bucket exhausted)
 *       → throws Response 503 { class: "Operational" } (secret missing)
 *
 * The function is fail-closed: with no TEST_ACCESS_SECRET it answers 503
 * instead of handing out unsigned codes. It is also persona-closed: the body
 * is validated against TEST_ACCESS_PERSONAS before anything else runs.
 *
 * Auth note: this endpoint is deliberately reachable WITHOUT operator login
 * so that QA partners and reviewers can request a code by themselves. The
 * codes only work against the seeded non-production tenant (the seed script
 * refuses production URLs), so the blast radius of a leaked code is a
 * synthetic demo environment — never customer data.
 */

import { createServerFn } from "@tanstack/react-start";
import { getRequestIP, getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { TEST_ACCESS_PERSONAS, type TestAccessPersona } from "./test-environment";
import { issueTestAccessCode, resolveAccessSecret, type IssueResult } from "./test-access.server";

function rateKeyForRequest(): string {
  const ip =
    getRequestHeader("cf-connecting-ip") ??
    getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ??
    getRequestIP({ xForwardedFor: true }) ??
    "unknown";
  return `ip:${ip}`;
}

export const requestTestAccess = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        persona: z.string().refine((p) => TEST_ACCESS_PERSONAS.includes(p as TestAccessPersona), {
          message: `persona must be one of: ${TEST_ACCESS_PERSONAS.join(", ")}`,
        }),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const result: IssueResult = issueTestAccessCode({
      persona: data.persona as TestAccessPersona,
      rateKey: rateKeyForRequest(),
    });
    if (!result.ok) {
      // Re-check whether the secret is missing — that is the only case that
      // degrades to 503; everything else the issuer already classified.
      const noSecret = !resolveAccessSecret(process.env);
      const status = noSecret ? 503 : result.class === "RateLimited" ? 429 : 400;
      const body = {
        ok: false as const,
        class: result.class,
        code: result.code,
        message: result.message,
        retryAfterSeconds: result.retryAfterSeconds,
      };
      throw new Response(JSON.stringify(body), {
        status,
        headers: {
          "content-type": "application/json",
          ...(result.retryAfterSeconds ? { "retry-after": String(result.retryAfterSeconds) } : {}),
        },
      });
    }
    return {
      ok: true as const,
      code: result.code,
      persona: result.persona,
      expiresAt: result.expiresAtSec,
      ttlMinutes: result.ttlMinutes,
      issuedId: result.issuedId,
    };
  });

/**
 * Redemption helper for downstream consumers (e.g. a demo landing page that
 * lets a visitor exchange a shared code for a persona-bound preview link).
 * Verification happens server-side; the caller never sees the secret.
 */
export const redeemTestAccessCodeFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ code: z.string().min(1).max(256) }).parse(d))
  .handler(async ({ data }) => {
    const { redeemTestAccessCode } = await import("./test-access.server");
    const result = redeemTestAccessCode(data.code);
    if (!result.ok) {
      const status = result.class === "Expired" ? 410 : 400;
      throw new Response(
        JSON.stringify({
          ok: false,
          class: result.class,
          code: result.code,
          message: result.message,
        }),
        { status, headers: { "content-type": "application/json" } },
      );
    }
    return { ok: true as const, persona: result.persona };
  });
