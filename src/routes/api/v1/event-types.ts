import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  authenticateApiV1,
  apiError,
  apiSuccess,
} from "@/lib/api-v1-auth.server";
import { API_V1_MAX_PAGE_SIZE, resolveApiV1RateLimit, rateLimit } from "@/lib/rate-limit.server";

export const Route = createFileRoute("/api/v1/event-types")({
  server: {
    handlers: {
      /**
       * GET /api/v1/event-types
       * Scopes: event_types:read
       */
      GET: async ({ request }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/event-types",
          method: "GET",
          requiredScopes: ["event_types:read"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        // Per-endpoint rate limiting
        const rlConfig = resolveApiV1RateLimit("/api/v1/event-types", 120, 60);
        const rl = await rateLimit({
          bucket: "api.v1.event-types",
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

        // Parse pagination params with defaults
        const url = new URL(request.url);
        const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
        const pageSize = Math.min(
          API_V1_MAX_PAGE_SIZE,
          Math.max(1, parseInt(url.searchParams.get("limit") ?? "50", 10) || 50),
        );
        const offset = (page - 1) * pageSize;

        const { data, error, count } = await supabaseAdmin
          .from("services" as never)
          .select("*", { count: "exact" })
          .eq("company_id" as never, auth.context.companyId)
          .order("name" as never)
          .range(offset, offset + pageSize - 1);

        if (error) return apiError(500, "Internal server error");

        const totalPages = count ? Math.ceil(count / pageSize) : 0;
        return apiSuccess({
          data: data ?? [],
          pagination: {
            page,
            pageSize,
            total: count ?? 0,
            totalPages,
            hasMore: page < totalPages,
          },
        });
      },

      /**
       * POST /api/v1/event-types
       * Scopes: event_types:write
       * Body: { name, slug, duration_min, description?, booking_window_days? }
       */
      POST: async ({ request }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/event-types",
          method: "POST",
          requiredScopes: ["event_types:write"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        const body = await request.json().catch(() => null);
        if (!body) return apiError(400, "Invalid JSON body");

        const schema = z.object({
          name: z.string().min(1).max(100),
          slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/, "slug must be lowercase alphanumeric with hyphens"),
          duration_min: z.number().int().positive().min(5).max(480),
          description: z.string().max(2000).optional(),
          booking_window_days: z.number().int().positive().max(365).default(90),
          buffer_before_min: z.number().int().nonnegative().max(60).default(0),
          buffer_after_min: z.number().int().nonnegative().max(60).default(0),
        });

        const parsed = schema.safeParse(body);
        if (!parsed.success) {
          return apiError(400, `Invalid input: ${parsed.error.message}`);
        }

        // Check slug uniqueness within company
        const { data: existing } = await supabaseAdmin
          .from("services" as never)
          .select("id")
          .eq("slug" as never, parsed.data.slug)
          .eq("company_id" as never, auth.context.companyId)
          .maybeSingle();

        if (existing) {
          return apiError(409, "Event type with this slug already exists", "CONFLICT");
        }

        const { data, error } = await supabaseAdmin
          .from("services" as never)
          .insert({
            company_id: auth.context.companyId,
            name: parsed.data.name,
            slug: parsed.data.slug,
            duration_min: parsed.data.duration_min,
            description: parsed.data.description ?? null,
            booking_window_days: parsed.data.booking_window_days,
            buffer_before_min: parsed.data.buffer_before_min,
            buffer_after_min: parsed.data.buffer_after_min,
            is_active: true,
            created_at: new Date().toISOString(),
          } as never)
          .select("*")
          .single();

        if (error) {
          if (error.code === "23505") {
            return apiError(409, "Event type already exists", "CONFLICT");
          }
          return apiError(500, "Internal server error");
        }

        return apiSuccess({ data }, 201);
      },
    },
  },
});
