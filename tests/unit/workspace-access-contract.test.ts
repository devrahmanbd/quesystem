import { describe, expect, it } from "vitest";
import {
  classifyWorkspaceAccess,
  deriveWorkspaceRoles,
  workspaceAccessSchema,
} from "../../src/lib/workspace-access.functions";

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

  it("keeps the owner role when the owner links a professional profile", () => {
    expect(
      deriveWorkspaceRoles({
        persistedRoles: ["owner"],
        membershipRoles: ["owner"],
        ownsWorkspace: true,
        isStaffMember: true,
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

  it("requires company membership before presenting the Manager workspace", () => {
    const identity = { persistedRoles: ["manager"], ownsWorkspace: false, isStaffMember: false };
    expect(deriveWorkspaceRoles({ ...identity, membershipRoles: [] })).toEqual([]);
    expect(deriveWorkspaceRoles({ ...identity, membershipRoles: ["manager"] })).toEqual([
      "manager",
    ]);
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

  it("offers an explicit first run only when no persisted workspace intent exists", () => {
    expect(
      classifyWorkspaceAccess({
        persistedRoles: [],
        membershipRoles: [],
        ownsWorkspace: false,
        isStaffMember: false,
      }),
    ).toEqual({ status: "first_run", roles: [] });
  });

  it("keeps a persisted role without a workspace relationship in the unlinked state", () => {
    expect(
      classifyWorkspaceAccess({
        persistedRoles: ["staff"],
        membershipRoles: [],
        ownsWorkspace: false,
        isStaffMember: false,
      }),
    ).toEqual({ status: "unlinked", roles: [] });
  });

  it("treats owned and platform workspaces as ready while preserving server failure recovery", () => {
    expect(
      classifyWorkspaceAccess({
        persistedRoles: [],
        membershipRoles: [],
        ownsWorkspace: true,
        isStaffMember: false,
      }),
    ).toEqual({ status: "ready", roles: ["owner"] });
    expect(workspaceAccessSchema.parse({ status: "unavailable", roles: [] })).toEqual({
      status: "unavailable",
      roles: [],
    });
  });
});
