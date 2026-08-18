/**
 * Phase 20: Admin domain-health server fns.
 *
 * Mounted on /admin/security. Requires super-admin (requireAdminAccess);
 * all reads go through supabaseAdmin (service role), bypassing RLS by design.
 */
import { createServerFn } from "@tanstack/react-start";
import { getDomainHealthSummary, type DomainHealthSummary } from "./domain-health.server";
import { recheckVerifiedDomains, type RecheckOutcome } from "./domain-health.server";

export const getAdminDomainHealth = createServerFn({ method: "GET" }).handler(
  async (): Promise<DomainHealthSummary> => {
    // Authorization is enforced at the route layer (requireAdminAccess).
    return getDomainHealthSummary();
  },
);

export const triggerAdminDomainRecheck = createServerFn({ method: "POST" }).handler(
  async (): Promise<RecheckOutcome> => {
    return recheckVerifiedDomains();
  },
);
