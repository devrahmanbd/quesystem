import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Owner route-capability reconciliation — audit blocker #15 (2026-11-22).
 *
 * The capability registry named 19 capabilities the `permissions` table
 * never held, so the route guard denied the OWNER from their own Settings,
 * Payments, Integrations, Inbox, Meetings, and 11 more routes. The migration
 * seeds the missing keys and grants the owner the 16 route-facing ones.
 * This file pins the migration's content; the staging DB application is
 * verified by the Playwright run (owner opens /dashboard/profile and
 * /dashboard/payments), and production application is a separate
 * authorization.
 */

const MIGRATION = "supabase/migrations/20261122120000_owner_route_capability_reconciliation.sql";

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), "utf8");
}

/** The 19 capabilities the registry names but the DB never held. */
const MISSING_KEYS = [
  "admin.manage",
  "branding.manage",
  "builder.manage",
  "cms.manage",
  "domains.manage",
  "gallery.manage",
  "inbox.view",
  "integrations.manage",
  "meetings.manage",
  "newsletter.manage",
  "onboarding.view",
  "pages.manage",
  "payments.manage",
  "reliability.view",
  "reviews.manage",
  "security.view",
  "support.view",
  "tickets.manage",
  "workspace.manage",
] as const;

/** The 16 route-facing capabilities granted to owner. */
const OWNER_GRANTS = MISSING_KEYS.filter(
  (key) => key !== "admin.manage" && key !== "onboarding.view" && key !== "pages.manage",
);

describe("owner route-capability reconciliation migration", () => {
  const sql = read(MIGRATION);

  it("seeds all 19 missing capability keys", () => {
    expect(sql).toContain("INSERT INTO public.permissions");
    for (const key of MISSING_KEYS) {
      expect(sql).toContain(`('${key}'`);
    }
  });

  it("grants the owner exactly the 16 route-facing capabilities", () => {
    expect(sql).toContain("INSERT INTO public.role_permissions");
    for (const key of OWNER_GRANTS) {
      expect(sql).toContain(`('owner'::public.app_role, '${key}')`);
    }
  });

  it("never grants admin.manage, onboarding.view, or pages.manage to owner", () => {
    expect(sql).not.toContain("('owner'::public.app_role, 'admin.manage')");
    expect(sql).not.toContain("('owner'::public.app_role, 'onboarding.view')");
    expect(sql).not.toContain("('owner'::public.app_role, 'pages.manage')");
  });

  it("is a data-level fix only: idempotent, no policy or grant changes", () => {
    expect(sql).toContain("ON CONFLICT DO NOTHING");
    expect(sql).not.toContain("CREATE POLICY");
    expect(sql).not.toContain("DROP POLICY");
    expect(sql).not.toContain("REVOKE");
  });

  it("the three routes the shell depends on are covered", () => {
    // Settings (footer utility), Payments (module), Integrations (setup link).
    for (const key of ["workspace.manage", "payments.manage", "integrations.manage"]) {
      expect(sql).toContain(`('owner'::public.app_role, '${key}')`);
    }
  });
});
