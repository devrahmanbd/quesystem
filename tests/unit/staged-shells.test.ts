import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CAPABILITY_GOVERNANCE,
  canDiscoverCapabilityRequirement,
  routePolicyForPath,
} from "../../src/lib/capability-registry";

/**
 * Staged shells honesty — contract 1.0.0 (2026-11-22 workspace redesign).
 *
 * Communications, QUE Agent, and MCP are EXPLICITLY STAGED: the owner has
 * not answered the scope call, and their backends barely exist. These tests
 * pin the honesty boundary in source — a staged shell must never claim a
 * connection, a run, a delivery, or a conversation that does not exist.
 */

function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), "utf8");
}

describe("QUE Agent staged shell", () => {
  const page = read("src/routes/_authenticated/dashboard.agent.tsx");

  it("states plainly that no agent exists", () => {
    expect(page).toContain("No agent is running");
    expect(page).toContain("No provider key");
    expect(page).toContain("No agent action capability");
    expect(page).toContain("tasks,\n              no recommendations, no approval requests");
  });

  it("shows the designed lifecycle with no runs, never a fake execution", () => {
    for (const state of [
      "Analyzing",
      "Preparing",
      "Awaiting approval",
      "Executing",
      "Completed",
      "Failed",
    ]) {
      expect(page).toContain(state);
    }
    expect(page).toContain("No runs yet");
  });

  it("offers no chat input and no task list", () => {
    expect(page).not.toContain("<textarea");
    expect(page).not.toContain("<input");
    expect(page).not.toContain("Ask the agent");
    expect(page).toContain("no chat input");
  });

  it("is an entry route, owner-surfaced in the rail", () => {
    expect(routePolicyForPath("/dashboard/agent")?.kind).toBe("entry");
  });
});

describe("MCP staged shell", () => {
  const page = read("src/routes/_authenticated/dashboard.mcp.tsx");

  it("states plainly that no endpoint is live", () => {
    expect(page).toContain("No MCP endpoint is live");
    expect(page).toContain("nothing is listening");
    expect(page).toContain("retired");
    expect(page).toContain("no live API surface");
  });

  it("shows no fake connection, usage, or audit data", () => {
    expect(page).not.toContain("Connected clients");
    expect(page).not.toContain("requests today");
    expect(page).toContain("No audit trail exists for MCP yet");
  });

  it("reuses the real governed developer keys — list + revoke — and says they are API-disabled", () => {
    expect(page).toContain("listGovernedDeveloperKeys");
    expect(page).toContain("revokeGovernedDeveloperKey");
    expect(page).toContain("API-disabled");
    expect(page).toContain("MCP has no separate credential");
  });

  it("is an entry route, owner-surfaced in the rail", () => {
    expect(routePolicyForPath("/dashboard/mcp")?.kind).toBe("entry");
  });
});

describe("Communications staged shell", () => {
  it("reports channel state from credential presence only — never values", () => {
    const fn = read("src/lib/communication-channels.functions.ts");
    expect(fn).toContain("booleans only");
    expect(fn).not.toContain('.select("*")');
    expect(fn).toContain("twilio_account_sid");
    // Presence is the only thing ever returned: the schema has no string
    // credential field anywhere.
    expect(fn).toContain("configured: z.boolean()");
  });

  it("names the missing delivery state honestly", () => {
    const fn = read("src/lib/communication-channels.functions.ts");
    expect(fn).toContain("NO `delivered` state");
    const page = read("src/routes/_authenticated/dashboard.communications.tsx");
    expect(page).toContain("no delivered state");
    expect(page).toContain("recorded a handoff to the provider path");
  });

  it("shows every channel as not connected until a credential proves otherwise", () => {
    const page = read("src/routes/_authenticated/dashboard.communications.tsx");
    expect(page).toContain("Not connected");
    expect(page).toContain("What it needs");
    expect(page).toContain("Meta WhatsApp Business Platform Cloud API");
    expect(page).toContain("rejected UltraMsg path");
    expect(page).toContain("no telephony runtime exists");
    // No channel may claim to be live on the strength of code existing.
    expect(page).not.toContain("SMS is live");
    expect(page).not.toContain("WhatsApp is live");
  });

  it("is reachable: communications.manage is discoverable, still owner-gated", () => {
    // The staged shell is a shipped surface, so the route must not sit
    // behind the registry's "source-visible-unreleased" gate — the page
    // itself carries the staged honesty. The permission gate still applies:
    // only a caller holding communications.manage (the owner) gets in.
    expect(CAPABILITY_GOVERNANCE["communications.manage"]).toEqual({
      lifecycle: "route-registered",
      discovery: "available",
      authority: "route-discovery-only",
    });
    expect(routePolicyForPath("/dashboard/communications")).toEqual(
      expect.objectContaining({ requirement: "communications.manage" }),
    );
    expect(
      canDiscoverCapabilityRequirement(["communications.manage"], "communications.manage"),
    ).toBe(true);
    expect(canDiscoverCapabilityRequirement([], "communications.manage")).toBe(false);
  });
});
