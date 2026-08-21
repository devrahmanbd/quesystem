import { describe, expect, it } from "vitest";
import { deriveWorkspaceRoles } from "../../src/lib/workspace-access.functions";

describe("workspace dashboard access policy", () => {
  it("recovers an owner workspace when the asynchronous user_roles grant has not landed yet", () => {
    expect(
      deriveWorkspaceRoles({
        persistedRoles: [],
        membershipRoles: [],
        ownsWorkspace: true,
        isStaffMember: false,
      }),
    ).toEqual(["owner"]);
  });

  it("resolves staff membership without elevating the account", () => {
    expect(
      deriveWorkspaceRoles({
        persistedRoles: [],
        membershipRoles: ["staff"],
        ownsWorkspace: false,
        isStaffMember: true,
      }),
    ).toEqual(["staff"]);
  });

  it("keeps unlinked and unrecognized records unprivileged", () => {
    expect(
      deriveWorkspaceRoles({
        persistedRoles: ["unknown_role"],
        membershipRoles: [],
        ownsWorkspace: false,
        isStaffMember: false,
      }),
    ).toEqual([]);
  });
});
