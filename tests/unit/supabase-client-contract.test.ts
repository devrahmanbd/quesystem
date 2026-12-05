/**
 * TODO 1.3: one shared Supabase client module. These tests pin the
 * consolidation structurally (no second createClient site, no second
 * fetch/config copy) and behaviourally (factories resolve config, fail
 * closed when it is missing, and send the right headers). No network:
 * fetch is stubbed and env is stubbed per test.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createBrowserClient,
  createPublicClient,
  createServiceClient,
  createSupabaseFetch,
  createUserClient,
  isNewSupabaseApiKey,
  resolvePublishableConfig,
  resolveServiceRoleConfig,
} from "../../src/integrations/supabase/shared-client";

const root = resolve(__dirname, "../..");
const srcRoot = resolve(root, "src");

function walkTs(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (entry === "node_modules") continue;
    if (statSync(path).isDirectory()) walkTs(path, out);
    else if (/\.tsx?$/.test(entry)) out.push(path);
  }
  return out;
}

describe("shared client module: single construction site", () => {
  it("keeps every Supabase createClient call inside shared-client.ts", () => {
    const offenders: string[] = [];
    for (const file of walkTs(srcRoot)) {
      const source = readFileSync(file, "utf8");
      const importsSupabaseJs = source.includes("@supabase/supabase-js");
      const callsCreateClient = /createClient\s*(<[^>]*>)?\s*\(/.test(source);
      if (importsSupabaseJs && callsCreateClient && !file.endsWith("shared-client.ts")) {
        offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("has exactly four factories constructing clients in shared-client.ts", () => {
    const source = readFileSync(resolve(srcRoot, "integrations/supabase/shared-client.ts"), "utf8");
    const calls = source.match(/createClient<Database>\(/g) ?? [];
    expect(calls).toHaveLength(4);
    for (const factory of [
      "createPublicClient",
      "createServiceClient",
      "createUserClient",
      "createBrowserClient",
    ]) {
      expect(source).toContain(`export function ${factory}`);
    }
  });

  it("keeps the sb_ fetch normalization and key check in one copy", () => {
    let fetchDefs = 0;
    let keyCheckDefs = 0;
    for (const file of walkTs(srcRoot)) {
      const source = readFileSync(file, "utf8");
      if (/function createSupabaseFetch/.test(source)) fetchDefs++;
      if (/function isNewSupabaseApiKey/.test(source)) keyCheckDefs++;
    }
    expect(fetchDefs).toBe(1);
    expect(keyCheckDefs).toBe(1);
  });

  it("keeps the four previous modules delegating, not constructing", () => {
    for (const rel of [
      "integrations/supabase/client.ts",
      "integrations/supabase/client.server.ts",
      "integrations/supabase/auth-middleware.ts",
      "lib/optional-auth-middleware.ts",
    ]) {
      const source = readFileSync(resolve(srcRoot, rel), "utf8");
      expect(source).not.toMatch(/createClient\s*(<[^>]*>)?\s*\(/);
      expect(source).toContain("shared-client");
    }
  });

  it("reads the service-role key from the environment in one place only", () => {
    const readers: string[] = [];
    for (const file of walkTs(srcRoot)) {
      if (readFileSync(file, "utf8").includes("process.env.SUPABASE_SERVICE_ROLE_KEY")) {
        readers.push(file);
      }
    }
    expect(readers).toEqual([resolve(srcRoot, "integrations/supabase/shared-client.ts")]);
  });
});

describe("shared client factories: config and headers", () => {
  const realFetch = globalThis.fetch;

  afterEach(() => {
    vi.unstubAllEnvs();
    globalThis.fetch = realFetch;
    vi.restoreAllMocks();
  });

  function stubFetchCapturing(headersSeen: Headers[]) {
    globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
      headersSeen.push(new Headers(init?.headers));
      return new Response("[]", { headers: { "Content-Type": "application/json" } });
    };
  }

  it("resolves publishable config from the server env names, preferring SUPABASE_*", () => {
    vi.stubEnv("SUPABASE_URL", "https://primary.example.co");
    vi.stubEnv("VITE_SUPABASE_URL", "https://fallback.example.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "pk-primary");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "pk-fallback");
    expect(resolvePublishableConfig()).toEqual({
      url: "https://primary.example.co",
      key: "pk-primary",
    });
  });

  it("falls back to the VITE_* pair for the publishable config when server names are absent", () => {
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "");
    vi.stubEnv("VITE_SUPABASE_URL", "https://vite.example.co");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "pk-vite");
    expect(resolvePublishableConfig()).toEqual({ url: "https://vite.example.co", key: "pk-vite" });
  });

  it("never falls back the service-role key and returns null when config is missing", () => {
    vi.stubEnv("SUPABASE_URL", "https://primary.example.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "pk-vite");
    expect(resolveServiceRoleConfig()).toBeNull();
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("VITE_SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "");
    expect(resolvePublishableConfig()).toBeNull();
  });

  it("fails closed naming the missing variable", () => {
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("VITE_SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "pk-present");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "");
    expect(() => createPublicClient()).toThrow("SUPABASE_URL");
    vi.stubEnv("SUPABASE_URL", "https://primary.example.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(() => createServiceClient()).toThrow("SUPABASE_SERVICE_ROLE_KEY");
  });

  it("builds clients against the resolved URL and key", () => {
    vi.stubEnv("SUPABASE_URL", "https://primary.example.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "pk-primary");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sk-service");
    const pub = createPublicClient();
    expect(pub.supabaseUrl).toBe("https://primary.example.co");
    expect(pub.supabaseKey).toBe("pk-primary");
    const svc = createServiceClient();
    expect(svc.supabaseKey).toBe("sk-service");
    const browser = createBrowserClient({ url: "https://browser.example.co", key: "pk-browser" });
    expect(browser.supabaseUrl).toBe("https://browser.example.co");
    expect(browser.supabaseKey).toBe("pk-browser");
  });

  it("sends apikey plus the publishable bearer for the public client", async () => {
    vi.stubEnv("SUPABASE_URL", "https://primary.example.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "pk-primary");
    const seen: Headers[] = [];
    stubFetchCapturing(seen);
    await createPublicClient().from("plans").select("id").limit(1);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen[0].get("apikey")).toBe("pk-primary");
    expect(seen[0].get("Authorization")).toBe("Bearer pk-primary");
  });

  it("sends the user bearer token for the user client", async () => {
    vi.stubEnv("SUPABASE_URL", "https://primary.example.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "pk-primary");
    const seen: Headers[] = [];
    stubFetchCapturing(seen);
    await createUserClient("user-jwt-token").from("plans").select("id").limit(1);
    expect(seen[0].get("apikey")).toBe("pk-primary");
    expect(seen[0].get("Authorization")).toBe("Bearer user-jwt-token");
  });

  it("strips the bogus bearer for opaque sb_ keys while keeping apikey", async () => {
    expect(isNewSupabaseApiKey("sb_publishable_abc")).toBe(true);
    expect(isNewSupabaseApiKey("sb_secret_abc")).toBe(true);
    expect(isNewSupabaseApiKey("eyJhbGciOi")).toBe(false);
    const seen: Headers[] = [];
    globalThis.fetch = async (_input: string | URL | Request, init?: RequestInit) => {
      seen.push(new Headers(init?.headers));
      return new Response("{}");
    };
    const wrapped = createSupabaseFetch("sb_publishable_abc");
    await wrapped("https://primary.example.co/rest/v1/plans", {
      headers: { Authorization: "Bearer sb_publishable_abc" },
    });
    expect(seen[0].get("apikey")).toBe("sb_publishable_abc");
    expect(seen[0].get("Authorization")).toBeNull();
  });
});
