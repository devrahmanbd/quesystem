import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listWorkflows = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("workflows")
      .select("*")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return rows ?? [];
  });

export const upsertWorkflow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      id?: string;
      companyId: string;
      name: string;
      enabled: boolean;
      trigger: string;
      offsetMinutes: number;
      channel: "email" | "sms";
      subject?: string | null;
      body: string;
      serviceId?: string | null;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const payload = {
      company_id: data.companyId,
      name: data.name,
      enabled: data.enabled,
      trigger: data.trigger,
      offset_minutes: data.offsetMinutes,
      channel: data.channel,
      subject: data.subject ?? null,
      body: data.body,
      service_id: data.serviceId ?? null,
    };
    if (data.id) {
      const { error } = await context.supabase.from("workflows").update(payload).eq("id", data.id);
      if (error) throw error;
      return { id: data.id };
    }
    const { data: row, error } = await context.supabase
      .from("workflows")
      .insert(payload)
      .select("id")
      .single();
    if (error) throw error;
    return { id: row.id };
  });

export const deleteWorkflow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("workflows").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

export const listWaitlist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("waitlist")
      .select("*")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return rows ?? [];
  });

export const joinWaitlist = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      companyId: string;
      serviceId: string;
      staffId?: string | null;
      name: string;
      email: string;
      phone?: string | null;
      preferredFrom?: string | null;
      preferredTo?: string | null;
    }) => d,
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const token = crypto.randomUUID().replace(/-/g, "");
    const { data: row, error } = await supabaseAdmin
      .from("waitlist")
      .insert({
        company_id: data.companyId,
        service_id: data.serviceId,
        staff_id: data.staffId ?? null,
        customer_name: data.name,
        customer_email: data.email,
        customer_phone: data.phone ?? null,
        preferred_from: data.preferredFrom ?? null,
        preferred_to: data.preferredTo ?? null,
        notify_token: token,
      })
      .select("id")
      .single();
    if (error) throw error;
    return { id: row.id };
  });

export const listRoutingForms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("routing_forms")
      .select("*")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return rows ?? [];
  });

export const upsertRoutingForm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      id?: string;
      companyId: string;
      slug: string;
      name: string;
      enabled: boolean;
      questions: unknown[];
      routes: unknown[];
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const payload = {
      company_id: data.companyId,
      slug: data.slug,
      name: data.name,
      enabled: data.enabled,
      questions: data.questions as unknown as never,
      routes: data.routes as unknown as never,
    };
    if (data.id) {
      const { error } = await context.supabase
        .from("routing_forms")
        .update(payload)
        .eq("id", data.id);
      if (error) throw error;
      return { id: data.id };
    }
    const { data: row, error } = await context.supabase
      .from("routing_forms")
      .insert(payload)
      .select("id")
      .single();
    if (error) throw error;
    return { id: row.id };
  });

type RoutingRoute = { match: Record<string, string>; serviceId?: string; staffId?: string };

export const submitRoutingForm = createServerFn({ method: "POST" })
  .inputValidator((d: { formId: string; answers: Record<string, string> }) => d)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: form, error: fe } = await supabaseAdmin
      .from("routing_forms")
      .select("*")
      .eq("id", data.formId)
      .eq("enabled", true)
      .single();
    if (fe || !form) throw new Error("Form not found");
    const routes = (form.routes as RoutingRoute[]) ?? [];
    const matched = routes.find((r) =>
      Object.entries(r.match ?? {}).every(([k, v]) => data.answers[k] === v),
    );
    const { data: row, error } = await supabaseAdmin
      .from("routing_submissions")
      .insert({
        form_id: form.id,
        company_id: form.company_id,
        answers: data.answers,
        matched_service_id: matched?.serviceId ?? null,
        matched_staff_id: matched?.staffId ?? null,
      })
      .select("id")
      .single();
    if (error) throw error;
    return {
      id: row.id,
      matchedServiceId: matched?.serviceId ?? null,
      matchedStaffId: matched?.staffId ?? null,
    };
  });
