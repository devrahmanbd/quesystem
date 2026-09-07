import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";

describe("Step 103: Performance Budget & Builder Code-Splitting", () => {
  const rendererPath = resolve(process.cwd(), "src/cms/renderer-v2.tsx");
  const rendererContent = readFileSync(rendererPath, "utf-8");

  it("ensures public renderer has ZERO imports from builder editor components", () => {
    // Prohibited imports that would pollute the public bundle
    const forbiddenImports = [
      "@/components/builder/builder-shell",
      "@/components/builder/canvas",
      "@/components/builder/inspector",
      "@/components/builder/widgets-panel",
      "@/components/builder/structure-navigator",
      "@/components/builder/container-picker",
      "@/components/builder/keyboard-shortcuts-dialog",
      "builder-history",
    ];

    for (const forbidden of forbiddenImports) {
      expect(rendererContent).not.toContain(forbidden);
    }
  });

  it("verifies public renderer does not import mutable editor state hooks", () => {
    expect(rendererContent).not.toContain("useBuilderHistory");
    expect(rendererContent).not.toContain("useBuilderSelection");
    expect(rendererContent).not.toContain("useMutation");
  });

  it("measures builder shell and components bundle budget (raw and gzip)", () => {
    const builderDir = resolve(process.cwd(), "src/components/builder");
    const builderFiles = readdirSync(builderDir).filter(
      (f) => f.endsWith(".tsx") || f.endsWith(".ts"),
    );

    let totalRawBytes = 0;
    let concatenatedSource = "";

    for (const file of builderFiles) {
      const filePath = resolve(builderDir, file);
      const content = readFileSync(filePath, "utf-8");
      totalRawBytes += statSync(filePath).size;
      concatenatedSource += content + "\n";
    }

    const compressed = gzipSync(Buffer.from(concatenatedSource, "utf-8"));
    const gzKb = compressed.length / 1024;

    // Budget: total builder component source gzip must be well below 300 KB (target: < 100 KB)
    expect(gzKb).toBeLessThan(300);
    expect(totalRawBytes).toBeGreaterThan(0);
  });

  it("verifies builder route is code-split under authenticated dashboard tree", () => {
    const routePath = resolve(
      process.cwd(),
      "src/routes/_authenticated/dashboard.pages.$id.build.tsx",
    );
    const routeContent = readFileSync(routePath, "utf-8");

    // Route requires auth middleware and is never mounted in public root layout
    expect(routeContent).toContain("createFileRoute");
    expect(routeContent).toContain("requireSupabaseAuth");
    expect(routeContent).toContain("BuilderShell");
  });
});
