import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const ACTIVE_BOOKING_STATUSES = ["pending", "confirmed"] as const;

/**
 * Compact owner payload for the workspace home. It deliberately avoids the
 * 500-row booking query used by the full bookings page.
 */
export const getOwnerWorkspacePulse = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: company, error: companyError } = await context.supabase
      .from("companies")
      .select("id, name, slug, tagline")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (companyError) throw companyError;
    if (!company) return null;

    const now = new Date().toISOString();
    const [nextBookingsResult, attentionResult, activeCountResult, pendingCountResult] = await Promise.all([
      context.supabase
        .from("bookings")
        .select("id, customer_name, scheduled_at, status, service:services(name, duration_minutes), staff:staff_members(display_name)")
        .eq("company_id", company.id)
        .gte("scheduled_at", now)
        .in("status", ACTIVE_BOOKING_STATUSES)
        .order("scheduled_at", { ascending: true })
        .limit(6),
      context.supabase
        .from("bookings")
        .select("id, customer_name, scheduled_at, status")
        .eq("company_id", company.id)
        .eq("status", "pending")
        .order("scheduled_at", { ascending: true })
        .limit(3),
      context.supabase
        .from("bookings")
        .select("id", { count: "exact", head: true })
        .eq("company_id", company.id)
        .gte("scheduled_at", now)
        .in("status", ACTIVE_BOOKING_STATUSES),
      context.supabase
        .from("bookings")
        .select("id", { count: "exact", head: true })
        .eq("company_id", company.id)
        .eq("status", "pending"),
    ]);

    if (nextBookingsResult.error) throw nextBookingsResult.error;
    if (attentionResult.error) throw attentionResult.error;
    if (activeCountResult.error) throw activeCountResult.error;
    if (pendingCountResult.error) throw pendingCountResult.error;

    return {
      company,
      nextBookings: nextBookingsResult.data ?? [],
      pendingBookings: attentionResult.data ?? [],
      activeUpcomingCount: activeCountResult.count ?? 0,
      pendingBookingCount: pendingCountResult.count ?? 0,
    };
  });

/**
 * Compact staff payload for the operator home. The staff row is always
 * resolved from the signed-in identity; callers cannot select another staff
 * member or tenant.
 */
export const getStaffWorkspacePulse = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: staff, error: staffError } = await context.supabase
      .from("staff_members")
      .select("id, display_name, title, company:companies(id, name, slug)")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (staffError) throw staffError;
    if (!staff) return null;

    const from = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const [bookingsResult, queueCountResult] = await Promise.all([
      context.supabase
        .from("bookings")
        .select("id, customer_name, scheduled_at, status, service:services(name, duration_minutes)")
        .eq("staff_id", staff.id)
        .gte("scheduled_at", from)
        .in("status", ACTIVE_BOOKING_STATUSES)
        .order("scheduled_at", { ascending: true })
        .limit(8),
      context.supabase
        .from("bookings")
        .select("id", { count: "exact", head: true })
        .eq("staff_id", staff.id)
        .gte("scheduled_at", from)
        .in("status", ACTIVE_BOOKING_STATUSES),
    ]);
    if (bookingsResult.error) throw bookingsResult.error;
    if (queueCountResult.error) throw queueCountResult.error;

    return { staff, nextBookings: bookingsResult.data ?? [], queueCount: queueCountResult.count ?? 0 };
  });

/**
 * One small, identity-bound workline payload for the persistent subscriber
 * shell. It deliberately returns no customer contact detail and does not
 * expose arbitrary tenant or staff identifiers to callers.
 */
export const getWorkspaceWorkline = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const now = new Date().toISOString();
    const { data: ownedCompany, error: ownedCompanyError } = await context.supabase
      .from("companies")
      .select("id")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (ownedCompanyError) throw ownedCompanyError;

    if (ownedCompany) {
      const [nextResult, pendingResult] = await Promise.all([
        context.supabase
          .from("bookings")
          .select("id, scheduled_at, status, service:services(name)")
          .eq("company_id", ownedCompany.id)
          .gte("scheduled_at", now)
          .in("status", ACTIVE_BOOKING_STATUSES)
          .order("scheduled_at", { ascending: true })
          .limit(1)
          .maybeSingle(),
        context.supabase
          .from("bookings")
          .select("id", { count: "exact", head: true })
          .eq("company_id", ownedCompany.id)
          .eq("status", "pending"),
      ]);
      if (nextResult.error) throw nextResult.error;
      if (pendingResult.error) throw pendingResult.error;
      return {
        role: "manager" as const,
        next: nextResult.data,
        queueCount: pendingResult.count ?? 0,
        queueLabel: "pending confirmation",
        href: "/dashboard/bookings" as const,
      };
    }

    const { data: staff, error: staffError } = await context.supabase
      .from("staff_members")
      .select("id")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (staffError) throw staffError;
    if (!staff) return null;

    const [nextResult, queueResult] = await Promise.all([
      context.supabase
        .from("bookings")
        .select("id, scheduled_at, status, service:services(name)")
        .eq("staff_id", staff.id)
        .gte("scheduled_at", now)
        .in("status", ACTIVE_BOOKING_STATUSES)
        .order("scheduled_at", { ascending: true })
        .limit(1)
        .maybeSingle(),
      context.supabase
        .from("bookings")
        .select("id", { count: "exact", head: true })
        .eq("staff_id", staff.id)
        .gte("scheduled_at", now)
        .in("status", ACTIVE_BOOKING_STATUSES),
    ]);
    if (nextResult.error) throw nextResult.error;
    if (queueResult.error) throw queueResult.error;

    return {
      role: "staff" as const,
      next: nextResult.data,
      queueCount: queueResult.count ?? 0,
      queueLabel: "upcoming in your queue",
      href: "/staff" as const,
    };
  });
