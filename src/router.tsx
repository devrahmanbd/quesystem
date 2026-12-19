import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { NotFoundComponent } from "@/components/not-found";
import { getCspNonce } from "@/lib/csp-nonce";

// Browser-singleton QueryClient: stable across HMR/navigation so caches
// aren't blown away. On the server we still create a fresh client per
// request to avoid cross-request data leaks (SSR safety).
let browserQueryClient: QueryClient | undefined;
// Reliability defaults: one bounded retry with backoff for reads (mutations
// never auto-retry), a sane stale window so navigation/focus does not refetch
// every surface against a slow backend, and no refetch-on-focus storm.
// Individual queries may still tighten or loosen these explicitly.
export function createWorkspaceQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        retryDelay: (attempt) => Math.min(500 * 2 ** attempt, 4000),
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
      },
      mutations: { retry: 0 },
    },
  });
}
function getQueryClient(): QueryClient {
  if (typeof window === "undefined") return createWorkspaceQueryClient();
  if (!browserQueryClient) browserQueryClient = createWorkspaceQueryClient();
  return browserQueryClient;
}

export const getRouter = () => {
  const queryClient = getQueryClient();

  /*
   * Phase 7.1 intent prefetching: the router loads likely next routes when
   * the user's pointer hovers or navigates toward them, never on a blanket
   * burst. `defaultPreload: "intent"` makes every link preflight only on
   * intent; the allowed-next-route set is governed by
   * INTENT_PREFETCH_ALLOWED_ROUTES in `src/lib/perceived-speed.ts` and the
   * static audit fails the build on admin/analytics/integrations paths
   * entering prefetch hints.
   */
  const router = createRouter({
    routeTree,
    // CSP nonce for framework-emitted script/style tags (server only;
    // undefined on the client). See src/lib/csp-nonce.ts.
    ssr: { nonce: getCspNonce() },
    context: { queryClient },
    scrollRestoration: true,
    trailingSlash: "never",
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    // Phase C: show the pending skeleton immediately on navigation instead
    // of holding the previous page at the new URL. The dashboard layout's
    // DashboardPending is the skeleton; routes without a pending component
    // keep the previous behaviour.
    defaultPendingMs: 0,
    // Global not-found parity with SSR: the root route's
    // notFoundComponent is what the server renders for an unmatched
    // path; without this the client hydrates with the built-in plain
    // "Not Found" paragraph instead (hydration error #418).
    defaultNotFoundComponent: NotFoundComponent,
  });

  return router;
};
