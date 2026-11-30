import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

export class OutboundUrlPolicyError extends Error {
  readonly code:
    | "invalid_url"
    | "unsupported_scheme"
    | "credentials_in_url"
    | "private_address"
    | "unresolved_host"
    | "unsupported_port"
    | "redirect_not_allowed"
    | "timeout"
    | "response_too_large";

  constructor(
    message: string,
    code:
      | "invalid_url"
      | "unsupported_scheme"
      | "credentials_in_url"
      | "private_address"
      | "unresolved_host"
      | "unsupported_port"
      | "redirect_not_allowed"
      | "timeout"
      | "response_too_large",
  ) {
    super(message);
    this.name = "OutboundUrlPolicyError";
    this.code = code;
  }
}

export type SafeOutboundUrl = {
  url: URL;
  signal: AbortSignal;
};

function envFlag(name: string): boolean {
  return process.env[name] === "1" || process.env[name]?.toLowerCase() === "true";
}

function isPrivateIpv4(address: string): boolean {
  const octets = address.split(".").map(Number);
  if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = octets;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168)) ||
    (a === 198 && b >= 18 && b <= 19) ||
    a >= 224
  );
}

function isPrivateIpv6(address: string): boolean {
  const normalized = address.toLowerCase().split("%", 1)[0];
  if (normalized === "::" || normalized === "::1") return true;
  if (
    normalized.startsWith("fe8") ||
    normalized.startsWith("fe9") ||
    normalized.startsWith("fea") ||
    normalized.startsWith("feb")
  )
    return true;
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
  if (normalized.startsWith("ff")) return true;
  // IPv4-mapped IPv6 addresses must be checked as IPv4.
  const mapped = normalized.match(/^(?:0{1,4}:){5,6}(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIpv4(mapped[1]);
  // URL parsers normalize mapped addresses to compressed hex
  // (::ffff:10.0.0.1 becomes ::ffff:a00:1), which the dotted form above
  // never matches — decode the two hex groups and check as IPv4.
  // (WS30: without this, private mapped addresses passed the policy.)
  const hexMapped = normalized.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hexMapped) {
    const hi = parseInt(hexMapped[1], 16);
    const lo = parseInt(hexMapped[2], 16);
    return isPrivateIpv4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  return false;
}

function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return isPrivateIpv4(address);
  if (version === 6) return isPrivateIpv6(address);
  return true;
}

function allowedProtocols(): Set<string> {
  const protocols = new Set(["https:"]);
  if (envFlag("ALLOW_INSECURE_CALENDAR_HTTP")) protocols.add("http:");
  return protocols;
}

function permittedPort(url: URL): boolean {
  if (!url.port) return true;
  return url.protocol === "https:" ? url.port === "443" : url.port === "80";
}

export async function validateOutboundUrl(
  raw: string,
  purpose: "calendar" | "healthcheck" | "webhook",
): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw.replace(/^webcal:/i, "https:"));
  } catch {
    throw new OutboundUrlPolicyError(`${purpose} URL is invalid`, "invalid_url");
  }

  if (!allowedProtocols().has(url.protocol)) {
    throw new OutboundUrlPolicyError(`${purpose} URL scheme is not allowed`, "unsupported_scheme");
  }
  if (url.username || url.password) {
    throw new OutboundUrlPolicyError(
      `${purpose} URL must not contain inline credentials`,
      "credentials_in_url",
    );
  }
  if (!permittedPort(url)) {
    throw new OutboundUrlPolicyError(`${purpose} URL port is not allowed`, "unsupported_port");
  }

  const hostname = url.hostname.replace(/^\[/, "").replace(/\]$/, "");
  const literalVersion = isIP(hostname);
  const addresses = literalVersion
    ? [hostname]
    : await lookup(url.hostname, { all: true, verbatim: true })
        .then((rows) => rows.map((row) => row.address))
        .catch(() => []);
  if (addresses.length === 0) {
    throw new OutboundUrlPolicyError(`${purpose} hostname did not resolve`, "unresolved_host");
  }
  if (addresses.some(isPrivateAddress)) {
    throw new OutboundUrlPolicyError(
      `${purpose} hostname resolves to a private or reserved address`,
      "private_address",
    );
  }

  return url;
}

export function createTimeoutSignal(timeoutMs = DEFAULT_TIMEOUT_MS): AbortSignal {
  return AbortSignal.timeout(Math.max(1_000, Math.min(timeoutMs, 60_000)));
}

export function assertNoRedirect(response: Response, purpose: string): void {
  if (response.status >= 300 && response.status < 400) {
    throw new OutboundUrlPolicyError(
      `${purpose} redirects are not allowed`,
      "redirect_not_allowed",
    );
  }
}

export async function readResponseTextBounded(
  response: Response,
  purpose: string,
  maxBytes = DEFAULT_MAX_RESPONSE_BYTES,
): Promise<string> {
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > maxBytes) {
    throw new OutboundUrlPolicyError(
      `${purpose} response exceeds size limit`,
      "response_too_large",
    );
  }
  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      total += next.value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new OutboundUrlPolicyError(
          `${purpose} response exceeds size limit`,
          "response_too_large",
        );
      }
      chunks.push(next.value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

export function publicOutboundError(error: unknown): Error {
  if (error instanceof OutboundUrlPolicyError) {
    return new Error(`Outbound integration request rejected (${error.code})`);
  }
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return new Error("Outbound integration request timed out");
  }
  return new Error("Outbound integration request failed");
}
