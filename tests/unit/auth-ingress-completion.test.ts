import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Auth/ingress completion (Item 4) contract pins. These are source-level
 * pins for wiring that unit mocks cannot observe (middleware chains,
 * route guards, provider config); behaviour is proven by the disposable
 * stack proof (scripts/qa/auth-ingress/proof.ts) and the existing
 * session-guard / auth-rate-limit suites.
 */
const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");

/** Middleware array text for one exported server function. */
function middlewareOf(file: string, name: string): string {
  const src = read(file);
  const start = src.indexOf(`export const ${name} = createServerFn`);
  expect(start, `${file} exports ${name}`).toBeGreaterThanOrEqual(0);
  const slice = src.slice(start, start + 400);
  const m = slice.match(/\.middleware\(\[([^\]]*)\]\)/);
  return m ? m[1] : "";
}

const AAL2_SURFACES: Record<string, string[]> = {
  "src/lib/admin.domain-health.functions.ts": ["getAdminDomainHealth", "triggerAdminDomainRecheck"],
  "src/lib/admin.functions.ts": [
    "listTenants",
    "setTenantSuspension",
    "setTenantPlan",
    "listAuditLog",
    "listAllPlans",
    "upsertPlan",
    "deletePlan",
    "adminRevokeUserSessions",
  ],
  "src/lib/admin.security.functions.ts": ["listSecurityEvents"],
  "src/lib/admin.erasure.functions.ts": [
    "getErasureOverview",
    "createAdminErasureRequest",
    "confirmAdminErasureRequest",
    "executeAdminErasure",
  ],
  "src/lib/admin.moderation.functions.ts": [
    "listOpenAbuseReports",
    "reviewAbuseReport",
    "listBlocklistEntries",
    "adminAddBlocklistEntry",
  ],
  "src/lib/admin.partner.functions.ts": [
    "listAllPartners",
    "listAllPartnerApps",
    "listAllAbuseReviews",
    "resolvePartnerAbuseReview",
    "getPartnerAbuseStats",
    "getAppDirectory",
    "getAppDirectorySummaryFn",
  ],
  "src/lib/admin.security-ops.functions.ts": ["getAdminSecurityOverview"],
  "src/lib/backup.functions.ts": [
    "listBackupRuns",
    "getBackupHealth",
    "runBackupNow",
    "restoreFromLatestBackup",
  ],
  "src/lib/experiments-config.functions.ts": [
    "listExperiments",
    "upsertExperiment",
    "deleteExperiment",
  ],
  "src/lib/experiments.functions.ts": ["getExperimentMetrics", "exportExperimentCsv"],
  "src/lib/observability.functions.ts": [
    "getObservability",
    "saveObservability",
    "listPlatformErrors",
    "getErrorMetrics",
  ],
  "src/lib/retention.functions.ts": ["getRetentionStatus", "runPruneNow"],
  "src/lib/payments-accounts.functions.ts": [
    "listCommissionSettings",
    "updateCommissionSetting",
    "recordPayout",
  ],
  "src/lib/permissions.functions.ts": ["listRolePermissions", "setRolePermission"],
  "src/lib/system-updates.functions.ts": [
    "enqueueUpdate",
    "listUpdates",
    "enqueueRollback",
    "enqueueBackup",
    "enqueueRestore",
    "listBackups",
    "getJob",
    "listDeployAudit",
    "listGithubReleases",
    "preflightDeploy",
  ],
  "src/lib/ai/gateway.functions.ts": [
    "getGatewayConsoleState",
    "addGatewayModelFn",
    "deleteGatewayModelFn",
    "grantCompanyCreditFn",
    "revokeCompanyKeyFn",
    "setCompanyAiModelsFn",
  ],
  "src/lib/ai/conversation.functions.ts": [
    "listAdminSupportSessions",
    "listAdminSessionMessages",
    "getSupportModerationStats",
    "addSupportNote",
    "listSupportNotes",
  ],
  "src/lib/tickets.functions.ts": [
    "listSupportTickets",
    "updateSupportTicket",
    "sendSupportRecoveryEmail",
  ],
  "src/lib/time-machine.functions.ts": [
    "listTimeMachineSnapshots",
    "triggerTimeMachineSnapshot",
    "runRestoreDryRunDrill",
    "getVaultPreservationMetrics",
  ],
  "src/lib/control-overview.functions.ts": ["getControlOverview"],
  "src/lib/control-tenants.functions.ts": [
    "listTenantsDirectory",
    "getTenantDetail",
    "adminSetTenantSuspension",
    "adminSetTenantPlan",
    "adminUpdateTenantInfo",
    "adminGrantEntitlementOverride",
    "adminRevokeEntitlementOverride",
    "adminUpsertTenantOnboarding",
  ],
  "src/lib/control-users.functions.ts": [
    "listUsersDirectory",
    "getUserDetail",
    "adminInviteOrCreateUser",
    "adminUpdateUserProfile",
    "adminAddMembership",
    "adminChangeMembershipRole",
    "adminRemoveMembership",
    "adminSetUserSuspended",
    "adminStartUserErasure",
  ],
  "src/lib/platform-settings.functions.ts": [
    "listPlatformSettings",
    "upsertPlatformSetting",
    "deletePlatformSetting",
    "seedPlatformSettings",
    "testAiProviderConnection",
  ],
  "src/lib/control-plans.functions.ts": [
    "listPlansAdmin",
    "listPlanVersions",
    "upsertPlanAdmin",
    "setPlanAvailability",
    "deletePlanAdmin",
  ],
  "src/lib/control-subscriptions.functions.ts": [
    "listSubscriptionsAdmin",
    "getSubscriptionDetailAdmin",
    "adminSubscriptionAction",
  ],
  "src/lib/control-promotions.functions.ts": [
    "listPromotionsAdmin",
    "upsertPromotionAdmin",
    "revokePromotionAdmin",
    "listPromotionRedemptions",
    "adminTestRedeemPromotion",
  ],
  "src/lib/control-finance.functions.ts": [
    "getFinanceSummary",
    "listLedgerEntries",
    "recordManualLedgerEntry",
    "setLedgerReconciliation",
  ],
  "src/lib/control-activity.functions.ts": ["searchActivity"],
  "src/lib/control-security.functions.ts": ["getSecurityPosture"],
  "src/lib/control-support.functions.ts": [
    "listSupportQueue",
    "getSupportTicketDetail",
    "updateSupportTicketAdmin",
    "addSupportTicketNote",
  ],
  "src/lib/control-operations.functions.ts": [
    "getOperationsHealth",
    "listIncidents",
    "createIncident",
    "updateIncident",
    "listIncidentNotes",
    "getInfrastructureHealth",
    "getBackupsDr",
  ],
};

describe("Item 4b — AAL2 gate on super-admin surfaces", () => {
  it("every enumerated super-admin function requires auth + active session + AAL2", () => {
    let count = 0;
    for (const [file, names] of Object.entries(AAL2_SURFACES)) {
      for (const name of names) {
        const mw = middlewareOf(file, name);
        expect(mw, `${file}:${name}`).toContain("requireSupabaseAuth");
        expect(mw, `${file}:${name}`).toContain("requireActiveSession");
        expect(mw, `${file}:${name}`).toContain("requireAal2");
        count += 1;
      }
    }
    expect(count).toBe(128);
  });

  it("listPayouts keeps the owner path ungated and AAL2-gates only the super-admin branch", () => {
    expect(middlewareOf("src/lib/payments-accounts.functions.ts", "listPayouts")).not.toContain(
      "requireAal2",
    );
    const src = read("src/lib/payments-accounts.functions.ts");
    expect(src).toContain("assertAal2(context");
  });

  it("checkIsAdmin probe stays reachable at AAL1 and reports mfaRequired", () => {
    expect(middlewareOf("src/lib/admin.functions.ts", "checkIsAdmin")).not.toContain("requireAal2");
    expect(read("src/lib/admin.functions.ts")).toContain("mfaRequired");
  });

  it("legacy QUE authenticator is retired: module removed, UI offers only native MFA", () => {
    expect(existsSync(join(root, "src/lib/mfa-enrollment.server.ts"))).toBe(false);
    const ui = read("src/routes/_authenticated/account.security.tsx");
    expect(ui).not.toContain("startMfaEnrollment");
    expect(ui).not.toContain("mfa_secrets");
    expect(ui).not.toContain("recovery_codes");
    expect(ui).toContain("legacy QUE authenticator has been retired");
    const invite = read("src/lib/invite-hygiene.server.ts");
    expect(invite).not.toContain("checkStepUpValid");
    expect(invite).not.toContain("requireStepUp");
  });
});

describe("Item 4a — staff team invitation wiring", () => {
  it("issuance/acceptance server functions are session-guarded", () => {
    for (const name of ["issueTeamInvitation", "acceptTeamInvitation"]) {
      const mw = middlewareOf("src/lib/team-invitations.functions.ts", name);
      expect(mw).toContain("requireSupabaseAuth");
      expect(mw).toContain("requireActiveSession");
    }
  });

  it("acceptance route reads the token from the fragment and Team page offers issuance", () => {
    const route = read("src/routes/join.tsx");
    expect(route).toContain("window.location.hash");
    expect(route).toContain("acceptTeamInvitation");
    expect(read("src/routes/_authenticated/dashboard.staff.tsx")).toContain("<TeamInvite />");
  });

  it("issuance migration is a protected boundary (no tenant parameter, hash-only, 72h)", () => {
    const sql = read("supabase/migrations/20261215130000_team_staff_invitation_issuance.sql");
    expect(sql).toContain("issue_team_invitation(_email text, _hash text)");
    expect(sql).toContain("current_session_active()");
    expect(sql).toContain("interval '72 hours'");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.issue_team_invitation(text, text)");
    expect(sql).not.toMatch(/issue_team_invitation\([^)]*company/);
  });
});

describe("Item 4c — explicit provider protections in repo config", () => {
  it("config.toml states rate limits, password policy and secure email change", () => {
    const cfg = read("supabase/config.toml");
    for (const needle of [
      "minimum_password_length = 8",
      "password_requirements",
      "[auth.rate_limit]",
      "sign_in_sign_ups = 30",
      "token_verifications = 30",
      "double_confirm_changes = true",
      "secure_password_change = true",
      "enable_anonymous_sign_ins = false",
    ]) {
      expect(cfg).toContain(needle);
    }
  });
});

describe("Item 4e/4f — customer login guard + session guard parity", () => {
  it("customer login calls the same rate-limit guard as business login on every attempt path", () => {
    const src = read("src/routes/u.$slug.login.tsx");
    expect(src).toContain("checkAuthRateLimit");
    expect(src.match(/await guardLimit/g)?.length).toBe(4);
    for (const action of ["magic_link", "otp", "forgot"]) {
      expect(src).toContain(`guardLimit("${action}")`);
    }
  });

  it("changeCustomerBooking carries requireActiveSession like every other Core function", () => {
    const mw = middlewareOf("src/lib/customer.functions.ts", "changeCustomerBooking");
    expect(mw).toContain("requireSupabaseAuth");
    expect(mw).toContain("requireActiveSession");
  });
});
