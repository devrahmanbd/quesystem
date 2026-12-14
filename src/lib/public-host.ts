/**
 * Hosts that serve the QUE marketing home at `/`.
 *
 * Any other host is treated as a tenant custom domain and renders that
 * tenant's home inline. Staging was torn down 2026-12-05, so the former
 * staging.qubickle.com carve-out was removed: without a carve-out, `/` on
 * a staging host would render TenantHomeInline with no slug, whose
 * getTenantPage call fails zod validation (slug is required) and trips the
 * root error boundary ("This page didn't load"). If a staging host is ever
 * rebuilt, it needs a carve-out here again.
 */
export function isPlatformHost(host: string): boolean {
  const hostname = host
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, "")
    .replace(/^\[(.*)\]$/, "$1");
  return (
    hostname === "que.qubickle.com" ||
    hostname.endsWith(".que.qubickle.com") ||
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1"
  );
}
