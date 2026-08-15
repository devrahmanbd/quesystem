import { afterEach, describe, expect, it, vi } from "vitest";
import {
  persistWorkspaceRailPreference,
  readWorkspaceRailPreference,
} from "@/components/workspace-foundation";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("workspace rail preference", () => {
  it("uses a compact rail when browser storage is unavailable", () => {
    vi.stubGlobal("window", undefined);

    expect(readWorkspaceRailPreference()).toBe(false);
    expect(persistWorkspaceRailPreference(true)).toBe(false);
  });

  it("accepts only the known expanded preference", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: vi.fn(() => "unexpected-value"),
        setItem: vi.fn(),
      },
    });

    expect(readWorkspaceRailPreference()).toBe(false);
  });

  it("persists a valid preference and survives write failures", () => {
    const setItem = vi.fn();
    vi.stubGlobal("window", { localStorage: { getItem: vi.fn(() => "expanded"), setItem } });

    expect(readWorkspaceRailPreference()).toBe(true);
    expect(persistWorkspaceRailPreference(false)).toBe(true);
    expect(setItem).toHaveBeenCalledWith("que-workspace-rail", "compact");

    setItem.mockImplementation(() => {
      throw new Error("storage blocked");
    });
    expect(persistWorkspaceRailPreference(true)).toBe(false);
  });
});
