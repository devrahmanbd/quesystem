import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const SubmitSchema = z.object({
  companySlug: z.string().min(1).max(64),
  pageSlug: z.string().min(1).max(120).optional(),
  blockId: z.string().min(1).max(80).optional(),
  formId: z.string().uuid().optional(),
  formSlug: z.string().min(1).max(80).optional(),
  formName: z.string().max(60).optional(),
  fields: z.record(z.string().max(60), z.string().max(5000)),
});

export const submitForm = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => SubmitSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: company, error: cErr } = await supabaseAdmin
      .from("companies")
      .select("id")
      .eq("slug", data.companySlug)
      .eq("is_published", true)
      .maybeSingle();
    if (cErr) throw cErr;
    if (!company) throw new Error("Unknown company");

    // Resolve form
    let formId: string | null = data.formId ?? null;
    if (!formId && data.formSlug) {
      const { data: f } = await supabaseAdmin
        .from("forms")
        .select("id")
        .eq("company_id", company.id)
        .eq("slug", data.formSlug)
        .maybeSingle();
      formId = f?.id ?? null;
    }

    // Quota: monthly submission limit by plan
    const { data: sub } = await supabaseAdmin
      .from("subscriptions")
      .select("plans(max_submissions_per_month)")
      .eq("company_id", company.id)
      .maybeSingle();
    const maxSubs = (sub as any)?.plans?.max_submissions_per_month ?? null;
    if (maxSubs != null) {
      const now = new Date();
      const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
      const { count } = await supabaseAdmin
        .from("form_submissions")
        .select("*", { count: "exact", head: true })
        .eq("company_id", company.id)
        .gte("created_at", since.toISOString());
      if ((count ?? 0) >= maxSubs) throw new Error("Submission quota reached for this month.");
    }

    let pageId: string | null = null;
    if (data.pageSlug) {
      const { data: page } = await supabaseAdmin
        .from("pages")
        .select("id")
        .eq("company_id", company.id)
        .eq("slug", data.pageSlug)
        .eq("status", "published")
        .maybeSingle();
      pageId = page?.id ?? null;
    }

    const f = data.fields;
    const pick = (k: string) => (typeof f[k] === "string" ? f[k] : null);

    const { error } = await supabaseAdmin.from("form_submissions").insert({
      company_id: company.id,
      page_id: pageId,
      form_id: formId,
      block_id: data.blockId ?? null,
      form_name: data.formName ?? null,
      name: pick("name"),
      email: pick("email"),
      phone: pick("phone"),
      subject: pick("subject"),
      message: pick("message"),
      fields: f,
    });
    if (error) throw error;

    if (formId) {
      const { data: cur } = await supabaseAdmin
        .from("forms")
        .select("submission_count")
        .eq("id", formId)
        .single();
      await supabaseAdmin
        .from("forms")
        .update({
          submission_count: (cur?.submission_count ?? 0) + 1,
        })
        .eq("id", formId);
    }

    return { ok: true as const };
  });
