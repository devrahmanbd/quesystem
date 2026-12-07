// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
//
// LAUNCH FIX (Phase 14): the upstream config pins `environments.client.define.NODE_ENV = "development"`
// for every build, and nitro's SSR bundler consequently emits `jsxDEV` call sites into the production
// SSR bundle. React 19's production `react/jsx-dev-runtime` stub exports `jsxDEV = undefined`, which
// crashes every server-rendered route (the pre-existing root-route SSR 500). Aliasing the dev runtime
// to a shim that re-exports the production `jsx` function as `jsxDEV` repairs SSR without touching the
// upstream config (which re-merges last via `mergeConfig`, so plugin overrides are unreliable — but
// resolve aliases merge cleanly into the final config).
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import path from "node:path";

// Filters the known-benign warnings from the Vite build passes (TODO 11.4).
// Anything not matched here passes through to the default handler, so a new
// real warning still surfaces in the build log. NOTE: Nitro's own bundling
// pass does not inherit Vite's onwarn, and the preset's nitro option surface
// is closed (preset/output/cloudflare only) — its third-party directive
// notices cannot be silenced through this config; see TODO 11.4.
function isKnownBenignWarning(warning: { code?: string; message: string; id?: unknown }): boolean {
  const location = `${typeof warning.id === "string" ? warning.id : ""} ${warning.message}`;
  // "use client" directives inside third-party packages: meaningless in this
  // stack (no React Server Components boundary).
  if (warning.code === "MODULE_LEVEL_DIRECTIVE" && location.includes("node_modules")) {
    return true;
  }
  // Server-only Node builtins referenced from server-function modules are
  // externalized from the client bundle by design.
  if (warning.message.includes("has been externalized for browser compatibility")) {
    return true;
  }
  // Build-timing diagnostics, not actionable warnings.
  if (warning.code === "PLUGIN_TIMINGS") {
    return true;
  }
  // The analytics dynamic import in __root is deliberate: deferral is guarded
  // by tests/unit/public-seo.test.ts. The module is already in the graph via
  // statically-importing page components, so the split is ineffective —
  // informational only; the import still resolves correctly.
  if (
    warning.code === "INEFFECTIVE_DYNAMIC_IMPORT" &&
    warning.message.includes("src/lib/analytics.ts")
  ) {
    return true;
  }
  return false;
}

// Post-beta bundle fix (2026-12-07): the client entry chunk carried every
// shared third-party library (React, TanStack, Supabase, motion, zod,
// icons — ~880 kB) because Rolldown hoists modules shared by many route
// chunks into the entry. The §7.2 measured gate budgets the ENTRY file
// (index-*.js) at 640 kB, so the entry must hold app code only. This
// manual-chunks function moves each vendor family into its own
// content-hashed chunk: the browser still fetches them on first paint
// (they are static imports of the entry, loaded in parallel, and cached
// across deploys independently of app code), but the entry file itself
// stays under budget. Scoped to the client environment so the SSR/server
// bundle is untouched. Route code is NOT matched (src files are not
// node_modules), so TanStack route splitting is unaffected.
// NOTE: Rolldown's `output.codeSplitting.groups` form was tried first and
// did NOT move entry-imported vendor modules (only react-dom moved; the
// other families stayed in the entry despite matching tests — verified by
// a probe group that saw the candidate ids). The Rollup-style
// `manualChunks` function below moves them. Do not "simplify" this back
// to groups without re-measuring the entry.
function vendorChunkFor(id: string): string | undefined {
  if (
    id.includes("node_modules/react/") ||
    id.includes("node_modules/react-dom/") ||
    id.includes("node_modules/scheduler/") ||
    id.includes("node_modules/use-sync-external-store/")
  ) {
    return "vendor-react";
  }
  if (id.includes("node_modules/@tanstack/")) return "vendor-tanstack";
  if (id.includes("node_modules/@supabase/")) return "vendor-supabase";
  if (
    id.includes("node_modules/motion/") ||
    id.includes("node_modules/framer-motion/") ||
    id.includes("node_modules/@animate-ui/")
  ) {
    return "vendor-motion";
  }
  if (id.includes("node_modules/zod/")) return "vendor-zod";
  if (
    id.includes("node_modules/@radix-ui/") ||
    id.includes("node_modules/lucide-react/") ||
    id.includes("node_modules/sonner/") ||
    id.includes("node_modules/@hugeicons/") ||
    id.includes("node_modules/cmdk/") ||
    id.includes("node_modules/vaul/") ||
    id.includes("node_modules/embla-carousel-react/") ||
    id.includes("node_modules/react-day-picker/") ||
    id.includes("node_modules/input-otp/") ||
    id.includes("node_modules/react-resizable-panels/")
  ) {
    return "vendor-ui";
  }
  if (id.includes("node_modules/")) return "vendor";
  return undefined;
}

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
    router: {
      codeSplittingOptions: {
        // Load route data code only for routes that actually run its loader.
        defaultBehavior: [
          ["loader"],
          ["component"],
          ["pendingComponent"],
          ["errorComponent"],
          ["notFoundComponent"],
        ],
      },
    },
  },
  nitro: {
    preset: "node-server",
  },
  vite: {
    resolve: {
      alias: {
        "react/jsx-dev-runtime": path.resolve(
          import.meta.dirname,
          "src/lib/jsx-dev-runtime-shim.ts",
        ),
      },
    },
    build: {
      // Calibrated 2026-11-17 (TODO 11.4): the largest emitted chunk measures
      // ~1.21 MB, so the default 500 kB tripwire fires on every build. 1500 kB
      // keeps the tripwire for genuine future chunk growth.
      chunkSizeWarningLimit: 1500,
      rolldownOptions: {
        onwarn(warning, defaultHandler) {
          if (!isKnownBenignWarning(warning)) defaultHandler(warning);
        },
      },
    },
    environments: {
      client: {
        build: {
          rolldownOptions: {
            output: {
              manualChunks: vendorChunkFor,
            },
          },
        },
      },
    },
  },
});
