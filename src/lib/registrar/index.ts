import { namecheapRegistrar } from "./namecheap";
import { nullRegistrar } from "./null-registrar";
import type { RegistrarAdapter } from "./types";

export type { RegistrarAdapter, DnsRecord, DomainSearchResult } from "./types";

/** Resolve the configured registrar driver at call time. */
export function getRegistrar(): RegistrarAdapter {
  const provider = (process.env.REGISTRAR_PROVIDER ?? "").toLowerCase();
  if (provider === "namecheap" && namecheapRegistrar.enabled) return namecheapRegistrar;
  return nullRegistrar;
}
