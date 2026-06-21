import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Public form submission endpoint. Uses supabaseAdmin to write since anon
// has INSERT but not SELECT on form_submissions (PostgREST RETURNING needs SELECT).
// Validates strictly; rate-limited indirectly by Cloudflare.

const SubmitSchema = z.object({
  companySlug: z.string().min(1).max(64),
  pageSlug: z.string().min(1).max(120).optional(),
  blockId: z.string().min(1).max(80),
  formName: z.string().max(60).optional(),
  fields: z.record(z.string().max(40), z.string().max(5000)),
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
      block_id: data.blockId,
      form_name: data.formName ?? null,
      name: pick("name"),
      email: pick("email"),
      phone: pick("phone"),
      subject: pick("subject"),
      message: pick("message"),
      fields: f,
    });
    if (error) throw error;
    return { ok: true as const };
  });
