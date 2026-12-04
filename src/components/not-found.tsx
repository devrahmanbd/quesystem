import { Link } from "@tanstack/react-router";

/**
 * The app's 404 surface. Registered BOTH as the root route's
 * notFoundComponent (what SSR renders) and as the router's
 * defaultNotFoundComponent (what the client renders for a global
 * not-found). Without the second registration the client hydrated a
 * hard 404 load with TanStack's built-in plain "Not Found" paragraph
 * while SSR had rendered this component — React hydration error #418
 * and a visible downgrade of the 404 page after hydration
 * (muse-frontend, 2026-12-02).
 */
export function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">404</p>
        <h1 className="mt-4 font-display text-4xl text-foreground">Page not found</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Back home
        </Link>
      </div>
    </div>
  );
}
