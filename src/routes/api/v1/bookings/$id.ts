import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  authenticateApiV1,
  apiError,
  apiSuccess,
} from "@/lib/api-v1-auth.server";

export const Route = createFileRoute("/api/v1/bookings/$id")({
  server: {
    handlers: {
      /**
       * GET /api/v1/bookings/:id
       * Scopes: bookings:read
       */
      GET: async ({ request, params }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: `/api/v1/bookings/${params.id}`,
          method: "GET",
          requiredScopes: ["bookings:read"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        const { data, error } = await supabaseAdmin
          .from("bookings" as never)
          .select("*")
          .eq("id" as never, params.id)
          .eq("company_id" as never, auth.context.companyId)
          .maybeSingle();

        if (error) return apiError(500, "Internal server error");
        if (!data) return apiError(404, "Booking not found", "NOT_FOUND");

        return apiSuccess({ data });
      },

      /**
       * PATCH /api/v1/bookings/:id { status: "cancelled" | "confirmed" | "rescheduled", new_start_time?: string }
       * Scopes: bookings:write
       */
      PATCH: async ({ request, params }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: `/api/v1/bookings/${params.id}`,
          method: "PATCH",
          requiredScopes: ["bookings:write"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        const body = await request.json().catch(() => null);
        if (!body) return apiError(400, "Invalid JSON body");

        const schema = z.object({
          status: z.enum(["cancelled", "confirmed", "rescheduled"]).optional(),
          new_start_time: z.string().datetime().optional(),
        });

        const parsed = schema.safeParse(body);
        if (!parsed.success) {
          return apiError(400, `Invalid input: ${parsed.error.message}`);
        }

        // Verify ownership
        const { data: existing } = await supabaseAdmin
          .from("bookings" as never)
          .select("id, status, start_time")
          .eq("id" as never, params.id)
          .eq("company_id" as never, auth.context.companyId)
          .maybeSingle();

        if (!existing) return apiError(404, "Booking not found", "NOT_FOUND");

        const updates: Record<string, unknown> = {};
        if (parsed.data.status) updates.status = parsed.data.status;
        if (parsed.data.new_start_time) {
          updates.start_time = parsed.data.new_start_time;
          updates.status = "rescheduled";
        }
        updates.updated_at = new Date().toISOString();

        const { data, error } = await supabaseAdmin
          .from("bookings" as never)
          .update(updates as never)
          .eq("id" as never, params.id)
          .eq("company_id" as never, auth.context.companyId)
          .select("*")
          .maybeSingle();

        if (error) return apiError(500, "Internal server error");
        if (!data) return apiError(404, "Booking not found", "NOT_FOUND");

        return apiSuccess({ data });
      },
    },
  },
});
