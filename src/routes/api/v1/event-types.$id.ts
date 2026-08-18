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

export const Route = createFileRoute("/api/v1/event-types/$id")({
  server: {
    handlers: {
      /**
       * GET /api/v1/event-types/:id
       * Scopes: event_types:read
       */
      GET: async ({ request, params }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/event-types/:id",
          method: "GET",
          requiredScopes: ["event_types:read"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        // Per-endpoint rate limiting
        const rlConfig = resolveApiV1RateLimit("/api/v1/event-types", 120, 60);
        const rl = await rateLimit({
          bucket: "api.v1.event-types.detail",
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
          .from("services" as never)
          .select("*")
          .eq("id" as never, params.id)
          .eq("company_id" as never, auth.context.companyId)
          .maybeSingle();

        if (error || !data) {
          return apiError(404, "Event type not found", "NOT_FOUND");
        }

        return apiSuccess({ data });
      },

      /**
       * PATCH /api/v1/event-types/:id
       * Scopes: event_types:write
       * Body: { name?, slug?, duration_min?, description?, is_active? }
       */
      PATCH: async ({ request, params }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/event-types/:id",
          method: "PATCH",
          requiredScopes: ["event_types:write"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        // Per-endpoint rate limiting (write ops)
        const rlConfig = resolveApiV1RateLimit("/api/v1/event-types", 60, 60);
        const rl = await rateLimit({
          bucket: "api.v1.event-types.write",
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
          .from("services" as never)
          .select("id")
          .eq("id" as never, params.id)
          .eq("company_id" as never, auth.context.companyId)
          .maybeSingle();

        if (lookupError || !existing) {
          return apiError(404, "Event type not found or not owned by this company", "NOT_FOUND");
        }

        const body = await request.json().catch(() => null);
        if (!body) return apiError(400, "Invalid JSON body");

        const schema = z.object({
          name: z.string().min(1).max(100).optional(),
          slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/).optional(),
          duration_min: z.number().int().positive().min(5).max(480).optional(),
          description: z.string().max(2000).nullable().optional(),
          is_active: z.boolean().optional(),
        });

        const parsed = schema.safeParse(body);
        if (!parsed.success) {
          return apiError(400, `Invalid input: ${parsed.error.message}`);
        }

        // If slug is being changed, check uniqueness
        if (parsed.data.slug) {
          const { data: slugConflict } = await supabaseAdmin
            .from("services" as never)
            .select("id")
            .eq("slug" as never, parsed.data.slug)
            .eq("company_id" as never, auth.context.companyId)
            .neq("id" as never, params.id)
            .maybeSingle();

          if (slugConflict) {
            return apiError(409, "Event type with this slug already exists", "CONFLICT");
          }
        }

        const { data, error } = await supabaseAdmin
          .from("services" as never)
          .update(parsed.data as never)
          .eq("id" as never, params.id)
          .select("*")
          .single();

        if (error) return apiError(500, "Internal server error");

        return apiSuccess({ data });
      },

      /**
       * DELETE /api/v1/event-types/:id
       * Scopes: event_types:write
       * Soft-deletes by setting is_active = false
       */
      DELETE: async ({ request, params }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/event-types/:id",
          method: "DELETE",
          requiredScopes: ["event_types:write"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        // Per-endpoint rate limiting (delete ops)
        const rlConfig = resolveApiV1RateLimit("/api/v1/event-types", 30, 60);
        const rl = await rateLimit({
          bucket: "api.v1.event-types.delete",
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
          .from("services" as never)
          .select("id")
          .eq("id" as never, params.id)
          .eq("company_id" as never, auth.context.companyId)
          .maybeSingle();

        if (lookupError || !existing) {
          return apiError(404, "Event type not found or not owned by this company", "NOT_FOUND");
        }

        // Soft-delete: set is_active = false
        const { error } = await supabaseAdmin
          .from("services" as never)
          .update({ is_active: false } as never)
          .eq("id" as never, params.id);

        if (error) return apiError(500, "Internal server error");

        return apiSuccess({ data: { deleted: true, id: params.id } });
      },
    },
  },
});
