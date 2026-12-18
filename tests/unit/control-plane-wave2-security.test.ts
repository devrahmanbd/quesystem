import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { assertSuperAdmin, type SuperAdminContext } from "@/lib/control-plane/super-admin.server";

/**
 * Wave 2 security-boundary completion: every module named in the wave
 * brief now uses the ONE common guard (auth + active session + AAL2
 * middleware, pinned in auth-ingress-completion.test.ts, plus
 * assertSuperAdmin role+allowlist in-handler). No module hand-rolls a
 * has_role check any more. Tenant/merchant-shared functions in mixed
 * modules must NOT gain the super-admin gate.
 */
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

const WAVE2_MODULES = [
  "src/lib/system-updates.functions.ts",
  "src/lib/ai/gateway.functions.ts",
  "src/lib/ai/conversation.functions.ts",
  "src/lib/tickets.functions.ts",
  "src/lib/time-machine.functions.ts",
  "src/lib/observability.functions.ts",
  "src/lib/backup.functions.ts",
  "src/lib/admin.security-ops.functions.ts",
  "src/lib/admin.erasure.functions.ts",
  "src/lib/admin.moderation.functions.ts",
  "src/lib/admin.partner.functions.ts",
  "src/lib/retention.functions.ts",
  "src/lib/experiments.functions.ts",
  "src/lib/experiments-config.functions.ts",
  "src/lib/payments-accounts.functions.ts",
  "src/lib/admin.security.functions.ts",
  "src/lib/platform-settings.functions.ts",
];

function middlewareOf(file: string, name: string): string {
  const src = read(file);
  const start = src.indexOf(`export const ${name} = createServerFn`);
  expect(start, `${file} exports ${name}`).toBeGreaterThanOrEqual(0);
  const m = src.slice(start, start + 400).match(/\.middleware\(\[([^\]]*)\]\)/);
  return m ? m[1] : "";
}

describe("wave 2 — common super-admin boundary everywhere named", () => {
  it("each module imports the common guard and has no local has_role check", () => {
    for (const file of WAVE2_MODULES) {
      const src = read(file);
      expect(src, file).toContain('from "@/lib/control-plane/super-admin.server"');
      expect(src, file).not.toContain('rpc("has_role"');
      expect(src, file).not.toMatch(/async function assert(SuperAdmin|Admin|Super)\(/);
    }
  });

  it("tenant/merchant-shared functions did not gain the super-admin gate", () => {
    // Gateway tenant BYO-key/settings fns: auth only, company-admin in handler.
    for (const name of [
      "getTenantAiSettingsFn",
      "listTenantGatewayModelsFn",
      "saveTenantByoKeyFn",
      "removeTenantByoKeyFn",
      "setTenantChatModelFn",
    ]) {
      expect(middlewareOf("src/lib/ai/gateway.functions.ts", name), name).not.toContain(
        "requireAal2",
      );
    }
    // Public/customer turns stay outside. Merchant support wrappers
    // gained authentication in Wave 4 (auth + active session, operator
    // scoped in handler) but NOT the super-admin AAL2 gate — tenant
    // operators need them.
    for (const name of ["sendCustomerMessage", "submitMessageFeedback"]) {
      expect(middlewareOf("src/lib/ai/conversation.functions.ts", name), name).toBe("");
    }
    for (const name of ["sendHumanAgentMessage", "toggleHumanTakeover", "updateSessionTriage"]) {
      const mw = middlewareOf("src/lib/ai/conversation.functions.ts", name);
      expect(mw, name).toContain("requireSupabaseAuth");
      expect(mw, name).toContain("requireActiveSession");
      expect(mw, name).not.toContain("requireAal2");
    }
    // Tenant tickets, public ticket submission, abuse submission, public experiment.
    for (const name of [
      "getMyPrimaryCompany",
      "listTenantTickets",
      "createTenantTicket",
      "updateTenantTicket",
    ]) {
      expect(middlewareOf("src/lib/tickets.functions.ts", name), name).not.toContain("requireAal2");
    }
    expect(middlewareOf("src/lib/tickets.functions.ts", "submitSupportTicket")).toBe("");
    expect(
      middlewareOf("src/lib/admin.moderation.functions.ts", "submitAbuseReport"),
    ).not.toContain("requireAal2");
    expect(middlewareOf("src/lib/experiments-config.functions.ts", "getActiveExperiment")).toBe("");
    expect(middlewareOf("src/lib/observability.functions.ts", "reportClientError")).toBe("");
    // Tenant payment-account paths stay owner-scoped, not super-admin.
    for (const name of [
      "listPaymentAccounts",
      "upsertPaymentAccount",
      "deletePaymentAccount",
      "startOnboarding",
    ]) {
      expect(middlewareOf("src/lib/payments-accounts.functions.ts", name), name).not.toContain(
        "requireAal2",
      );
    }
  });

  it("sensitive mutations write audit rows; platform-settings audit carries key names only", () => {
    const settings = read("src/lib/platform-settings.functions.ts");
    for (const action of [
      "platform.setting_upsert",
      "platform.setting_delete",
      "platform.settings_seed",
    ]) {
      expect(settings).toContain(`action: "${action}"`);
    }
    // The audit metadata must never include the setting value.
    const auditBlocks = settings.match(/recordAdminAudit\([\s\S]*?\}\);/g) ?? [];
    expect(auditBlocks.length).toBe(3);
    for (const block of auditBlocks) {
      expect(block).not.toContain("data.value");
      expect(block).toContain("key");
    }
    const expected: Record<string, string[]> = {
      "src/lib/system-updates.functions.ts": [
        "system.update_enqueue",
        "system.rollback_enqueue",
        "system.backup_enqueue",
        "system.restore_enqueue",
      ],
      "src/lib/ai/gateway.functions.ts": [
        "gateway.model_add",
        "gateway.model_delete",
        "gateway.credit_grant",
        "gateway.key_revoke",
        "gateway.models_set",
      ],
      "src/lib/tickets.functions.ts": ["support.ticket_update", "support.recovery_email_send"],
      "src/lib/observability.functions.ts": ["platform.observability_update"],
      "src/lib/experiments-config.functions.ts": ["experiment.upsert", "experiment.delete"],
      "src/lib/payments-accounts.functions.ts": [
        "finance.commission_update",
        "finance.payout_record",
      ],
    };
    for (const [file, actions] of Object.entries(expected)) {
      const src = read(file);
      expect(src, file).toContain('from "@/lib/control-plane/admin-audit.server"');
      for (const action of actions)
        expect(src, `${file}:${action}`).toContain(`action: "${action}"`);
    }
    // Observability audit records changed key names, never values (scrape token).
    expect(read("src/lib/observability.functions.ts")).toContain("keys: Object.keys(data)");
  });
});

function ctx(opts: { role?: boolean; email?: string | null; aal?: string }): SuperAdminContext {
  return {
    userId: "00000000-0000-4000-8000-000000000002",
    claims: { aal: opts.aal ?? "aal2", session_id: "s2", role: "authenticated" },
    supabase: {
      rpc: vi.fn(async () => ({ data: opts.role ?? true, error: null })),
      auth: {
        getUser: vi.fn(async () => ({
          data: { user: { email: opts.email === undefined ? "admin@qubickle.com" : opts.email } },
        })),
      },
    },
  } as unknown as SuperAdminContext;
}

describe("wave 2 — deny paths retained", () => {
  it("AAL1 is denied even for an allowlisted super_admin", async () => {
    await expect(assertSuperAdmin(ctx({ aal: "aal1" }))).rejects.toThrow(/AAL2/);
  });
  it("non-allowlisted super_admin is denied at AAL2", async () => {
    await expect(
      assertSuperAdmin(ctx({ email: "stray-admin@example.com" })),
    ).rejects.toBeInstanceOf(Response);
  });
  it("allowlisted non-admin is denied at AAL2", async () => {
    await expect(assertSuperAdmin(ctx({ role: false }))).rejects.toBeInstanceOf(Response);
  });
  it("allowlisted super_admin at AAL2 passes", async () => {
    await expect(assertSuperAdmin(ctx({}))).resolves.toBeUndefined();
  });
});
