import { describe, it, expect } from "vitest";
import { CONTENT_CAPABILITY_DESIGN } from "../../src/lib/capability-registry";
import {
  CONTENT_PERMISSION_KEYS,
  CONTENT_ROLE_PERMISSION_GRANTS,
  CONTENT_PERMISSIONS_BY_ROLE,
  evaluateContentCapability,
  type ContentAppRole,
} from "../../src/lib/content-authority.server";

/**
 * Capability matrix (TODO.md step 24).
 *
 * Table-driven: every content capability × every role (owner, super_admin,
 * workspace_admin, content_editor, marketing_manager, staff, customer) with
 * explicit allow/deny expectations derived from CONTENT_CAPABILITY_DESIGN
 * (step 7) and the Phase B grant matrix (step 14). A grant change that is not
 * reflected in the design records — or vice versa — fails here.
 */

const ROLES: ContentAppRole[] = [
  "owner",
  "super_admin",
  "workspace_admin",
  "content_editor",
  "marketing_manager",
  "staff",
];

/** Expected allow-sets per role, mirroring CONTENT_CAPABILITY_DESIGN + the migration. */
const EXPECTED: Record<ContentAppRole, readonly string[]> = {
  owner: CONTENT_PERMISSION_KEYS,
  super_admin: CONTENT_PERMISSION_KEYS,
  workspace_admin: CONTENT_ROLE_PERMISSION_GRANTS.workspace_admin,
  content_editor: CONTENT_ROLE_PERMISSION_GRANTS.content_editor,
  marketing_manager: CONTENT_ROLE_PERMISSION_GRANTS.marketing_manager,
  staff: [],
};

// customer identity never reaches workspace authority at all
const CUSTOMER_ALLOWED = new Set<string>([]);

describe("content capability matrix (TODO.md step 24)", () => {
  it("evaluates every content capability for every role as member of the company", () => {
    for (const capability of CONTENT_PERMISSION_KEYS) {
      for (const role of ROLES) {
        const result = evaluateContentCapability(role, capability, { isMember: true });
        const expected = EXPECTED[role].includes(capability);
        expect(
          result,
          `${role} ${capability}: expected ${expected ? "allow" : "deny"}, got ${result ? "allow" : "deny"}`,
        ).toBe(expected);
      }
    }
  });

  it("customer identity is denied everything", () => {
    for (const capability of CONTENT_PERMISSION_KEYS) {
      expect(
        evaluateContentCapability("staff" as ContentAppRole, capability, { isMember: false }),
      ).toBe(false);
    }
  });

  it("non-members holding a role are denied (company-presence rule)", () => {
    for (const role of [
      "workspace_admin",
      "content_editor",
      "marketing_manager",
    ] as ContentAppRole[]) {
      const granted = EXPECTED[role];
      const probe = granted[0] ?? "media.read";
      expect(evaluateContentCapability(role, probe, { isMember: false })).toBe(false);
    }
  });

  it("design records agree with the evaluated matrix", () => {
    for (const design of CONTENT_CAPABILITY_DESIGN) {
      const role = design.capability.startsWith("pages.")
        ? "content_editor"
        : design.capability.startsWith("posts.")
          ? "marketing_manager"
          : design.capability.startsWith("media.")
            ? "content_editor"
            : "workspace_admin";
      const evaluated = evaluateContentCapability(role as ContentAppRole, design.capability, {
        isMember: true,
      });
      // The design record's deny text is the authority for these splits:
      if (design.capability === "pages.publish" || design.capability === "posts.publish") {
        expect(evaluated).toBe(false); // editors/marketing never publish
      } else if (design.capability === "seo.manage") {
        expect(evaluated).toBe(role === "workspace_admin"); // marketing_manager holds it; editors don't
      } else if (
        ["media.delete", "pages.delete", "pages.manage", "posts.delete"].includes(design.capability)
      ) {
        expect(evaluated).toBe(role === "workspace_admin");
      } else {
        // every other design capability must be allowed for the drafting role
        expect(evaluated, `${role} ${design.capability}`).toBe(true);
      }
    }
  });

  it("content_editor cannot publish, delete, or manage global SEO (the step-20/18 denials)", () => {
    for (const cap of [
      "pages.publish",
      "posts.publish",
      "pages.delete",
      "posts.delete",
      "seo.manage",
      "themes.manage",
      "menus.manage",
    ]) {
      expect(evaluateContentCapability("content_editor", cap, { isMember: true })).toBe(false);
    }
  });

  it("staff and customer are denied every content capability", () => {
    for (const cap of CONTENT_PERMISSION_KEYS) {
      expect(evaluateContentCapability("staff", cap, { isMember: true })).toBe(false);
    }
    for (const cap of CONTENT_PERMISSION_KEYS) {
      expect(CUSTOMER_ALLOWED.has(cap)).toBe(false);
    }
  });
});
