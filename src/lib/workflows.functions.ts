import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { rateLimit, trustedClientIp } from "@/lib/rate-limit.server";

export const listWorkflows = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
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
  .middleware([requireSupabaseAuth, requireActiveSession])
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
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("workflows").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

export const listWaitlist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => {
    // Explicit projection — the dashboard contract, settled by the
    // owner (WS11, 2026-11-28): exactly the six fields the waitlist
    // surface consumes (id, customer_name, service_id, status,
    // offer_expires_at, party_size), identical to PR #26's
    // projection on the integration branch. History: the original
    // wildcard select returned notify_token — the bearer credential
    // for the offer accept/decline flow (removed in the hardening
    // round, 2026-11-27); the broader operational projection that
    // round kept (email/phone for authenticated members) is now
    // retired too — the dashboard surface is this function's only
    // consumer on either branch, so the narrow contract stands
    // alone. notify_token, customer email and customer phone never
    // leave the server through this function.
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
    allow_group?: boolean | null;
    max_party_size?: number | null;
    capacity?: number | null;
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
    partySize?: number | null;
  },
  target: WaitlistJoinTarget,
  now: Date = new Date(),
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
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    throw new Error("A valid email is required.");
  }
  const partySize = input.partySize ?? 1;
  const maxParty = target.service.allow_group
    ? Math.max(1, target.service.max_party_size ?? target.service.capacity ?? 1)
    : 1;
  if (!Number.isInteger(partySize) || partySize < 1 || partySize > maxParty) {
    throw new Error("Party size is not available for this service.");
  }
  const fromMs = input.preferredFrom ? new Date(input.preferredFrom).getTime() : null;
  const toMs = input.preferredTo ? new Date(input.preferredTo).getTime() : null;
  if ((fromMs !== null && !Number.isFinite(fromMs)) || (toMs !== null && !Number.isFinite(toMs))) {
    throw new Error("Preferred window is invalid.");
  }
  if (fromMs !== null && toMs !== null && fromMs > toMs) {
    throw new Error("Preferred window is invalid.");
  }
  // A window that has already ended can never match a released slot;
  // reject it instead of recording a dead entry (audit 2026-12-19).
  if (toMs !== null && toMs <= now.getTime()) {
    throw new Error("That preferred window has already passed. Choose a future time.");
  }
  if (fromMs !== null && toMs === null && fromMs <= now.getTime()) {
    throw new Error("That preferred window has already passed. Choose a future time.");
  }
  const MAX_WINDOW_MS = 366 * 24 * 60 * 60 * 1000;
  if (fromMs !== null && toMs !== null && toMs - fromMs > MAX_WINDOW_MS) {
    throw new Error("Preferred window is too long.");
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
      partySize?: number | null;
    }) => d,
  )
  .handler(async ({ data }) => {
    // Hardening round (2026-11-27): joinWaitlist is a public,
    // unauthenticated write that previously had NO rate limit.
    // Layered, fail-closed (an open waitlist join is a spam/abuse
    // vector against a tenant's list and a victim's inbox):
    //   1. per IP:           10 / hour;
    //   2. per email+tenant: 5 / hour, so one address cannot be
    //      list-bombed across rotating IPs;
    //   3. per tenant:       200 / hour across all IPs.
    const ip = await trustedClientIp();
    const ipRl = await rateLimit({
      bucket: "waitlist.join",
      key: ip,
      limit: 10,
      windowSec: 3600,
      tier: "ANONYMOUS",
      tenantId: data.companyId,
      failureMode: "closed",
    });
    if (!ipRl.ok) throw new Error("Too many waitlist requests. Please try again later.");
    const emailRl = await rateLimit({
      bucket: "waitlist.join.email",
      key: `${data.companyId}|${data.email.toLowerCase()}`,
      limit: 5,
      windowSec: 3600,
      tier: "ANONYMOUS",
      tenantId: data.companyId,
      failureMode: "closed",
    });
    if (!emailRl.ok) throw new Error("Too many waitlist requests. Please try again later.");
    const tenantRl = await rateLimit({
      bucket: "waitlist.join.tenant",
      key: data.companyId,
      limit: 200,
      windowSec: 3600,
      tier: "ANONYMOUS",
      tenantId: data.companyId,
      failureMode: "closed",
    });
    if (!tenantRl.ok) throw new Error("Too many waitlist requests. Please try again later.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: company, error: companyError } = await supabaseAdmin
      .from("companies")
      .select("id, is_published, is_suspended")
      .eq("id", data.companyId)
      .maybeSingle();
    if (companyError) throw companyError;
    const { data: service, error: serviceError } = await supabaseAdmin
      .from("services")
      .select(
        "id, company_id, is_active, assignment_mode, assigned_staff_ids, allow_group, max_party_size, capacity",
      )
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
    // Dedupe (audit 2026-12-19): a repeat join for the same customer,
    // service, staff and preferred window returns the existing live
    // entry instead of creating a duplicate. The partial unique index
    // waitlist_live_join_dedupe_idx (20261219120000) is the database
    // backstop; a unique-violation race resolves to the same answer.
    const email = data.email.trim().toLowerCase();
    const findExisting = async () => {
      let q = supabaseAdmin
        .from("waitlist")
        .select("id")
        .eq("company_id", data.companyId)
        .eq("service_id", data.serviceId)
        .ilike("customer_email", email.replace(/[%_\\]/g, "\\$&"))
        .in("status", ["waiting", "notified"]);
      q = data.staffId ? q.eq("staff_id", data.staffId) : q.is("staff_id", null);
      q = data.preferredFrom
        ? q.eq("preferred_from", data.preferredFrom)
        : q.is("preferred_from", null);
      q = data.preferredTo ? q.eq("preferred_to", data.preferredTo) : q.is("preferred_to", null);
      const { data: existing, error: existingError } = await q
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (existingError) throw existingError;
      return existing;
    };
    const existing = await findExisting();
    if (existing) return { id: existing.id, alreadyJoined: true };

    const token = crypto.randomUUID().replace(/-/g, "");
    const { data: row, error } = await supabaseAdmin
      .from("waitlist")
      .insert({
        company_id: data.companyId,
        service_id: data.serviceId,
        staff_id: data.staffId ?? null,
        customer_name: data.name.trim(),
        customer_email: email,
        customer_phone: data.phone ?? null,
        preferred_from: data.preferredFrom ?? null,
        preferred_to: data.preferredTo ?? null,
        party_size: data.partySize ?? 1,
        notify_token: token,
      })
      .select("id")
      .single();
    if (error) {
      if ((error as { code?: string }).code === "23505") {
        const raced = await findExisting();
        if (raced) return { id: raced.id, alreadyJoined: true };
      }
      throw error;
    }
    return { id: row.id, alreadyJoined: false };
  });

export const listRoutingForms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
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
  .middleware([requireSupabaseAuth, requireActiveSession])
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
