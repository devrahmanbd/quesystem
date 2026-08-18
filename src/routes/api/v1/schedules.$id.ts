import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  authenticateApiV1,
  apiError,
  apiSuccess,
} from "@/lib/api-v1-auth.server";
import { resolveApiV1RateLimit, rateLimit } from "@/lib/rate-limit.server";

export const Route = createFileRoute("/api/v1/schedules/$id")({
  server: {
    handlers: {
      /**
       * GET /api/v1/schedules/:id
       * Scopes: schedules:read
       */
      GET: async ({ request, params }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/schedules/:id",
          method: "GET",
          requiredScopes: ["schedules:read"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        // Per-endpoint rate limiting
        const rlConfig = resolveApiV1RateLimit("/api/v1/schedules", 120, 60);
        const rl = await rateLimit({
          bucket: "api.v1.schedules.detail",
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

        const { data, error } = await supabaseAdmin
          .from("schedules" as never)
          .select("*")
          .eq("id" as never, params.id)
          .eq("company_id" as never, auth.context.companyId)
          .maybeSingle();

        if (error || !data) {
          return apiError(404, "Schedule not found", "NOT_FOUND");
        }

        return apiSuccess({ data });
      },

      /**
       * PATCH /api/v1/schedules/:id
       * Scopes: schedules:write
       * Body: { name?, timezone?, working_hours?, is_active? }
       */
      PATCH: async ({ request, params }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/schedules/:id",
          method: "PATCH",
          requiredScopes: ["schedules:write"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        // Per-endpoint rate limiting (write ops)
        const rlConfig = resolveApiV1RateLimit("/api/v1/schedules", 60, 60);
        const rl = await rateLimit({
          bucket: "api.v1.schedules.write",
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

        // Verify ownership
        const { data: existing, error: lookupError } = await supabaseAdmin
          .from("schedules" as never)
          .select("id")
          .eq("id" as never, params.id)
          .eq("company_id" as never, auth.context.companyId)
          .maybeSingle();

        if (lookupError || !existing) {
          return apiError(404, "Schedule not found or not owned by this company", "NOT_FOUND");
        }

        const body = await request.json().catch(() => null);
        if (!body) return apiError(400, "Invalid JSON body");

        const schema = z.object({
          name: z.string().min(1).max(100).optional(),
          timezone: z.string().min(1).max(64).optional(),
          working_hours: z
            .array(
              z.object({
                day: z.number().int().min(0).max(6),
                start: z.string().regex(/^\d{2}:\d{2}$/),
                end: z.string().regex(/^\d{2}:\d{2}$/),
              }),
            )
            .min(1)
            .max(7)
            .optional(),
          is_active: z.boolean().optional(),
        });

        const parsed = schema.safeParse(body);
        if (!parsed.success) {
          return apiError(400, `Invalid input: ${parsed.error.message}`);
        }

        const { data, error } = await supabaseAdmin
          .from("schedules" as never)
          .update(parsed.data as never)
          .eq("id" as never, params.id)
          .select("*")
          .single();

        if (error) return apiError(500, "Internal server error");

        return apiSuccess({ data });
      },

      /**
       * DELETE /api/v1/schedules/:id
       * Scopes: schedules:write
       * Soft-deletes by setting is_active = false
       */
      DELETE: async ({ request, params }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/schedules/:id",
          method: "DELETE",
          requiredScopes: ["schedules:write"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        // Per-endpoint rate limiting (delete ops)
        const rlConfig = resolveApiV1RateLimit("/api/v1/schedules", 30, 60);
        const rl = await rateLimit({
          bucket: "api.v1.schedules.delete",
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

        // Verify ownership
        const { data: existing, error: lookupError } = await supabaseAdmin
          .from("schedules" as never)
          .select("id")
          .eq("id" as never, params.id)
          .eq("company_id" as never, auth.context.companyId)
          .maybeSingle();

        if (lookupError || !existing) {
          return apiError(404, "Schedule not found or not owned by this company", "NOT_FOUND");
        }

        // Soft-delete
        const { error } = await supabaseAdmin
          .from("schedules" as never)
          .update({ is_active: false } as never)
          .eq("id" as never, params.id);

        if (error) return apiError(500, "Internal server error");

        return apiSuccess({ data: { deleted: true, id: params.id } });
      },
    },
  },
});
