// Server-side context + classification for browser error reports
// (reportClientError in src/lib/observability.functions.ts).
//
// Until now every platform_errors row written by the client path carried
// context = NULL, and 317 of staging's 318 rows were the React hydration
// family — a genuinely new client failure would arrive indistinguishable
// from known noise. The client payload is fixed (message, stack, url,
// level — no context, no user agent), so everything here is derived from
// what the server legitimately has: the reported message/stack, the
// reported route, and the request's User-Agent header.
//
// The context written is:
//   { ...clientContext, kind, route, uaClass }
// Client-supplied context keys are preserved, but `kind`, `route`, and
// `uaClass` are server-authoritative and always overwritten.

export type ClientErrorKind = "hydration" | "other";

// The hydration family as it actually appears in platform_errors:
// production React throws minified error codes (#418 text mismatch,
// #419 hydration failure, #422 hydration mismatch, #520 hydration error);
// development builds and message text use the phrases below.
const HYDRATION_PATTERNS: ReadonlyArray<RegExp> = [
  /Minified React error #(418|419|422|520)\b/,
  /hydrat/i,
  /Text content does not match/i,
  /did not match what was rendered on the server/i,
  /tree hydrated/i,
];

export function classifyClientError(
  message: string,
  stack?: string | null,
): ClientErrorKind {
  for (const pattern of HYDRATION_PATTERNS) {
    if (pattern.test(message)) return "hydration";
    if (stack != null && pattern.test(stack)) return "hydration";
  }
  return "other";
}

export type UserAgentClass = "bot" | "mobile" | "desktop" | "unknown";

const BOT_PATTERN =
  /bot|crawler|spider|crawling|slurp|mediapartners|curl|wget|python-requests|headless/i;
const MOBILE_PATTERN = /Mobi|Android|iPhone|iPad|iPod/i;

export function classifyUserAgent(
  userAgent?: string | null,
): UserAgentClass {
  if (userAgent == null || userAgent.trim() === "") return "unknown";
  if (BOT_PATTERN.test(userAgent)) return "bot";
  if (MOBILE_PATTERN.test(userAgent)) return "mobile";
  return "desktop";
}

export function buildClientErrorContext(input: {
  message: string;
  stack?: string | null;
  url?: string | null;
  userAgent?: string | null;
  clientContext?: Record<string, unknown> | null;
}): Record<string, any> {
  return {
    ...(input.clientContext ?? {}),
    kind: classifyClientError(input.message, input.stack),
    route: input.url ?? null,
    uaClass: classifyUserAgent(input.userAgent),
  };
}
