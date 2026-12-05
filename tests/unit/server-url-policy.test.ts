import { describe, expect, it } from "vitest";
import {
  OutboundUrlPolicyError,
  assertNoRedirect,
  readResponseTextBounded,
  validateOutboundUrl,
} from "@/lib/server-url-policy";

describe("server outbound URL policy", () => {
  it("rejects non-HTTPS calendar URLs by default", async () => {
    await expect(
      validateOutboundUrl("http://example.com/calendar.ics", "calendar"),
    ).rejects.toMatchObject({ code: "unsupported_scheme" });
    await expect(validateOutboundUrl("file:///etc/passwd", "calendar")).rejects.toMatchObject({
      code: "unsupported_scheme",
    });
  });

  it("rejects inline credentials and non-standard ports", async () => {
    await expect(
      validateOutboundUrl("https://user:pass@example.com/calendar.ics", "calendar"),
    ).rejects.toMatchObject({ code: "credentials_in_url" });
    await expect(
      validateOutboundUrl("https://example.com:8443/calendar.ics", "calendar"),
    ).rejects.toMatchObject({ code: "unsupported_port" });
  });

  it("rejects literal private, loopback, link-local, and multicast addresses", async () => {
    for (const address of [
      "https://127.0.0.1/calendar.ics",
      "https://10.0.0.1/calendar.ics",
      "https://169.254.169.254/latest/meta-data/",
      "https://[::1]/calendar.ics",
      "https://[fd00::1]/calendar.ics",
      "https://[ff02::1]/calendar.ics",
    ]) {
      await expect(validateOutboundUrl(address, "calendar")).rejects.toMatchObject({
        code: "private_address",
      });
    }
  });

  it("rejects redirects rather than forwarding credentials", () => {
    expect(() =>
      assertNoRedirect(new Response(null, { status: 302 }), "Calendar feed"),
    ).toThrowError(
      new OutboundUrlPolicyError("Calendar feed redirects are not allowed", "redirect_not_allowed"),
    );
  });

  it("bounds response bodies", async () => {
    const response = new Response("0123456789");
    await expect(readResponseTextBounded(response, "Calendar feed", 5)).rejects.toMatchObject({
      code: "response_too_large",
    });
  });
});
