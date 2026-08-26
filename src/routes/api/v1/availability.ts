import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { authenticateApiV1, apiError, apiSuccess } from "@/lib/api-v1-auth.server";
import { resolveApiV1RateLimit, rateLimit } from "@/lib/rate-limit.server";
import { isCompanyLocalDate } from "@/lib/availability-contract";

export const Route = createFileRoute("/api/v1/availability")({
  server: {
    handlers: {
      /**
       * GET /api/v1/availability?service_id=...&staff_id=...&date=2026-08-18
       * Scopes: availability:read
       * Returns available time slots for the given date/service/staff
       */
      GET: async ({ request }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/availability",
          method: "GET",
          requiredScopes: ["availability:read"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        // Per-endpoint rate limiting
        const rlConfig = resolveApiV1RateLimit("/api/v1/availability", 120, 60);
        const rl = await rateLimit({
          bucket: "api.v1.availability",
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
        const serviceId = url.searchParams.get("service_id");
        const staffId = url.searchParams.get("staff_id");
        const date = url.searchParams.get("date");

        if (!date || !serviceId || !staffId) {
          return apiError(
            400,
            "Required query parameters: date (YYYY-MM-DD), service_id, and staff_id",
            "MISSING_PARAM",
          );
        }

        if (!isCompanyLocalDate(date)) {
          return apiError(
            400,
            "Invalid date. Use a real YYYY-MM-DD calendar date",
            "INVALID_PARAM",
          );
        }

        const { data: slots, error: availabilityError } = await (supabaseAdmin as any).rpc(
          "availability_slots_authoritative",
          {
            _company_id: auth.context.companyId,
            _service_id: serviceId,
            _staff_id: staffId,
            _local_date: date,
            _party_size: 1,
          },
        );
        if (availabilityError) return apiError(500, "Availability is temporarily unavailable");

        const { data: service } = await supabaseAdmin
          .from("services" as never)
          .select("duration_minutes")
          .eq("id" as never, serviceId)
          .eq("company_id" as never, auth.context.companyId)
          .maybeSingle();

        return apiSuccess({
          date,
          service_id: serviceId,
          staff_id: staffId,
          duration_minutes:
            (service as { duration_minutes?: number } | null)?.duration_minutes ?? null,
          available_slots: (slots ?? []).map((slot: { start_at: string }) => slot.start_at),
          schedule_version:
            (slots?.[0] as { schedule_version?: number | null } | undefined)?.schedule_version ??
            null,
          authority: "p3_authoritative_schedule",
        });
      },
    },
  },
});
