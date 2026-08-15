import type { DnsRecord, DomainSearchResult, RegistrarAdapter } from "./types";

// Namecheap driver. Their API is XML over GET; we parse the few fields we need
// with regex rather than pulling a DOM parser into the Worker bundle.
function cfg() {
  const apiUser = process.env.NAMECHEAP_API_USER;
  const apiKey = process.env.NAMECHEAP_API_KEY;
  const clientIp = process.env.NAMECHEAP_CLIENT_IP;
  if (!apiUser || !apiKey || !clientIp) return null;
  const sandbox = process.env.NAMECHEAP_SANDBOX === "1";
  return {
    apiUser,
    apiKey,
    clientIp,
    userName: process.env.NAMECHEAP_USERNAME ?? apiUser,
    base: sandbox
      ? "https://api.sandbox.namecheap.com/xml.response"
      : "https://api.namecheap.com/xml.response",
  };
}

async function call(command: string, params: Record<string, string>): Promise<string> {
  const c = cfg();
  if (!c) throw new Error("Namecheap not configured");
  const qs = new URLSearchParams({
    ApiUser: c.apiUser,
    ApiKey: c.apiKey,
    UserName: c.userName,
    ClientIp: c.clientIp,
    Command: command,
    ...params,
  });
  const res = await fetch(`${c.base}?${qs.toString()}`);
  const xml = await res.text();
  if (!res.ok) throw new Error(`namecheap ${command} ${res.status}`);
  const err = /<Error[^>]*>([^<]+)<\/Error>/.exec(xml);
  if (err) throw new Error(err[1]);
  return xml;
}

export const namecheapRegistrar: RegistrarAdapter = {
  name: "namecheap",
  get enabled() {
    return cfg() !== null;
  },
  async search(query: string, tlds = ["com", "net", "io", "co"]) {
    const domains = query.includes(".") ? [query] : tlds.map((t) => `${query}.${t}`);
    const xml = await call("namecheap.domains.check", { DomainList: domains.join(",") });
    const out: DomainSearchResult[] = [];
    const re = /<DomainCheckResult\s+Domain="([^"]+)"\s+Available="([^"]+)"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(xml))) {
      out.push({
        domain: m[1],
        available: m[2].toLowerCase() === "true",
        priceCents: null,
        currency: "USD",
      });
    }
    return out;
  },
  async register(domain: string, years = 1) {
    const [sld, ...rest] = domain.split(".");
    try {
      await call("namecheap.domains.create", {
        DomainName: domain,
        Years: String(years),
        SLD: sld,
        TLD: rest.join("."),
      });
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  },
  async renew(domain: string, years = 1) {
    try {
      await call("namecheap.domains.renew", { DomainName: domain, Years: String(years) });
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  },
  async setRecords(domain: string, records: DnsRecord[]) {
    const [sld, ...rest] = domain.split(".");
    const params: Record<string, string> = { SLD: sld, TLD: rest.join(".") };
    records.forEach((r, i) => {
      const n = i + 1;
      params[`HostName${n}`] = r.name || "@";
      params[`RecordType${n}`] = r.type;
      params[`Address${n}`] = r.value;
      params[`TTL${n}`] = String(r.ttl ?? 300);
    });
    try {
      await call("namecheap.domains.dns.setHosts", params);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  },
};
