import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CONTENT_AUDIT_ACTIONS,
  recordContentAudit,
  AuditUnavailableError,
} from "../../src/lib/audit.server";

function stubDb(insertError?: { message: string }) {
  return {
    from(table: string) {
      return {
        insert() {
          return Promise.resolve({ data: null, error: insertError ?? null });
        },
      };
    },
  };
}

describe("content audit hooks (TODO.md step 19)", () => {
  it("closed action vocabulary covers the sensitive content surface", () => {
    expect(CONTENT_AUDIT_ACTIONS).toContain("content.publish");
    expect(CONTENT_AUDIT_ACTIONS).toContain("content.unpublish");
    expect(CONTENT_AUDIT_ACTIONS).toContain("content.delete");
    expect(CONTENT_AUDIT_ACTIONS).toContain("content.revision_restore");
    expect(CONTENT_AUDIT_ACTIONS).toContain("content.role_granted");
    expect(CONTENT_AUDIT_ACTIONS).toContain("content.theme_activated");
    expect(CONTENT_AUDIT_ACTIONS.length).toBe(12);
  });

  it("writes actor, action, target, and before/after metadata", async () => {
    let captured: Record<string, unknown> | null = null;
    const supabase = {
      from(table: string) {
        expect(table).toBe("audit_log");
        return {
          insert(row: Record<string, unknown>) {
            captured = row;
            return Promise.resolve({ data: null, error: null });
          },
        };
      },
    };
    await recordContentAudit({
      supabase,
      actorId: "a",
      action: "content.publish",
      targetType: "cms_post",
      targetId: "p1",
      companyId: null,
      before: { published: false },
      after: { published: true },
    });
    expect(captured).toMatchObject({
      actor_id: "a",
      action: "content.publish",
      target_type: "cms_post",
      target_id: "p1",
    });
    const meta = (captured as { metadata: Record<string, unknown> }).metadata;
    expect(meta.before).toEqual({ published: false });
    expect(meta.after).toEqual({ published: true });
  });

  it("fails closed with a 503-class error when the audit insert fails", async () => {
    await expect(
      recordContentAudit({
        supabase: stubDb({ message: "down" }),
        actorId: "a",
        action: "content.delete",
        targetType: "cms_post",
        targetId: "p1",
      }),
    ).rejects.toBeInstanceOf(AuditUnavailableError);
  });
});

describe("cms publication authority + idempotency wiring (TODO.md steps 20–21)", () => {
  const cms = readFileSync(join(process.cwd(), "src/lib/cms.functions.ts"), "utf8");
  const migration = readFileSync(
    join(process.cwd(), "supabase/migrations/20260904090004_phase_b_cms_operation_ledger.sql"),
    "utf8",
  );

  it("publish decisions carry an explicit server-side authority assertion", () => {
    expect(cms).toContain('rpc("can_edit_cms"');
    expect(cms).toMatch(/Publication authority \(TODO\.md step 20\)/);
    expect(cms).toContain("status: 403");
  });

  it("upsert and delete consult the idempotency ledger and record results", () => {
    expect(cms.match(/cms_operation_events/g)?.length).toBeGreaterThanOrEqual(4); // 2 selects + 2 inserts
    expect(cms).toContain("operationId: z.string().uuid().optional()");
    expect(cms).toContain("__replayed");
  });

  it("audit hooks are wired into cms mutations", () => {
    expect(cms.match(/recordContentAudit\(/g)?.length).toBe(2);
    for (const action of [
      "content.create",
      "content.publish",
      "content.unpublish",
      "content.delete",
    ]) {
      expect(cms).toContain(`"${action}"`);
    }
  });

  it("the ledger migration is append-only with a unique operation_id and survives post deletion", () => {
    expect(migration).toContain("operation_id uuid NOT NULL UNIQUE");
    expect(migration).toContain("cms_operation_events is append-only");
    // Deliberate: history outlives the post — the delete record IS the audit.
    expect(migration).not.toContain("REFERENCES public.cms_posts");
  });
});
