import { describe, expect, it } from "vitest";
import {
  teamMemberAccessLabel,
  teamMemberRoleLabel,
  teamMemberStatus,
} from "@/lib/team-member-display";

describe("teamMemberAccessLabel", () => {
  it("restates the persisted account link (staff_members has no email)", () => {
    expect(teamMemberAccessLabel({ isOwnerProfile: true, linked: true })).toBe(
      "Owner profile · Portal linked",
    );
    expect(teamMemberAccessLabel({ isOwnerProfile: false, linked: true })).toBe("Portal linked");
    expect(teamMemberAccessLabel({ isOwnerProfile: false, linked: false })).toBe("Not linked");
  });
});

describe("teamMemberRoleLabel", () => {
  it("prefers the persisted title", () => {
    expect(
      teamMemberRoleLabel("Senior Practitioner", { isOwnerProfile: false, linked: true }),
    ).toBe("Senior Practitioner");
  });

  it("falls back to the account role when no title is persisted", () => {
    expect(teamMemberRoleLabel(null, { isOwnerProfile: true, linked: true })).toBe(
      "Workspace Owner",
    );
    expect(teamMemberRoleLabel("  ", { isOwnerProfile: false, linked: true })).toBe("Staff");
    expect(teamMemberRoleLabel(undefined, { isOwnerProfile: false, linked: false })).toBe(
      "No account role",
    );
  });
});

describe("teamMemberStatus", () => {
  it("reads Bookable with the assigned count when active services are eligible", () => {
    expect(teamMemberStatus(3)).toEqual({
      assignedLabel: "3 services",
      statusLabel: "Bookable",
      bookable: true,
    });
    expect(teamMemberStatus(1).assignedLabel).toBe("1 service");
  });

  it("reads Non-bookable / Operations only when no active service is eligible", () => {
    expect(teamMemberStatus(0)).toEqual({
      assignedLabel: "Non-bookable",
      statusLabel: "Operations only",
      bookable: false,
    });
  });

  it("never asserts bookability when the service count is unavailable", () => {
    expect(teamMemberStatus(undefined)).toEqual({
      assignedLabel: "Unavailable",
      statusLabel: "Unavailable",
      bookable: null,
    });
  });
});
