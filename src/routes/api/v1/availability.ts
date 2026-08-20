import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  authenticateApiV1,
  apiError,
  apiSuccess,
} from "@/lib/api-v1-auth.server";
import { resolveApiV1RateLimit, rateLimit } from "@/lib/rate-limit.server";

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

        if (!date) {
          return apiError(400, "Required query parameter: date (YYYY-MM-DD)", "MISSING_PARAM");
        }

        // Parse date
        const targetDate = new Date(date + "T00:00:00Z");
        if (isNaN(targetDate.getTime())) {
          return apiError(400, "Invalid date format. Use YYYY-MM-DD", "INVALID_PARAM");
        }

        const startOfDay = targetDate.toISOString();
        const endOfDay = new Date(targetDate.getTime() + 86_400_000).toISOString();

        // Get existing bookings for the day
        let bookingQuery = supabaseAdmin
          .from("bookings" as never)
          .select("start_time, duration_min, status")
          .eq("company_id" as never, auth.context.companyId)
          .eq("status" as never, "confirmed")
          .gte("start_time" as never, startOfDay)
          .lt("start_time" as never, endOfDay);

        if (serviceId) bookingQuery = bookingQuery.eq("service_id" as never, serviceId);
        if (staffId) bookingQuery = bookingQuery.eq("staff_id" as never, staffId);

        const { data: bookings, error: bookingError } = await bookingQuery;
        if (bookingError) return apiError(500, "Internal server error");

        // Get service duration (default 30 min)
        let duration = 30;
        if (serviceId) {
          const { data: service } = await supabaseAdmin
            .from("services" as never)
            .select("duration_min")
            .eq("id" as never, serviceId)
            .eq("company_id" as never, auth.context.companyId)
            .maybeSingle();
          if (service) duration = (service as unknown as { duration_min: number }).duration_min;
        }

        // Build busy periods
        const busyPeriods = ((bookings ?? []) as unknown as { start_time: string; duration_min: number }[]).map((b) => ({
          start: b.start_time,
          end: new Date(new Date(b.start_time).getTime() + b.duration_min * 60_000).toISOString(),
        }));

        // Working hours: 9:00 - 17:00 (simplified — real impl would use schedule config)
        const workingStart = new Date(targetDate);
        workingStart.setUTCHours(9, 0, 0, 0);
        const workingEnd = new Date(targetDate);
        workingEnd.setUTCHours(17, 0, 0, 0);

        // Generate slots using the ACTUAL service duration (not hardcoded 30-min)
        const slots: string[] = [];
        const slotDuration = duration * 60_000; // use real service duration in ms
        const current = new Date(workingStart);

        while (current.getTime() + slotDuration <= workingEnd.getTime()) {
          const slotStart = current.toISOString();
          const slotEnd = new Date(current.getTime() + slotDuration).toISOString();

          // Check if slot overlaps any busy period
          const isBusy = busyPeriods.some(
            (busy) => slotStart < busy.end && slotEnd > busy.start,
          );

          if (!isBusy) {
            slots.push(slotStart);
          }

          current.setTime(current.getTime() + slotDuration);
        }

        return apiSuccess({
          date,
          service_id: serviceId,
          staff_id: staffId,
          duration_min: duration,
          available_slots: slots,
          busy_periods: busyPeriods,
        });
      },
    },
  },
});
