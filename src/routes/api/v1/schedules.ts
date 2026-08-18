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

export const Route = createFileRoute("/api/v1/schedules")({
  server: {
    handlers: {
      /**
       * GET /api/v1/schedules
       * Scopes: schedules:read
       */
      GET: async ({ request }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/schedules",
          method: "GET",
          requiredScopes: ["schedules:read"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        // Per-endpoint rate limiting
        const rlConfig = resolveApiV1RateLimit("/api/v1/schedules", 120, 60);
        const rl = await rateLimit({
          bucket: "api.v1.schedules",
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
          .from("schedules" as never)
          .select("*", { count: "exact" })
          .eq("company_id" as never, auth.context.companyId)
          .order("created_at" as never, { ascending: false })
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
       * POST /api/v1/schedules
       * Scopes: schedules:write
       * Body: { name, timezone, working_hours: [{ day, start, end }] }
       */
      POST: async ({ request }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/schedules",
          method: "POST",
          requiredScopes: ["schedules:write"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        const body = await request.json().catch(() => null);
        if (!body) return apiError(400, "Invalid JSON body");

        const schema = z.object({
          name: z.string().min(1).max(100),
          timezone: z.string().min(1).max(64),
          working_hours: z
            .array(
              z.object({
                day: z.number().int().min(0).max(6),
                start: z.string().regex(/^\d{2}:\d{2}$/),
                end: z.string().regex(/^\d{2}:\d{2}$/),
              }),
            )
            .min(1)
            .max(7),
        });

        const parsed = schema.safeParse(body);
        if (!parsed.success) {
          return apiError(400, `Invalid input: ${parsed.error.message}`);
        }

        const { data, error } = await supabaseAdmin
          .from("schedules" as never)
          .insert({
            company_id: auth.context.companyId,
            name: parsed.data.name,
            timezone: parsed.data.timezone,
            working_hours: parsed.data.working_hours,
            is_active: true,
            created_at: new Date().toISOString(),
          } as never)
          .select("*")
          .single();

        if (error) return apiError(500, "Internal server error");

        return apiSuccess({ data }, 201);
      },
    },
  },
});
