import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  authenticateApiV1,
  apiError,
  apiSuccess,
} from "@/lib/api-v1-auth.server";
import { resolveApiV1RateLimit, rateLimit, API_V1_MAX_PAGE_SIZE } from "@/lib/rate-limit.server";

export const Route = createFileRoute("/api/v1/bookings")({
  server: {
    handlers: {
      /**
       * GET /api/v1/bookings?status=confirmed&from=2026-01-01&to=2026-12-31&page=1&limit=50
       * Scopes: bookings:read
       */
      GET: async ({ request }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/bookings",
          method: "GET",
          requiredScopes: ["bookings:read"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        // Per-endpoint rate limiting
        const rlConfig = resolveApiV1RateLimit("/api/v1/bookings", 120, 60);
        const rl = await rateLimit({
          bucket: "api.v1.bookings.read",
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

        const url = new URL(request.url);
        const status = url.searchParams.get("status");
        const from = url.searchParams.get("from");
        const to = url.searchParams.get("to");
        const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1") || 1);
        const limit = Math.min(API_V1_MAX_PAGE_SIZE, Math.max(1, parseInt(url.searchParams.get("limit") ?? "50") || 50));
        const offset = (page - 1) * limit;

        let query = supabaseAdmin
          .from("bookings" as never)
          .select("*", { count: "exact" })
          .eq("company_id" as never, auth.context.companyId);

        if (status) query = query.eq("status" as never, status);
        if (from) query = query.gte("start_time" as never, from);
        if (to) query = query.lte("start_time" as never, to);

        const { data, error, count } = await query
          .order("start_time" as never, { ascending: true })
          .range(offset, offset + limit - 1);

        if (error) return apiError(500, "Internal server error");

        return apiSuccess({
          data: data ?? [],
          pagination: {
            page,
            limit,
            total: count ?? 0,
            totalPages: Math.ceil((count ?? 0) / limit),
          },
        });
      },

      /**
       * POST /api/v1/bookings
       * Scopes: bookings:write
       * Body: { service_id, staff_id, start_time, duration_min, customer_name, customer_email, customer_phone? }
       */
      POST: async ({ request }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/bookings",
          method: "POST",
          requiredScopes: ["bookings:write"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        // Per-endpoint rate limiting (stricter for writes)
        const rlConfig = resolveApiV1RateLimit("/api/v1/bookings", 30, 60);
        const rl = await rateLimit({
          bucket: "api.v1.bookings.write",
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

        const schema = z.object({
          service_id: z.string().uuid(),
          staff_id: z.string().uuid().optional(),
          start_time: z.string().datetime(),
          duration_min: z.number().int().positive().default(30),
          customer_name: z.string().min(1).max(200),
          customer_email: z.string().email().max(320),
          customer_phone: z.string().max(50).optional(),
          notes: z.string().max(2000).optional(),
        });

        const parsed = schema.safeParse(body);
        if (!parsed.success) {
          return apiError(400, `Invalid input: ${parsed.error.message}`);
        }

        // Verify service belongs to company
        const { data: service } = await supabaseAdmin
          .from("services" as never)
          .select("id, company_id, duration_min")
          .eq("id" as never, parsed.data.service_id)
          .eq("company_id" as never, auth.context.companyId)
          .maybeSingle();

        if (!service) {
          return apiError(404, "Service not found or not owned by this company", "NOT_FOUND");
        }

        // Verify staff belongs to company (if provided)
        if (parsed.data.staff_id) {
          const { data: staff } = await supabaseAdmin
            .from("staff_members" as never)
            .select("id")
            .eq("id" as never, parsed.data.staff_id)
            .eq("company_id" as never, auth.context.companyId)
            .maybeSingle();
          if (!staff) {
            return apiError(404, "Staff member not found or not owned by this company", "NOT_FOUND");
          }
        }

        const booking = {
          company_id: auth.context.companyId,
          service_id: parsed.data.service_id,
          staff_id: parsed.data.staff_id ?? null,
          start_time: parsed.data.start_time,
          duration_min: parsed.data.duration_min,
          status: "confirmed",
          customer_name: parsed.data.customer_name,
          customer_email: parsed.data.customer_email,
          customer_phone: parsed.data.customer_phone ?? null,
          notes: parsed.data.notes ?? null,
          source: "api_v1",
          created_at: new Date().toISOString(),
        };

        const { data, error } = await supabaseAdmin
          .from("bookings" as never)
          .insert(booking as never)
          .select("*")
          .single();

        if (error) {
          if (error.code === "23505") {
            return apiError(409, "Booking already exists for this time slot", "CONFLICT");
          }
          return apiError(500, "Internal server error");
        }

        return apiSuccess({ data }, 201);
      },
    },
  },
});
