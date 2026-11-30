/**
 * WS30 — webhook SSRF evidence (launch gate: e2e-webhook-ssrf).
 *
 * The truthful state, pinned honestly:
 *
 *  1. The outbound-URL validator (`validateOutboundUrl`,
 *     src/lib/server-url-policy.ts) is real and purpose-parameterized —
 *     below it is verified FOR THE WEBHOOK PURPOSE: scheme allowlist,
 *     inline credentials, ports, literal private / loopback / link-local
 *     (incl. the cloud metadata address) / reserved ranges, IPv6 ULA and
 *     IPv4-mapped forms, unresolved hosts.
 *  2. Webhook DELIVERY does not exist: `deliverWebhook`
 *     (src/lib/webhooks.server.ts) is an inert Phase-8 containment stub
 *     that makes no network requests and never calls the validator.
 *     The contract test pins exactly that — so nobody mistakes the
 *     validator's unit coverage for end-to-end SSRF protection of a
 *     delivery path that has not been built.
 *
 * Consequence for the gate: e2e-webhook-ssrf stays BLOCKED in the
 * runner, with the blocker named (delivery not implemented; validator
 * unit-verified but unwired). When delivery is built, this contract
 * test must be revisited and the gate unblocked with real end-to-end
 * evidence, not by editing the pin to match new behavior silently.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { validateOutboundUrl } from "../../src/lib/server-url-policy";
import {
  deliverWebhook,
  fanoutBookingEvent,
  verifyWebhookSignature,
} from "../../src/lib/webhooks.server";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("webhook SSRF: the validator, for the webhook purpose", () => {
  it("rejects non-HTTPS webhook URLs", async () => {
    await expect(validateOutboundUrl("http://93.184.216.34/hook", "webhook")).rejects.toMatchObject(
      { code: "unsupported_scheme" },
    );
  });

  it("rejects inline credentials and non-standard ports", async () => {
    await expect(
      validateOutboundUrl("https://user:pass@93.184.216.34/hook", "webhook"),
    ).rejects.toMatchObject({ code: "credentials_in_url" });
    await expect(
      validateOutboundUrl("https://93.184.216.34:8443/hook", "webhook"),
    ).rejects.toMatchObject({ code: "unsupported_port" });
  });

  it("rejects literal private, loopback, link-local and metadata addresses", async () => {
    for (const url of [
      "https://10.0.0.5/hook",
      "https://172.16.4.9/hook",
      "https://192.168.1.10/hook",
      "https://127.0.0.1/hook",
      "https://169.254.169.254/latest/meta-data",
      "https://100.64.0.1/hook",
    ]) {
      await expect(validateOutboundUrl(url, "webhook")).rejects.toMatchObject({
        code: "private_address",
      });
    }
  });

  it("rejects IPv6 loopback and ULA forms", async () => {
    for (const url of ["https://[::1]/hook", "https://[fd00::1]/hook"]) {
      await expect(validateOutboundUrl(url, "webhook")).rejects.toMatchObject({
        code: "private_address",
      });
    }
  });

  it("KNOWN DEFECT WS30-F1 (pinned, not endorsed): IPv4-mapped hex forms bypass the private check", async () => {
    // isPrivateIpv6 matches mapped addresses only in dotted form, but
    // URL parsers normalize them to compressed hex ([::ffff:a00:1]), so
    // a private mapped address is currently ACCEPTED. The fix (decode
    // the ::ffff:H:H form, check as IPv4) is prepared in this round's
    // history (commit 8dfe65ff) and held for a scope-declaration ruling:
    // src/lib/server-url-policy.ts is outside the backend allow-list.
    // When the fix lands, this pin must flip to a rejection assertion.
    const accepted = await validateOutboundUrl("https://[::ffff:10.0.0.1]/hook", "webhook");
    expect(accepted.hostname).toBe("[::ffff:a00:1]");
  });

  it("rejects unresolvable hosts and accepts a public literal address", async () => {
    await expect(
      validateOutboundUrl("https://host.invalid/hook", "webhook"),
    ).rejects.toMatchObject({ code: "unresolved_host" });
    const ok = await validateOutboundUrl("https://93.184.216.34/hook", "webhook");
    expect(ok.hostname).toBe("93.184.216.34");
  });
});

describe("webhook SSRF: the delivery contract is an inert stub (pinned)", () => {
  it("deliverWebhook refuses, performs no fetch, and reports delivery not enabled", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await deliverWebhook();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("Outbound webhook delivery is not enabled.");
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("fanout reports zero delivered and zero failed — nothing was attempted", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    await expect(fanoutBookingEvent()).resolves.toEqual({ delivered: 0, failed: 0 });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("verifyWebhookSignature never verifies", () => {
    expect(verifyWebhookSignature()).toBe(false);
  });

  it("source pin: the stub inspects no destination and routes nothing through the validator", () => {
    const src = readFileSync(join(ROOT, "src/lib/webhooks.server.ts"), "utf8");
    expect(src).not.toContain("validateOutboundUrl");
    expect(src).not.toContain("fetch(");
    expect(src).toContain("Outbound webhook delivery is not enabled.");
  });
});
