import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const FieldSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    "text",
    "email",
    "phone",
    "textarea",
    "number",
    "select",
    "checkbox",
    "radio",
    "date",
    "url",
    "hidden",
  ]),
  label: z.string().min(1).max(120),
  name: z.string().min(1).max(60),
  placeholder: z.string().max(160).optional(),
  required: z.boolean().optional(),
  options: z.array(z.string().max(120)).optional(),
  help: z.string().max(240).optional(),
});

export type FormField = z.infer<typeof FieldSchema>;

const SchemaShape = z.object({ fields: z.array(FieldSchema).max(50) });

async function myCompany(supabase: SupabaseClient<Database>, userId: string) {
  const { data } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  if (data) return data.id as string;
  const { data: m } = await supabase
    .from("company_members")
    .select("company_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!m) throw new Error("No company");
  return m.company_id as string;
}

async function planQuota(supabase: SupabaseClient<Database>, companyId: string) {
  const { data } = await supabase
    .from("subscriptions")
    .select("plans(max_forms, max_submissions_per_month)")
    .eq("company_id", companyId)
    .maybeSingle();
  return {
    maxForms: data?.plans?.max_forms ?? null,
    maxSubs: data?.plans?.max_submissions_per_month ?? null,
  };
}

export const listForms = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const companyId = await myCompany(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("forms")
      .select("*")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    const quota = await planQuota(context.supabase, companyId);
    return { forms: data ?? [], quota, companyId };
  });

export const getForm = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const companyId = await myCompany(context.supabase, context.userId);
    const { data: form, error } = await context.supabase
      .from("forms")
      .select("*")
      .eq("id", data.id)
      .eq("company_id", companyId)
      .single();
    if (error) throw error;
    return form;
  });

export const saveForm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid().optional(),
        name: z.string().min(1).max(120),
        slug: z
          .string()
          .min(1)
          .max(80)
          .regex(/^[a-z0-9-]+$/),
        schema: SchemaShape,
        settings: z
          .object({
            successMessage: z.string().max(400).optional(),
            submitLabel: z.string().max(40).optional(),
            redirectUrl: z.string().url().max(500).optional().or(z.literal("")),
            notifyEmail: z.string().email().optional().or(z.literal("")),
          })
          .default({}),
        is_active: z.boolean().default(true),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const companyId = await myCompany(context.supabase, context.userId);

    if (!data.id) {
      const { maxForms } = await planQuota(context.supabase, companyId);
      if (maxForms != null) {
        const { count } = await context.supabase
          .from("forms")
          .select("*", { count: "exact", head: true })
          .eq("company_id", companyId);
        if ((count ?? 0) >= maxForms) {
          throw new Error(`Form quota reached (${maxForms}). Upgrade your plan.`);
        }
      }
    }

    const row = {
      company_id: companyId,
      name: data.name,
      slug: data.slug,
      schema: data.schema,
      settings: data.settings,
      is_active: data.is_active,
    };
    if (!data.id) {
      const { enforceQuota } = await import("./quota-enforce");
      await enforceQuota(context.supabase, companyId, "forms");
    }
    const q = data.id
      ? context.supabase
          .from("forms")
          .update(row)
          .eq("id", data.id)
          .eq("company_id", companyId)
          .select()
          .single()
      : context.supabase.from("forms").insert(row).select().single();
    const { data: saved, error } = await q;
    if (error) throw error;
    return saved;
  });

export const deleteForm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const companyId = await myCompany(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("forms")
      .delete()
      .eq("id", data.id)
      .eq("company_id", companyId);
    if (error) throw error;
    return { ok: true as const };
  });

export const listLeads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d) => z.object({ formId: z.string().uuid().optional() }).parse(d))
  .handler(async ({ context, data }) => {
    const companyId = await myCompany(context.supabase, context.userId);
    let q = context.supabase
      .from("form_submissions")
      .select("*, forms(name, slug)")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })
      .limit(1000);
    if (data.formId) q = q.eq("form_id", data.formId);
    const { data: rows, error } = await q;
    if (error) throw error;
    return rows ?? [];
  });
