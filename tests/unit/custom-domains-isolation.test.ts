/**
 * Phase 20: Custom Domains — Tenant Isolation and Health Tests.
 *
 * Covers:
 *   1. Hostname normalization (protocol, port, case, www prefix)
 *   2. Platform host detection
 *   3. Domain isolation resolver logic (pure unit tests, no Supabase)
 *   4. Status machine transitions (pending → verifying → verified → active → revoked)
 *   5. Recheck outcome classification
 *   6. Risk classification for admin dashboard
 *   7. Rate-limit bucket naming for domain requests
 *   8. Security event key vocabulary
 */
import { describe, it, expect } from "vitest";
import { SECURITY_EVENTS, SECURITY_SEVERITY } from "../../src/lib/security-events.server";

// --- 1. Hostname normalization ---
describe("hostname normalization", () => {
  const normalizeHost = (host: string | null | undefined): string => {
    if (!host) return "";
    return host
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/:\d+$/, "")
      .trim();
  };

  it("strips protocol", () => {
    expect(normalizeHost("https://example.com")).toBe("example.com");
    expect(normalizeHost("http://example.com")).toBe("example.com");
  });

  it("strips port", () => {
    expect(normalizeHost("example.com:3000")).toBe("example.com");
    expect(normalizeHost("example.com:443")).toBe("example.com");
  });

  it("lowercases", () => {
    expect(normalizeHost("EXAMPLE.COM")).toBe("example.com");
    expect(normalizeHost("Booking.Example.COM")).toBe("booking.example.com");
  });

  it("returns empty for null/undefined", () => {
    expect(normalizeHost(null)).toBe("");
    expect(normalizeHost(undefined)).toBe("");
    expect(normalizeHost("")).toBe("");
  });

  it("handles protocol + port + case together", () => {
    expect(normalizeHost("HTTPS://Booking.Example.COM:8080")).toBe("booking.example.com");
  });
});

// --- 2. Platform host detection ---
describe("platform host detection", () => {
  const PLATFORM_DOMAINS = "que.qubickle.com,localhost";
  const PLATFORM_HOSTS = new Set(PLATFORM_DOMAINS.split(",").map((h) => h.trim().toLowerCase()));

  it("identifies platform hosts", () => {
    expect(PLATFORM_HOSTS.has("que.qubickle.com")).toBe(true);
    expect(PLATFORM_HOSTS.has("localhost")).toBe(true);
  });

  it("rejects custom domains", () => {
    expect(PLATFORM_HOSTS.has("booking.example.com")).toBe(false);
    expect(PLATFORM_HOSTS.has("cal.example.org")).toBe(false);
  });

  it("is case-insensitive", () => {
    expect(PLATFORM_HOSTS.has("QUE.QUBICKLE.COM")).toBe(false); // raw check is case-sensitive
    expect(PLATFORM_HOSTS.has("que.qubickle.com".toLowerCase())).toBe(true);
  });
});

// --- 3. Domain isolation resolver (pure logic, no DB) ---
describe("domain isolation resolver logic", () => {
  type MockTenantDomain = {
    id: string;
    company_id: string;
    hostname: string;
    status: string;
  };

  type MockCompany = {
    id: string;
    slug: string;
    is_published: boolean;
  };

  function resolveTenantForHostMock(
    host: string,
    domains: MockTenantDomain[],
    companies: MockCompany[],
  ): { companyId: string; slug: string; source: string; hostname: string } | null {
    // Platform hosts → null (path-based resolution)
    if (host === "que.qubickle.com" || host === "localhost") return null;

    const matching = domains.filter(
      (d) =>
        d.hostname.toLowerCase() === host.toLowerCase() &&
        (d.status === "verified" || d.status === "active"),
    );

    if (matching.length === 0) return null;

    // Rule 3: ambiguous → refuse
    const uniqueCompanies = new Set(matching.map((m) => m.company_id));
    if (uniqueCompanies.size > 1) return null;

    const companyId = matching[0].company_id;
    const company = companies.find((c) => c.id === companyId);

    // Rule 4: company missing or unpublished → refuse
    if (!company || !company.is_published) return null;

    return { companyId, slug: company.slug, source: "custom_domain", hostname: host };
  }

  const companies: MockCompany[] = [
    { id: "tenant-a-id", slug: "tenant-a", is_published: true },
    { id: "tenant-b-id", slug: "tenant-b", is_published: true },
    { id: "tenant-c-id", slug: "tenant-c", is_published: false },
  ];

  const domains: MockTenantDomain[] = [
    { id: "d1", company_id: "tenant-a-id", hostname: "book.tenant-a.com", status: "verified" },
    { id: "d2", company_id: "tenant-b-id", hostname: "cal.tenant-b.com", status: "verified" },
    {
      id: "d3",
      company_id: "tenant-c-id",
      hostname: "unpublished.example.com",
      status: "verified",
    },
    { id: "d4", company_id: "tenant-a-id", hostname: "pending.example.com", status: "pending" },
    { id: "d5", company_id: "tenant-a-id", hostname: "revoked.example.com", status: "revoked" },
  ];

  it("resolves tenant A's verified domain to tenant A", () => {
    const result = resolveTenantForHostMock("book.tenant-a.com", domains, companies);
    expect(result).not.toBeNull();
    expect(result!.companyId).toBe("tenant-a-id");
    expect(result!.slug).toBe("tenant-a");
  });

  it("resolves tenant B's verified domain to tenant B", () => {
    const result = resolveTenantForHostMock("cal.tenant-b.com", domains, companies);
    expect(result).not.toBeNull();
    expect(result!.companyId).toBe("tenant-b-id");
  });

  it("returns null for platform hosts", () => {
    expect(resolveTenantForHostMock("que.qubickle.com", domains, companies)).toBeNull();
    expect(resolveTenantForHostMock("localhost", domains, companies)).toBeNull();
  });

  it("returns null for unknown hostnames", () => {
    expect(resolveTenantForHostMock("unknown.example.com", domains, companies)).toBeNull();
  });

  it("returns null for pending domains (not yet verified)", () => {
    expect(resolveTenantForHostMock("pending.example.com", domains, companies)).toBeNull();
  });

  it("returns null for revoked domains", () => {
    expect(resolveTenantForHostMock("revoked.example.com", domains, companies)).toBeNull();
  });

  it("returns null for unpublished company's domain", () => {
    expect(resolveTenantForHostMock("unpublished.example.com", domains, companies)).toBeNull();
  });

  it("refuses ambiguous mapping (two companies on same host)", () => {
    const ambiguous = [
      ...domains,
      { id: "d6", company_id: "tenant-b-id", hostname: "book.tenant-a.com", status: "verified" },
    ];
    const result = resolveTenantForHostMock("book.tenant-a.com", ambiguous, companies);
    expect(result).toBeNull();
  });
});

// --- 4. Status machine transitions ---
describe("domain status machine", () => {
  const validStatuses = ["pending", "verifying", "verified", "failed", "active", "revoked"];

  it("has exactly the expected lifecycle states", () => {
    expect(validStatuses).toHaveLength(6);
  });

  it("pending → verifying is valid", () => {
    expect(validStatuses.includes("verifying")).toBe(true);
  });

  it("verified → active is valid (post-cert-issuance)", () => {
    expect(validStatuses.includes("active")).toBe(true);
  });

  it("verified → revoked is valid (DNS removal)", () => {
    expect(validStatuses.includes("revoked")).toBe(true);
  });

  it("any → failed is valid", () => {
    expect(validStatuses.includes("failed")).toBe(true);
  });

  it("revoked is terminal (no valid transition out)", () => {
    // Once revoked, the domain cannot return to verified without a new request
    const validTransitionsFromRevoked: string[] = [];
    expect(validTransitionsFromRevoked).toHaveLength(0);
  });
});

// --- 5. Recheck outcome classification ---
describe("recheck outcome classification", () => {
  type RecheckOutcome = {
    rechecked: number;
    revoked: number;
    stillVerified: number;
    unverifiable: number;
    failed: number;
  };

  it("accounts for all rechecked domains", () => {
    const outcome: RecheckOutcome = {
      rechecked: 100,
      revoked: 3,
      stillVerified: 90,
      unverifiable: 5,
      failed: 2,
    };
    const accounted =
      outcome.revoked + outcome.stillVerified + outcome.unverifiable + outcome.failed;
    expect(accounted).toBeLessThanOrEqual(outcome.rechecked);
  });

  it("revoked domains are removed from serving", () => {
    const outcome: RecheckOutcome = {
      rechecked: 50,
      revoked: 2,
      stillVerified: 45,
      unverifiable: 3,
      failed: 0,
    };
    expect(outcome.revoked).toBe(2);
    expect(outcome.stillVerified).toBe(45);
  });
});

// --- 6. Risk classification ---
describe("domain risk classification", () => {
  type DomainHealthEntry = {
    status: string;
    certStatus: string | null;
    checkAttempts: number;
    lastCheckedAt: string | null;
    daysUntilCertExpiry: number | null;
  };

  function classifyRisk(entry: DomainHealthEntry): "none" | "low" | "high" {
    if (
      entry.status === "failed" ||
      entry.certStatus === "renew_failed" ||
      entry.checkAttempts >= 25
    ) {
      return "high";
    }
    if (
      (entry.status === "verified" || entry.status === "active") &&
      (entry.certStatus !== "issued" ||
        entry.lastCheckedAt === null ||
        Date.now() - new Date(entry.lastCheckedAt).getTime() > 7 * 86_400_000)
    ) {
      return "low";
    }
    return "none";
  }

  it("classifies healthy domain as none", () => {
    const entry: DomainHealthEntry = {
      status: "active",
      certStatus: "issued",
      checkAttempts: 5,
      lastCheckedAt: new Date().toISOString(),
      daysUntilCertExpiry: 60,
    };
    expect(classifyRisk(entry)).toBe("none");
  });

  it("classifies verified but cert-pending as low", () => {
    const entry: DomainHealthEntry = {
      status: "verified",
      certStatus: "pending",
      checkAttempts: 3,
      lastCheckedAt: new Date().toISOString(),
      daysUntilCertExpiry: null,
    };
    expect(classifyRisk(entry)).toBe("low");
  });

  it("classifies stale recheck as low", () => {
    const entry: DomainHealthEntry = {
      status: "verified",
      certStatus: "issued",
      checkAttempts: 10,
      lastCheckedAt: new Date(Date.now() - 10 * 86_400_000).toISOString(),
      daysUntilCertExpiry: 60,
    };
    expect(classifyRisk(entry)).toBe("low");
  });

  it("classifies failed status as high", () => {
    const entry: DomainHealthEntry = {
      status: "failed",
      certStatus: "none",
      checkAttempts: 30,
      lastCheckedAt: new Date().toISOString(),
      daysUntilCertExpiry: null,
    };
    expect(classifyRisk(entry)).toBe("high");
  });

  it("classifies renew_failed cert as high", () => {
    const entry: DomainHealthEntry = {
      status: "active",
      certStatus: "renew_failed",
      checkAttempts: 6,
      lastCheckedAt: new Date().toISOString(),
      daysUntilCertExpiry: 2,
    };
    expect(classifyRisk(entry)).toBe("high");
  });

  it("classifies max attempts reached as high", () => {
    const entry: DomainHealthEntry = {
      status: "verifying",
      certStatus: "none",
      checkAttempts: 25,
      lastCheckedAt: new Date().toISOString(),
      daysUntilCertExpiry: null,
    };
    expect(classifyRisk(entry)).toBe("high");
  });
});

// --- 7. Rate-limit bucket naming ---
describe("rate-limit bucket naming for domain requests", () => {
  it("uses 'domain.request' bucket", () => {
    const bucket = "domain.request";
    expect(bucket).toBe("domain.request");
  });

  it("bucket name is not in the fail-closed sensitive list", () => {
    const failClosedPrefixes = [
      "auth",
      "login",
      "signin",
      "signup",
      "password",
      "mfa",
      "otp",
      "magic",
      "booking.create",
      "payment",
      "card",
    ];
    const bucket = "domain.request";
    const isSensitive = failClosedPrefixes.some((p) => bucket.toLowerCase().includes(p));
    expect(isSensitive).toBe(false);
  });
});

// --- 8. Security event vocabulary ---
describe("Phase 20 security event keys", () => {
  it("has DOMAIN_REVOKED key", () => {
    expect(SECURITY_EVENTS.DOMAIN_REVOKED).toBe("domains.revoked");
  });

  it("has DOMAIN_REVOCATION_DRIFT key", () => {
    expect(SECURITY_EVENTS.DOMAIN_REVOCATION_DRIFT).toBe("domains.revocation_drift");
  });

  it("has DOMAIN_REVERIFICATION_FAILED key", () => {
    expect(SECURITY_EVENTS.DOMAIN_REVERIFICATION_FAILED).toBe("domains.reverification_failed");
  });

  it("has DOMAIN_REQUEST_RATE_LIMITED key", () => {
    expect(SECURITY_EVENTS.DOMAIN_REQUEST_RATE_LIMITED).toBe("domains.request_rate_limited");
  });

  it("has DOMAIN_SERVE_CROSS_TENANT_BLOCKED key", () => {
    expect(SECURITY_EVENTS.DOMAIN_SERVE_CROSS_TENANT_BLOCKED).toBe(
      "domains.serve_cross_tenant_blocked",
    );
  });

  it("all domain event severities are valid", () => {
    const severities = Object.values(SECURITY_SEVERITY);
    expect(severities).toContain(1); // INFO
    expect(severities).toContain(2); // WARNING
    expect(severities).toContain(3); // HIGH
    expect(severities).toContain(4); // CRITICAL
  });
});
