import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, getRequestHost } from "@tanstack/react-start/server";

/**
 * Returns the absolute origin (https://host) of the current request.
 * Used for per-tenant absolute canonical and og:* tags so social
 * crawlers and search engines see the host the visitor actually used
 * (custom domain, subdomain, or platform).
 */
export const getRequestOrigin = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const proto = getRequestHeader("x-forwarded-proto") ?? "https";
    const host = getRequestHost();
    if (!host) return "";
    return `${proto}://${host}`;
  } catch {
    return "";
  }
});
