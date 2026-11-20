/**
 * Hosts that serve the QUE marketing home at `/`.
 *
 * Any other host is treated as a tenant custom domain and renders that
 * tenant's home inline. staging.qubickle.com is the platform staging host,
 * not a tenant domain: without it, `/` on staging rendered TenantHomeInline
 * with no slug, whose getTenantPage call fails zod validation (slug is
 * required) and trips the root error boundary ("This page didn't load").
 */
export function isPlatformHost(host: string): boolean {
  return (
    host.includes("que.qubickle.com") ||
    host.includes("staging.qubickle.com") ||
    host.includes("localhost:") ||
    host.includes("127.0.0.1:")
  );
}
