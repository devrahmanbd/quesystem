export type DomainSearchResult = {
  domain: string;
  available: boolean;
  priceCents: number | null;
  currency: string;
};

export type DnsRecord = {
  type: "A" | "AAAA" | "CNAME" | "TXT" | "MX";
  name: string;
  value: string;
  ttl?: number;
};

export interface RegistrarAdapter {
  readonly name: string;
  readonly enabled: boolean;
  search(query: string, tlds?: string[]): Promise<DomainSearchResult[]>;
  register(domain: string, years?: number): Promise<{ ok: boolean; error?: string }>;
  renew(domain: string, years?: number): Promise<{ ok: boolean; error?: string }>;
  setRecords(domain: string, records: DnsRecord[]): Promise<{ ok: boolean; error?: string }>;
}
