// One-shot route-tree generator used when a new route file is added outside
// the vite dev server (CI / gates). Uses the installed @tanstack/router-generator.
import { Generator, getConfig } from "@tanstack/router-generator";

const cfg = await getConfig({
  generatedRouteTree: "./src/routeTree.gen.ts",
  routesDirectory: "./src/routes",
  quoteStyle: "double",
  semicolons: true,
});

const gen = new Generator({ config: cfg, root: process.cwd() });
await gen.run(false);
console.log("route tree regenerated");
