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

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  nitro: {
    preset: "node-server",
  },
  vite: {
    resolve: {
      alias: {
        "react/jsx-dev-runtime": path.resolve(import.meta.dirname, "src/lib/jsx-dev-runtime-shim.ts"),
      },
    },
  },
});
