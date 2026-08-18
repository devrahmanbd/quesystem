import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  authenticateApiV1,
  apiError,
  apiSuccess,
} from "@/lib/api-v1-auth.server";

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
