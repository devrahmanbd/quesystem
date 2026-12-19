import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NotFoundComponent } from "@/components/not-found";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Toaster } from "sonner";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { activateDeferredStylesheets, observeDeferredStylesheets } from "@/lib/deferred-stylesheet";
import { supabase } from "@/integrations/supabase/client";
import { ErrorTracker } from "@/components/error-tracker";
import { CookieConsent } from "@/components/cookie-consent";
// Phase 3.4: the root head block is governed by the public-seo contract.
// Preloads are the closed first-viewport set (logo + first-viewport fonts);
// structured data is generated from the brand source of truth, never
// hand-typed JSON.
import {
  BRAND_DESCRIPTION,
  buildOrganizationJsonLd,
  buildSoftwareApplicationJsonLd,
  computePreloadLinks,
  resolveCanonicalBase,
} from "@/lib/public-seo";

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
    // Handled boundary errors are exactly what a customer sees and
    // cannot describe — beacon them to platform_errors/GlitchTip too.
    void import("@/lib/sentry-init").then(({ captureClientError }) =>
      captureClientError(error, { boundary: "tanstack_root_error_component" }),
    );
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-2xl text-foreground">This page didn't load</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong. Try again or head home.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Try again
          </button>
          <Link to="/" className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-accent">
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: async () => {
    const { getSiteSettings } = await import("@/lib/site-settings.public.functions");
    return getSiteSettings();
  },
  head: ({ loaderData }) => {
    const gtmId = loaderData?.gtmId;
    // Canonical base: environment wins (stable production canonicals);
    // request host is the fallback for preview deployments. If neither
    // exists we render without a canonical rather than invent a host.
    let canonicalBase = "";
    try {
      canonicalBase = resolveCanonicalBase().url;
    } catch {
      canonicalBase = "";
    }
    // Client-side head re-runs during hydration and would otherwise append a
    // second, degraded copy of every structured-data block (empty baseUrl
    // yields relative logo/URL values). Emit JSON-LD only in SSR with a real
    // base, matching what TanStack Start already rendered into the HTML.
    const ssr = typeof window === "undefined";
    const scripts: Array<Record<string, unknown>> = [];
    if (ssr && canonicalBase) {
      scripts.push({
        type: "application/ld+json",
        children: JSON.stringify(
          buildOrganizationJsonLd({ baseUrl: canonicalBase, tagline: BRAND_DESCRIPTION }),
        ),
      });
      scripts.push({
        type: "application/ld+json",
        children: JSON.stringify(
          buildSoftwareApplicationJsonLd({ baseUrl: canonicalBase, tagline: BRAND_DESCRIPTION }),
        ),
      });
    }
    if (gtmId) {
      scripts.unshift({
        children: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');`,
      });
    }
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { name: "theme-color", content: "#f7f5ef" },
        { title: "QUE — Appointment booking and management software" },
        {
          name: "description",
          content:
            "QUE lets customers book appointments online and gives salons, studios and clinics one workspace to manage services, staff availability and bookings.",
        },
        {
          property: "og:title",
          content: "QUE — Appointment booking and management software",
        },
        {
          property: "og:description",
          content:
            "QUE lets customers book appointments online and gives salons, studios and clinics one workspace to manage services, staff availability and bookings.",
        },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "QUE" },
        { property: "og:image", content: "https://que.qubickle.com/og-preview.jpg" },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        {
          property: "og:image:alt",
          content: "QUE — appointment booking software for salons, studios and clinics",
        },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:image", content: "https://que.qubickle.com/og-preview.jpg" },
      ],
      links: [
        {
          rel: "stylesheet",
          href: appCss,
          media: "print",
          fetchPriority: "high",
          "data-que-deferred-css": "true",
        },
        { rel: "icon", type: "image/svg+xml", sizes: "any", href: "/favicon.svg" },
        {
          rel: "icon",
          type: "image/png",
          sizes: "32x32",
          href: "/favicon-32.png",
          media: "(prefers-color-scheme: light)",
        },
        {
          rel: "icon",
          type: "image/png",
          sizes: "32x32",
          href: "/favicon-32-dark.png",
          media: "(prefers-color-scheme: dark)",
        },
        { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
        { rel: "manifest", href: "/site.webmanifest" },
        // Site-wide canonicals are intentionally NOT emitted here: every public
        // route declares its own absolute canonical in its route-level `head()`
        // (e.g. `solutions.$slug.tsx`, `platform.$slug.tsx`). A bare origin
        // here duplicates that link and points search engines at the root
        // domain instead of the actual route.
        ...computePreloadLinks(),
      ],
      scripts,
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const { gtmId } = Route.useLoaderData() ?? ({} as { gtmId?: string });
  // Phase C follow-up (perf): static boot skeleton. The SSR shell contains
  // no visible content — the skip link is visually hidden and every route
  // renders client-side (the authenticated subtree is `ssr: false`) — so
  // every first paint was blank white until the JS bundle finished
  // downloading, parsing and hydrating: ~19 s on a 150 ms-RTT link. This
  // skeleton paints with the HTML itself: it needs no JS and no stylesheet
  // (all styles are inline), renders identically on the server and on the
  // first client render so hydration matches. It is a loading state, never
  // fake content.
  //
  // Phase C follow-up 2 (hard reload): the skeleton was in the served HTML
  // but still never painted on a hard reload — measured throttled
  // (1.6 Mbps / 150 ms RTT, cache disabled): skeleton in the DOM at
  // ~220 ms, first paint at 13,380 ms, the 906 KB app stylesheet's
  // responseEnd at 13,247 ms. A render-blocking stylesheet in <head>
  // blocks ALL painting, inline styles included. The app stylesheet (and
  // every route stylesheet) is therefore deferred — `media="print"` so it
  // never blocks first paint, swapped to `media="all"` by
  // activateDeferredStylesheets once loaded — and the skeleton stays up
  // until the sheets are applied AND the router has resolved the first
  // navigation (loaders / auth for `ssr: false` routes), so it also covers
  // the window between hydration and the route chunk arriving. A 30 s
  // safety net lifts it regardless, so a hung loader or sheet can never
  // leave a permanent skeleton.
  const [booted, setBooted] = useState(false);
  const [cssReady, setCssReady] = useState(false);
  const routerStatus = useRouterState({ select: (s) => s.status });
  useEffect(() => {
    let cancelled = false;
    void activateDeferredStylesheets(document).then(() => {
      if (!cancelled) setCssReady(true);
    });
    const stopObserving = observeDeferredStylesheets(document);
    return () => {
      cancelled = true;
      stopObserving();
    };
  }, []);
  useEffect(() => {
    if (booted || !cssReady || routerStatus !== "idle") return;
    // Two frames: the resolved route (or its pending skeleton) has painted
    // before the boot skeleton lifts, so there is no blank frame between.
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setBooted(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [booted, cssReady, routerStatus]);
  useEffect(() => {
    const timer = window.setTimeout(() => setBooted(true), 30_000);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {/* Global skip link — every shell-bearing page renders the shared
            header, so one skip link in the root covers the whole public site.
            On focus it targets the page's content main landmark. */}
        <a
          href="#que-main-content"
          className="que-site-shell__skip"
          onClick={() => {
            const main = (document.getElementById("que-main-content") ??
              document.querySelector("main")) as HTMLElement | null;
            if (!main) return;
            if (!main.id) main.id = "que-main-content";
            main.tabIndex = -1;
            main.focus({ preventScroll: true });
          }}
        >
          Skip to content
        </a>
        {!booted && (
          <div
            data-que-boot
            aria-hidden="true"
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 60,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 24,
              background: "#f8f8f6",
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                fontSize: 28,
                fontWeight: 800,
                letterSpacing: "0.08em",
                color: "#17171a",
                fontFamily: "inherit",
              }}
            >
              QUE
            </div>
            <div
              style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "center" }}
            >
              <div
                style={{
                  width: 280,
                  maxWidth: "70vw",
                  height: 12,
                  borderRadius: 6,
                  background: "rgba(0,0,0,0.08)",
                }}
              />
              <div
                style={{
                  width: 200,
                  maxWidth: "50vw",
                  height: 12,
                  borderRadius: 6,
                  background: "rgba(0,0,0,0.06)",
                }}
              />
              <div
                style={{
                  width: 240,
                  maxWidth: "60vw",
                  height: 12,
                  borderRadius: 6,
                  background: "rgba(0,0,0,0.06)",
                }}
              />
            </div>
            <div style={{ fontSize: 13, color: "#66666d", fontFamily: "inherit" }}>Loading…</div>
          </div>
        )}
        <noscript>
          <div
            style={{
              padding: "2rem",
              textAlign: "center",
              fontFamily: "inherit",
              fontSize: 15,
              color: "#17171a",
              background: "#f8f8f6",
            }}
          >
            QUE needs JavaScript enabled to run.
          </div>
        </noscript>
        {gtmId && (
          <noscript>
            <iframe
              src={`https://www.googletagmanager.com/ns.html?id=${gtmId}`}
              height="0"
              width="0"
              style={{ display: "none", visibility: "hidden" }}
              title="gtm"
            />
          </noscript>
        )}
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    if (typeof window === "undefined") return;
    void import("@/lib/sentry-init").then(({ initSentry }) => initSentry());
  }, []);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => subscription.unsubscribe();
  }, [router, queryClient]);

  // Fire page_view on every client-side route change.
  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    void import("@/lib/analytics").then(({ trackPageView }) => {
      if (cancelled) return;
      trackPageView();
      const unsub = router.subscribe("onResolved", () => trackPageView());
      (window as unknown as { __queTrackerUnsub?: () => void }).__queTrackerUnsub = unsub;
    });
    return () => {
      cancelled = true;
      const w = window as unknown as { __queTrackerUnsub?: () => void };
      w.__queTrackerUnsub?.();
      w.__queTrackerUnsub = undefined;
    };
  }, [router]);

  return (
    <QueryClientProvider client={queryClient}>
      <ErrorTracker />
      <Outlet />
      <CookieConsent />
      <Toaster richColors position="top-right" offset={16} expand visibleToasts={3} />
    </QueryClientProvider>
  );
}
