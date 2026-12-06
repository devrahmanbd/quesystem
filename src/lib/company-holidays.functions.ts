import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { CompanyLocalDateSchema } from "./availability-contract";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Owner-side company holidays (G3): the table and the evaluator read
 * existed, but no product write path did — an owner who wanted a Christmas
 * closure had no UI for it and holidays could only be inserted directly in
 * the DB. These are the owner-managed server fns (create/list/delete; there
 * is no update — delete + recreate covers it). The UI that calls these fns
 * is Codex's work; these are the server fns. A holiday is a hard block in
 * the evaluator: no slots on that company-local date, for any staff.
 */

async function myCompanyId(supabase: SupabaseClient<Database>, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("No company found for this account.");
  return data.id as string;
}

export const listCompanyHolidays = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("company_holidays")
      .select("*")
      .eq("company_id", companyId)
      .order("holiday_date");
    if (error) throw error;
    return data ?? [];
  });

export const createCompanyHoliday = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z
      .object({
        holiday_date: CompanyLocalDateSchema,
        label: z.string().min(1).max(120).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data: result, error } = await context.supabase
      .from("company_holidays")
      .upsert(
        {
          company_id: companyId,
          holiday_date: data.holiday_date,
          label: data.label ?? null,
        },
        { onConflict: "company_id,holiday_date" },
      )
      .select()
      .single();
    if (error) throw error;
    return result;
  });

export const deleteCompanyHoliday = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("company_holidays")
      .delete()
      .eq("id", data.id)
      .eq("company_id", companyId);
    if (error) throw error;
    return { ok: true };
  });
