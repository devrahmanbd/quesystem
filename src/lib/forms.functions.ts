import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function myCompanyId(supabase: any, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    // Fall back to membership
    const { data: m } = await supabase
      .from("company_members")
      .select("company_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (!m) throw new Error("No company found for this account.");
    return m.company_id as string;
  }
  return data.id as string;
}

export const listSubmissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("form_submissions")
      .select("*")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    return data ?? [];
  });

export const updateSubmission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["new", "read", "replied", "archived"]).optional(),
        reply: z.string().max(5000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const patch: {
      status?: "new" | "read" | "replied" | "archived";
      reply?: string;
      replied_at?: string;
      replied_by?: string;
    } = {};
    if (data.status) patch.status = data.status;
    if (data.reply !== undefined) {
      patch.reply = data.reply;
      patch.replied_at = new Date().toISOString();
      patch.replied_by = context.userId;
      patch.status = "replied";
    }
    const { data: updated, error } = await context.supabase
      .from("form_submissions")
      .update(patch)
      .eq("id", data.id)
      .eq("company_id", companyId)
      .select()
      .single();
    if (error) throw error;
    return updated;
  });

export const deleteSubmission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const companyId = await myCompanyId(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("form_submissions")
      .delete()
      .eq("id", data.id)
      .eq("company_id", companyId);
    if (error) throw error;
    return { ok: true as const };
  });
