import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  authenticateApiV1,
  apiError,
  apiSuccess,
} from "@/lib/api-v1-auth.server";
import { resolveApiV1RateLimit, rateLimit } from "@/lib/rate-limit.server";

export const Route = createFileRoute("/api/v1/me")({
  server: {
    handlers: {
      /**
       * GET /api/v1/me
       * Scopes: any (no scope required — identity check only)
       * Returns the authenticated company context and key scopes.
       */
      GET: async ({ request }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/me",
          method: "GET",
          requiredScopes: [],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        // Per-endpoint rate limiting
        const rlConfig = resolveApiV1RateLimit("/api/v1/me", 300, 60);
        const rl = await rateLimit({
          bucket: "api.v1.me",
          key: auth.context.keyId,
          limit: rlConfig.limit,
          windowSec: rlConfig.windowSec,
          tier: "API",
          tenantId: auth.context.companyId,
          failureMode: "closed",
        });
        if (!rl.ok) {
          return apiError(429, "Rate limit exceeded", "RATE_LIMITED");
        }

        // Get company details
        const { data: company, error: companyError } = await supabaseAdmin
          .from("companies" as never)
          .select("id, name, slug, plan_id, status")
          .eq("id" as never, auth.context.companyId)
          .maybeSingle();

        if (companyError || !company) {
          return apiError(500, "Internal server error");
        }

        return apiSuccess({
          data: {
            company_id: auth.context.companyId,
            company_slug: (company as any).slug ?? "",
            company_name: (company as any).name ?? "",
            key_id: auth.context.keyId,
            key_name: auth.context.keyName,
            scopes: auth.context.scopes,
            environment: auth.context.environment,
          },
        });
      },

      /**
       * PATCH /api/v1/me
       * Scopes: any (profile update)
       * Body: { name?, timezone?, locale? }
       */
      PATCH: async ({ request }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/me",
          method: "PATCH",
          requiredScopes: [],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        // Per-endpoint rate limiting (write ops are more restricted)
        const rlConfig = resolveApiV1RateLimit("/api/v1/me", 60, 60);
        const rl = await rateLimit({
          bucket: "api.v1.me.write",
          key: auth.context.keyId,
          limit: rlConfig.limit,
          windowSec: rlConfig.windowSec,
          tier: "API",
          tenantId: auth.context.companyId,
          failureMode: "closed",
        });
        if (!rl.ok) {
          return apiError(429, "Rate limit exceeded", "RATE_LIMITED");
        }

        const body = await request.json().catch(() => null);
        if (!body) return apiError(400, "Invalid JSON body");

        const { name, timezone, locale } = body;
        const updates: Record<string, unknown> = {};
        if (typeof name === "string" && name.trim()) updates.name = name.trim();
        if (typeof timezone === "string" && timezone.trim()) updates.timezone = timezone.trim();
        if (typeof locale === "string" && locale.trim()) updates.locale = locale.trim();

        if (Object.keys(updates).length === 0) {
          return apiError(400, "No valid fields to update");
        }

        const { error } = await supabaseAdmin
          .from("companies" as never)
          .update(updates as never)
          .eq("id" as never, auth.context.companyId);

        if (error) return apiError(500, "Internal server error");

        return apiSuccess({ data: { updated: Object.keys(updates) } });
      },
    },
  },
});
