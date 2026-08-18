import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  authenticateApiV1,
  apiError,
  apiSuccess,
} from "@/lib/api-v1-auth.server";

export const Route = createFileRoute("/api/v1/customers")({
  server: {
    handlers: {
      /**
       * GET /api/v1/customers?search=...&page=1&limit=50
       * Scopes: customers:read
       */
      GET: async ({ request }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/customers",
          method: "GET",
          requiredScopes: ["customers:read"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        const url = new URL(request.url);
        const search = url.searchParams.get("search");
        const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1") || 1);
        const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") ?? "50") || 50));
        const offset = (page - 1) * limit;

        let query = supabaseAdmin
          .from("customer_accounts" as never)
          .select("*", { count: "exact" })
          .eq("company_id" as never, auth.context.companyId);

        if (search) {
          query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%`);
        }

        const { data, error, count } = await query
          .order("created_at" as never, { ascending: false })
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
       * POST /api/v1/customers
       * Scopes: customers:write
       * Body: { name, email, phone?, notes? }
       */
      POST: async ({ request }) => {
        const auth = await authenticateApiV1(request, {
          endpoint: "/api/v1/customers",
          method: "POST",
          requiredScopes: ["customers:write"],
        });
        if (!auth.ok) return apiError(auth.status, auth.error, "AUTH_FAILED");

        const body = await request.json().catch(() => null);
        if (!body) return apiError(400, "Invalid JSON body");

        const schema = z.object({
          name: z.string().min(1).max(200),
          email: z.string().email().max(320),
          phone: z.string().max(50).optional(),
          notes: z.string().max(2000).optional(),
        });

        const parsed = schema.safeParse(body);
        if (!parsed.success) {
          return apiError(400, `Invalid input: ${parsed.error.message}`);
        }

        // Check for existing customer with same email in company
        const { data: existing } = await supabaseAdmin
          .from("customer_accounts" as never)
          .select("id")
          .eq("email" as never, parsed.data.email)
          .eq("company_id" as never, auth.context.companyId)
          .maybeSingle();

        if (existing) {
          return apiError(409, "Customer with this email already exists", "CONFLICT");
        }

        const { data, error } = await supabaseAdmin
          .from("customer_accounts" as never)
          .insert({
            company_id: auth.context.companyId,
            name: parsed.data.name,
            email: parsed.data.email,
            phone: parsed.data.phone ?? null,
            notes: parsed.data.notes ?? null,
            created_at: new Date().toISOString(),
          } as never)
          .select("*")
          .single();

        if (error) {
          if (error.code === "23505") {
            return apiError(409, "Customer already exists", "CONFLICT");
          }
          return apiError(500, "Internal server error");
        }

        return apiSuccess({ data }, 201);
      },
    },
  },
});
