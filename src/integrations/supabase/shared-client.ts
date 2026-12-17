/**
 * Shared Supabase client module (TODO 1.3).
 *
 * This is the single place in src/ that reads Supabase configuration and
 * constructs Supabase clients. Every other module obtains a client from
 * here (or from the lazy singletons in client.ts / client.server.ts, which
 * delegate here) — no other file calls createClient or reads the Supabase
 * URL/key environment variables for client construction.
 *
 * Factories (all return fresh clients unless noted):
 * - createPublicClient: anonymous server client, publishable key, no
 *   session. The default for public reads/writes and server functions
 *   that act without a user.
 * - createServiceClient: service-role client, bypasses RLS. Server-only,
 *   trusted operations only. The key is never inferred or fallen back.
 * - createUserClient: publishable-key client acting as one user, via a
 *   Bearer token in the Authorization header. Used by the auth
 *   middlewares; the token is validated by the caller, not here.
 * - createBrowserClient: session-persistent browser client. Used only by
 *   the lazy `supabase` singleton in client.ts.
 *
 * Configuration precedence (server): SUPABASE_URL, falling back to the
 * browser-public VITE_SUPABASE_URL for deployments that supply only the
 * VITE_* pair; publishable key likewise. The service-role key has no
 * fallback. The browser resolver keeps client.ts's exact precedence,
 * including import.meta.env first.
 *
 * Server factories return a FRESH client per call, matching what the
 * migrated call sites did before: no session state is ever shared
 * between requests. The sb_ fetch wrapper (opaque new-scheme keys are
 * not bearer JWTs) is the same normalization the four previous copies
 * performed; with legacy JWT keys it behaves exactly like the default.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./types";

export type SupabaseDatabaseClient = SupabaseClient<Database>;

export interface SupabaseConnectionConfig {
  url: string;
  key: string;
}

const NO_SESSION_AUTH = {
  storage: undefined,
  persistSession: false,
  autoRefreshToken: false,
};

export function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

export const SUPABASE_FETCH_TIMEOUT_MS = 60_000;

export function createSupabaseFetch(
  supabaseKey: string,
  timeoutMs: number = SUPABASE_FETCH_TIMEOUT_MS,
): typeof fetch {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );

    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }

    // New Supabase API keys are opaque strings, not bearer JWTs.
    if (
      isNewSupabaseApiKey(supabaseKey) &&
      headers.get("Authorization") === `Bearer ${supabaseKey}`
    ) {
      headers.delete("Authorization");
    }

    headers.set("apikey", supabaseKey);
    // Bound every transport call: combine the caller's signal (React Query /
    // server-fn cancellation) with a hard timeout so a starved backend can
    // never hang a request forever. AbortSignal.any/timeout are available in
    // every supported browser and Node runtime; fall back to the caller's
    // signal alone if they are not.
    const callerSignal =
      init?.signal ??
      (typeof Request !== "undefined" && input instanceof Request ? input.signal : undefined);
    let signal: AbortSignal | undefined = callerSignal ?? undefined;
    if (typeof AbortSignal !== "undefined" && "timeout" in AbortSignal) {
      const timeoutSignal = AbortSignal.timeout(timeoutMs);
      signal =
        callerSignal && "any" in AbortSignal
          ? AbortSignal.any([callerSignal, timeoutSignal])
          : timeoutSignal;
    }
    return fetch(input, { ...init, headers, signal });
  };
}

function resolveServerUrl(): string | undefined {
  return process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
}

export function resolvePublishableConfig(): SupabaseConnectionConfig | null {
  const url = resolveServerUrl();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}

export function resolveServiceRoleConfig(): SupabaseConnectionConfig | null {
  const url = resolveServerUrl();
  // Never infer or fall back a service-role credential.
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url, key } : null;
}

function missingConfigError(missing: string[]): Error {
  return new Error(`Missing Supabase environment variable(s): ${missing.join(", ")}.`);
}

export function requirePublishableConfig(): SupabaseConnectionConfig {
  const config = resolvePublishableConfig();
  if (config) return config;
  const missing = [
    ...(!resolveServerUrl() ? ["SUPABASE_URL"] : []),
    ...(!process.env.SUPABASE_PUBLISHABLE_KEY && !process.env.VITE_SUPABASE_PUBLISHABLE_KEY
      ? ["SUPABASE_PUBLISHABLE_KEY"]
      : []),
  ];
  throw missingConfigError(missing);
}

export function requireServiceRoleConfig(): SupabaseConnectionConfig {
  const config = resolveServiceRoleConfig();
  if (config) return config;
  const missing = [
    ...(!resolveServerUrl() ? ["SUPABASE_URL"] : []),
    ...(!process.env.SUPABASE_SERVICE_ROLE_KEY ? ["SUPABASE_SERVICE_ROLE_KEY"] : []),
  ];
  throw missingConfigError(missing);
}

function resolveBrowserParts(): { url: string | undefined; key: string | undefined } {
  // Exact precedence client.ts used: import.meta.env first (Vite build-time
  // replacement), then process.env for SSR. Short-circuit order matters:
  // process.env may not exist in a browser bundle.
  const url =
    import.meta.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  return { url, key };
}

export function resolveBrowserConfig(): SupabaseConnectionConfig | null {
  const { url, key } = resolveBrowserParts();
  return url && key ? { url, key } : null;
}

export function createPublicClient(
  config: SupabaseConnectionConfig = requirePublishableConfig(),
): SupabaseDatabaseClient {
  return createClient<Database>(config.url, config.key, {
    global: {
      fetch: createSupabaseFetch(config.key),
    },
    auth: NO_SESSION_AUTH,
  });
}

export function createServiceClient(
  config: SupabaseConnectionConfig = requireServiceRoleConfig(),
): SupabaseDatabaseClient {
  return createClient<Database>(config.url, config.key, {
    global: {
      fetch: createSupabaseFetch(config.key),
    },
    auth: NO_SESSION_AUTH,
  });
}

export function createUserClient(
  token?: string,
  config: SupabaseConnectionConfig = requirePublishableConfig(),
): SupabaseDatabaseClient {
  const options: Parameters<typeof createClient<Database>>[2] = {
    global: {
      fetch: createSupabaseFetch(config.key),
    },
    auth: NO_SESSION_AUTH,
  };

  if (token) {
    options.global!.headers = { Authorization: `Bearer ${token}` };
  }

  return createClient<Database>(config.url, config.key, options);
}

// GoTrue can complete URL recovery before the route component mounts.
// Keep the callback's presentation state in memory for this document.
let recoveryCallbackReady = false;
const recoveryListeners = new Set<(ready: boolean) => void>();

export function subscribeToRecoveryCallback(listener: (ready: boolean) => void) {
  recoveryListeners.add(listener);
  listener(recoveryCallbackReady);
  return () => {
    recoveryListeners.delete(listener);
  };
}

export function createBrowserClient(
  config: SupabaseConnectionConfig | null = resolveBrowserConfig(),
): SupabaseDatabaseClient {
  if (!config) {
    const { url, key } = resolveBrowserParts();
    const missing = [
      ...(!url ? ["SUPABASE_URL"] : []),
      ...(!key ? ["SUPABASE_PUBLISHABLE_KEY"] : []),
    ];
    throw missingConfigError(missing);
  }

  const client = createClient<Database>(config.url, config.key, {
    global: {
      fetch: createSupabaseFetch(config.key),
    },
    auth: {
      storage: typeof window !== "undefined" ? localStorage : undefined,
      persistSession: true,
      autoRefreshToken: true,
    },
  });
  if (typeof window !== "undefined" && window.location.pathname === "/reset-password") {
    client.auth.onAuthStateChange((event) => {
      if (event !== "PASSWORD_RECOVERY" && event !== "SIGNED_OUT") return;
      recoveryCallbackReady = event === "PASSWORD_RECOVERY";
      recoveryListeners.forEach((listener) => listener(recoveryCallbackReady));
    });
  }
  return client;
}
