/**
 * Phase C defect 2 - home page fails to load on staging regression
 * (https://staging.qubickle.com/ -> root error boundary
 * "This page didn't load / Something went wrong").
 *
 * Root cause: `src/routes/index.tsx` decided platform-vs-tenant host with a
 * whitelist of `que.qubickle.com`, `localhost:` and `127.0.0.1:`. The
 * staging host `staging.qubickle.com` is not a tenant custom domain, but it
 * fell through to `<TenantHomeInline />` with no slug, whose getTenantPage
 * call fails zod validation (slug is required) and trips the root error
 * boundary on every load, including after "Try again".
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isPlatformHost } from "@/lib/public-host";

describe("isPlatformHost", () => {
  it.each([
    ["que.qubickle.com", true],
    ["www.que.qubickle.com", true],
    ["staging.qubickle.com", true],
    ["staging.qubickle.com:443", true],
    ["localhost:3121", true],
    ["localhost:8080", true],
    ["127.0.0.1:3121", true],
    ["127.0.0.1:3000", true],
  ])("%s -> platform (%s)", (host, expected) => {
    expect(isPlatformHost(host)).toBe(expected);
  });

  it.each([
    ["acme-studio.com", false],
    ["book.acme-studio.com", false],
    ["tenant.qubickle.com", false],
    ["qubickle.com", false],
    ["", false],
  ])("%s -> tenant host (%s)", (host, expected) => {
    expect(isPlatformHost(host)).toBe(expected);
  });

  it("the home route uses isPlatformHost (not its own inline whitelist)", () => {
    const source = readFileSync(join(process.cwd(), "src", "routes", "index.tsx"), "utf8");
    expect(source).toContain('import { isPlatformHost } from "@/lib/public-host"');
    expect(source).toContain("isPlatformHost(host)");
    expect(source).not.toContain('host.includes("que.qubickle.com")');
  });
});
