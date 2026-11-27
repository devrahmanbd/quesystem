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
    // Narrow dashboard projection (Muse security integration,
    // 2026-11-28): the previous wildcard select returned the full
    // RLS-visible waitlist row, including the offer-token column —
    // the bearer credential for the offer accept/decline flow — plus
    // the customer phone and email columns, to every authenticated
    // company member who called this function. The projection below
    // returns exactly the fields the dashboard waitlist UI reads
    // (BookingWaitlist maps id, customer_name, service_id, status,
    // offer_expires_at and party_size) and nothing else. The offer
    // token stays server-only state; phone and email are not part of
    // this payload.
    const { data: rows, error } = await context.supabase
      .from("waitlist")
      .select("id, customer_name, service_id, status, offer_expires_at, party_size")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return rows ?? [];
  });

/**
 * Server-side validation for a waitlist join (F12). The join is a public
 * server function and the anon INSERT policy on `waitlist` is
 * WITH CHECK (true), so nothing below this handler validates the
 * client-supplied ids. Mirrors admission's gates — company published
 * and not suspended, service active for the company, staff a member of
 * the company, single-mode team membership — so a join can never target
 * a company/service/staff that could not take the booking. Throws with
 * the same messages admission and booking creation use.
 */
export interface WaitlistJoinTarget {
  company: { id: string; is_published: boolean; is_suspended: boolean | null } | null;
  service: {
    id: string;
    company_id: string;
    is_active: boolean;
    assignment_mode: string | null;
    assigned_staff_ids: string[] | null;
  } | null;
  staff: { id: string; company_id: string } | null;
}

export function validateWaitlistJoinTarget(
  input: {
    companyId: string;
    serviceId: string;
    staffId?: string | null;
    name: string;
    email: string;
    preferredFrom?: string | null;
    preferredTo?: string | null;
  },
  target: WaitlistJoinTarget,
): void {
  if (!input.name?.trim() || !input.email?.trim()) {
    throw new Error("Name and email are required.");
  }
  if (!target.company || !target.company.is_published || target.company.is_suspended) {
    throw new Error("Company not available for booking.");
  }
  if (
    !target.service ||
    target.service.company_id !== input.companyId ||
    !target.service.is_active
  ) {
    throw new Error("Service not available.");
  }
  if (input.staffId) {
    if (!target.staff || target.staff.company_id !== input.companyId) {
      throw new Error("Staff member not available.");
    }
    const team = Array.isArray(target.service.assigned_staff_ids)
      ? target.service.assigned_staff_ids
      : [];
    if (
      target.service.assignment_mode === "single" &&
      team.length > 0 &&
      !team.includes(input.staffId)
    ) {
      throw new Error("This staff member is not assigned to the selected service.");
    }
  }
  if (
    input.preferredFrom &&
    input.preferredTo &&
    new Date(input.preferredFrom).getTime() > new Date(input.preferredTo).getTime()
  ) {
    throw new Error("Preferred window is invalid.");
  }
}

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
    const { data: company, error: companyError } = await supabaseAdmin
      .from("companies")
      .select("id, is_published, is_suspended")
      .eq("id", data.companyId)
      .maybeSingle();
    if (companyError) throw companyError;
    const { data: service, error: serviceError } = await supabaseAdmin
      .from("services")
      .select("id, company_id, is_active, assignment_mode, assigned_staff_ids")
      .eq("id", data.serviceId)
      .maybeSingle();
    if (serviceError) throw serviceError;
    let staff: WaitlistJoinTarget["staff"] = null;
    if (data.staffId) {
      const { data: staffRow, error: staffError } = await supabaseAdmin
        .from("staff_members")
        .select("id, company_id")
        .eq("id", data.staffId)
        .maybeSingle();
      if (staffError) throw staffError;
      staff = (staffRow ?? null) as WaitlistJoinTarget["staff"];
    }
    validateWaitlistJoinTarget(data, {
      company: (company ?? null) as WaitlistJoinTarget["company"],
      service: (service ?? null) as WaitlistJoinTarget["service"],
      staff,
    });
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
