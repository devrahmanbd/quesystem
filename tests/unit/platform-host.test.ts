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
 *
 * Staging was torn down 2026-12-05, so the staging carve-out was removed
 * from isPlatformHost (2026-12-07) and the two staging cases below went
 * with it. If a staging host is ever rebuilt, restore both the carve-out
 * and these cases.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isPlatformHost } from "@/lib/public-host";

describe("isPlatformHost", () => {
  it.each([
    ["que.qubickle.com", true],
    ["www.que.qubickle.com", true],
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
    ["que.qubickle.com.evil.example", false],
    ["evil-que.qubickle.com.evil.example", false],
    ["notque.qubickle.com.evil.example", false],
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

  it("the home route resolves the request host in a loader (SSR renders the platform branch)", () => {
    // Phase C follow-up (perf): the server read window.location.host as ""
    // and always took the tenant branch — an empty SSR shell plus React
    // #419 on every platform visit. The loader resolves the host from the
    // request so SSR and the client decide the same branch.
    const source = readFileSync(join(process.cwd(), "src", "routes", "index.tsx"), "utf8");
    expect(source).toContain("loader: async");
    expect(source).toContain("getRequestOrigin");
    expect(source).toContain("new URL(origin).host");
    expect(source).toContain("Route.useLoaderData()");
    expect(source).not.toContain('? window.location.host : ""');
  });

  it("the tenant branch is lazy — its CMS/markdown weight is not in the platform home's static graph", () => {
    // Phase C follow-up (perf): the tenant branch pulls in the CMS block
    // renderer + markdown (~353 kB), which was preloaded on every platform
    // home visit even though that branch never renders there.
    const source = readFileSync(join(process.cwd(), "src", "routes", "index.tsx"), "utf8");
    expect(source).toContain("lazy(() =>");
    expect(source).toContain('import("@/components/tenant-host-render")');
    expect(source).not.toContain(
      'import { TenantHomeInline } from "@/components/tenant-host-render"',
    );
  });
});
