import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { resolveCallerCompanyId, resolveOwnedCompanyId } from "./company-access";

/**
 * Locations are workspace configuration: writes are owner-only, like
 * services and staff (audit F4). Reads resolve the caller's company
 * server-side (audit F3) — a client-supplied companyId is accepted for
 * backward compatibility with the locations page but is never trusted
 * for scoping. Deletes are owner-only and company-scoped (audit F1).
 */
export const listLocations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((i: unknown) =>
    z.object({ companyId: z.string().uuid().optional() }).parse(i ?? {}),
  )
  .handler(async ({ context }) => {
    const companyId = await resolveCallerCompanyId(context.supabase, context.userId);
    const { data: rows, error } = await context.supabase
      .from("locations")
      .select("*")
      .eq("company_id", companyId)
      .order("sort_order");
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const upsertLocation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((i: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        companyId: z.string().uuid().optional(),
        name: z.string().min(1).max(120),
        address: z.string().max(500).nullable().optional(),
        phone: z.string().max(60).nullable().optional(),
        timezone: z.string().max(80).nullable().optional(),
        isActive: z.boolean().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    // Owner-only (F4): the company comes from ownership, never from the
    // client-supplied companyId.
    const companyId = await resolveOwnedCompanyId(context.supabase, context.userId);
    // D3: a supplied id selects the update path ONLY when the row exists
    // for this company. Branching on id presence alone sent an insert
    // with an arbitrary id down the update path, where .single() on zero
    // rows surfaced an opaque PostgREST error and created nothing.
    let existingId: string | null = null;
    if (data.id) {
      const { data: existing, error: lookupError } = await context.supabase
        .from("locations")
        .select("id")
        .eq("id", data.id)
        .eq("company_id", companyId)
        .maybeSingle();
      if (lookupError) throw lookupError;
      existingId = existing?.id ?? null;
    }
    if (!existingId) {
      const { enforceQuota } = await import("./quota-enforce");
      await enforceQuota(context.supabase, companyId, "locations");
    }
    const row = {
      company_id: companyId,
      name: data.name,
      address: data.address ?? null,
      phone: data.phone ?? null,
      timezone: data.timezone ?? null,
      is_active: data.isActive ?? true,
    };
    // D3: update only when the row was proven to exist above; a
    // supplied id for a nonexistent row inserts (server-generated id).
    const { data: result, error } = existingId
      ? await context.supabase
          .from("locations")
          .update(row)
          .eq("id", existingId)
          .eq("company_id", companyId)
          .select()
          .single()
      : await context.supabase.from("locations").insert(row).select().single();
    if (error) throw new Error(error.message);
    return result;
  });

export const deleteLocation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const companyId = await resolveOwnedCompanyId(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("locations")
      .delete()
      .eq("id", data.id)
      .eq("company_id", companyId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listLocationAssignments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const companyId = await resolveOwnedCompanyId(context.supabase, context.userId);
    const [professionals, services] = await Promise.all([
      context.supabase
        .from("staff_members")
        .select("id, display_name")
        .eq("company_id", companyId)
        .eq("location_id", data.id)
        .order("sort_order"),
      context.supabase
        .from("services")
        .select("id, name")
        .eq("company_id", companyId)
        .eq("location_id", data.id)
        .order("sort_order"),
    ]);

    if (professionals.error || services.error) {
      throw new Error("Location assignments could not be loaded.");
    }

    return {
      professionals: professionals.data ?? [],
      services: services.data ?? [],
    };
  });
