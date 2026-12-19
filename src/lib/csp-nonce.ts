/**
 * Per-request CSP nonce bridge (audit fix 2026-12-19).
 *
 * src/start.ts (server-only) generates the nonce, stores it in an
 * AsyncLocalStorage, and publishes that storage on globalThis under this
 * key. src/router.tsx (isomorphic — it is in the client bundle) reads the
 * current nonce through getCspNonce() and passes it as
 * router.options.ssr.nonce, which is TanStack Router's native propagation:
 * <Scripts/>, <HeadContent/>, and <ScriptOnce/> stamp it on the framework-
 * emitted script/style tags only.
 *
 * This replaces the previous blanket regex rewrite that injected the nonce
 * into EVERY <script>/<style> tag in the rendered HTML — which blessed any
 * stored/reflected script tag that reached the page and nullified the CSP.
 *
 * No node:async_hooks import lives here so the client bundle stays clean;
 * on the client getCspNonce() simply returns undefined.
 */

const GLOBAL_KEY = "__queCspNonceStorage";

type NonceStorage = { getStore: () => string | undefined };

export function publishCspNonceStorage(storage: NonceStorage): void {
  (globalThis as Record<string, unknown>)[GLOBAL_KEY] = storage;
}

export function getCspNonce(): string | undefined {
  if (typeof window !== "undefined") return undefined;
  const storage = (globalThis as Record<string, unknown>)[GLOBAL_KEY] as NonceStorage | undefined;
  try {
    return storage?.getStore();
  } catch {
    return undefined;
  }
}
