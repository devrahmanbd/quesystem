import { describe, it, expect } from "vitest";
import { PAYLOAD_CAP_BYTES } from "@/lib/builder-contract";
import { GovernedBlocksSchema } from "@/lib/governed-page-publishing";
import { CONTENT_RATE_LIMITS } from "@/lib/rate-limit.server";
import { SECURITY_EVENTS } from "@/lib/security-events.server";
import { sanitizeSvg, auditMaliciousSvgUpload } from "@/lib/media/svg-sanitizer";

describe("Step 195: Content Security Pass & Security Events Audit", () => {
  it("enforces 256KB PAYLOAD_CAP_BYTES runtime constant", () => {
    expect(PAYLOAD_CAP_BYTES).toBe(256 * 1024);
  });

  it("validates that GovernedBlocksSchema permits documents under 256KB", () => {
    const validBlocks = [
      {
        id: "hero-1",
        type: "hero" as const,
        props: { title: "Welcome to our Clinic", subtitle: "Best care in town" },
      },
      {
        id: "services-1",
        type: "servicesList" as const,
        props: { heading: "Our Treatments" },
      },
    ];
    const parsed = GovernedBlocksSchema.safeParse(validBlocks);
    expect(parsed.success).toBe(true);
  });

  it("rejects documents exceeding 256KB payload cap via GovernedBlocksSchema", () => {
    // 15 richText blocks with 19,000 chars each = ~285KB, well within 200-element limit
    // and 20,000-char per block limit, but exceeding the 256KB document cap
    const oversizedBlocks = Array.from({ length: 15 }, (_, i) => ({
      id: `rich-text-${i}`,
      type: "richText" as const,
      props: {
        body: "A".repeat(19_000),
        format: "plain" as const,
      },
    }));
    const rawSize = JSON.stringify(oversizedBlocks).length;
    expect(rawSize).toBeGreaterThan(256 * 1024);

    const parsed = GovernedBlocksSchema.safeParse(oversizedBlocks);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.message).toContain("256KB");
    }
  });

  it("verifies content rate limit buckets and fail-closed security configuration", () => {
    expect(CONTENT_RATE_LIMITS["content.save"]).toEqual({
      bucket: "content.save",
      tier: "AUTHENTICATED",
      limit: 60,
      windowSec: 60,
    });
    expect(CONTENT_RATE_LIMITS["content.publish"]).toEqual({
      bucket: "content.publish",
      tier: "AUTHENTICATED",
      limit: 10,
      windowSec: 60,
    });
    expect(CONTENT_RATE_LIMITS["media.upload"]).toEqual({
      bucket: "media.upload",
      tier: "AUTHENTICATED",
      limit: 20,
      windowSec: 60,
    });
    expect(CONTENT_RATE_LIMITS["seo.audit"]).toEqual({
      bucket: "seo.audit",
      tier: "AUTHENTICATED",
      limit: 30,
      windowSec: 60,
    });
  });

  it("contains all content platform security events in SECURITY_EVENTS registry", () => {
    expect(SECURITY_EVENTS.CONTENT_PAYLOAD_TOO_LARGE).toBe("content.payload_too_large");
    expect(SECURITY_EVENTS.CONTENT_XSS_DETECTED).toBe("content.xss_detected");
    expect(SECURITY_EVENTS.CONTENT_SVG_SANITIZED_MALICIOUS).toBe("content.svg_sanitized_malicious");
    expect(SECURITY_EVENTS.CONTENT_RATE_LIMITED).toBe("content.rate_limited");
  });

  it("neutralizes malicious SVG vectors and detects threats for security audit", () => {
    const maliciousSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
        <script>alert('pwned')</script>
        <circle cx="50" cy="50" r="40" onload="alert('xss')" />
        <a href="javascript:alert('link')"><text>Click</text></a>
        <foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><script>alert('fo')</script></body></foreignObject>
      </svg>
    `;
    const result = sanitizeSvg(maliciousSvg);
    expect(result.valid).toBe(true);
    expect(result.sanitizedSvg).not.toContain("<script>");
    expect(result.sanitizedSvg).not.toContain("onload");
    expect(result.sanitizedSvg).not.toContain("javascript:");
    expect(result.sanitizedSvg).not.toContain("foreignObject");
    expect(result.removedThreats.length).toBeGreaterThanOrEqual(4);
  });

  it("handles auditMaliciousSvgUpload without throwing errors", async () => {
    await expect(
      auditMaliciousSvgUpload("tenant-123", "user-456", "exploit.svg", ["script tag detected"]),
    ).resolves.not.toThrow();
    // Empty threats list is a no-op
    await expect(
      auditMaliciousSvgUpload("tenant-123", "user-456", "clean.svg", []),
    ).resolves.not.toThrow();
  });
});
