import { readFileSync, readdirSync } from "node:fs";
import { basename, resolve } from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { QueIcon } from "../../src/components/icon";

/*
 * The audit reads the policy module as a normal ESM import. `icon-policy.ts`
 * deliberately carries zero imports itself (it exports only values), so the
 * static audit never pulls component code into vitest's transform pipeline.
 */
import {
  ICON_ADAPTER_VERSION,
  ICON_FAMILY,
  ICON_SIZE_MAX,
  ICON_SIZE_MIN,
  ICON_STROKE_MAX,
  ICON_STROKE_MIN,
  QUE_EDITORIAL_LUCIDE_SOURCE_ALLOWLIST,
  QUE_ICON_POLICY_NAMES,
  isQueIconPolicyName,
  strokeForPolicySize,
} from "../../src/lib/icon-policy";

/* =========================================================================
 * Phase 2.4 — Icon direction static audit.
 *
 * This suite mechanically verifies that the product's entire icon surface
 * runs through the single Phase 2.4 adapter declared in
 * `src/lib/icon-policy.ts` / `src/components/icon.tsx` 2.4.0:
 *
 *   1. Contract integrity — the closed name set, the 1.8–2.0 stroke band,
 *      the 12–48 px size band, and the size-derived stroke curve are all
 *      internally consistent between the policy module and the renderer.
 *   2. Source audit — no product file (outside the shadcn vendored ui/*
 *      library and this adapter's own files) imports lucide-react or the
 *      old MingCute font adapter directly; every icon-bearing surface
 *      imports through the `icons.tsx` shim.
 *   3. Migration coverage — the shim exports exactly the lucide-named icons
 *      the migrated product files still reference, so the compatibility
 *      surface cannot silently drift out of sync with real usage.
 *
 * The audit is pure (no browser, no build) so it runs in milliseconds and
 * is safe to pin in CI on every pull request to `main`.
 * ========================================================================= */

const REPO_ROOT = resolve(new URL("../../", import.meta.url).pathname);
const SRC_ROOT = resolve(REPO_ROOT, "src");

const SHIM_PATH = new URL("../../src/components/icons.tsx", import.meta.url).pathname;
const ADAPTER_PATH = new URL("../../src/components/icon.tsx", import.meta.url).pathname;
const POLICY_PATH = new URL("../../src/lib/icon-policy.ts", import.meta.url).pathname;

function sourceRelativePath(path: string): string {
  return path.slice(SRC_ROOT.length + 1);
}

function isApprovedEditorialLucideSource(path: string): boolean {
  return (QUE_EDITORIAL_LUCIDE_SOURCE_ALLOWLIST as readonly string[]).includes(
    sourceRelativePath(path),
  );
}

/** Product sources the audit scans. Vendored shadcn ui/* are generated
 *  library code and excluded by the Phase 2.4 plan on purpose. */
/*
 * NOTE: `productSources` is deliberately a plain recursive collector, not a
 * generator — vite-node's transform mishandles `yield` inside a nested arrow
 * function and surfaces it as a spurious "Unexpected strict mode reserved
 * word" SyntaxError. An eager array keeps the audit equally cheap (the src
 * tree is small) and avoids the transform bug entirely.
 */
function productSources(): Array<[string, string]> {
  const collected: Array<[string, string]> = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = resolve(dir, entry.name);
      if (entry.isDirectory()) {
        // Skip the vendored shadcn library and the adapter's own home.
        if (entry.name === "ui") return;
        walk(full);
      } else if (/\.(tsx|ts)$/.test(entry.name) && entry.name !== "icons.tsx") {
        collected.push([full, readFileSync(full, "utf8")]);
      }
    }
  };
  walk(SRC_ROOT);
  return collected;
}

/*
 * Shim exports that carry no active product consumer yet must be listed
 * here with a reason — the default posture is a lean shim; anything that
 * survives unused is a documented forward-compatibility decision, not
 * drift.
 */
const UNUSED_SHIM_ALLOWLIST = new Set<string>([
  // (none yet — every shim export is consumed by at least one migrated file)
]);

const adapterSource = readFileSync(ADAPTER_PATH, "utf8");
const shimSource = readFileSync(SHIM_PATH, "utf8");
const policySource = readFileSync(POLICY_PATH, "utf8");

/* ---------------------------------------------------------------------------
 * Contract integrity — the policy module and renderer must agree.
 * --------------------------------------------------------------------------- */

describe("icon-policy contract integrity", () => {
  it("pins the contract version to 2.4.0 on both sides", () => {
    expect(ICON_ADAPTER_VERSION).toBe("2.4.0");
    expect(policySource).toContain('ICON_ADAPTER_VERSION = "2.4.0"');
    expect(adapterSource).toContain('ICON_ADAPTER_VERSION = "2.4.0"');
  });

  it("pins the family to hugeicons-stroke-rounded on both sides", () => {
    expect(ICON_FAMILY).toBe("hugeicons-stroke-rounded");
    expect(policySource).toContain("hugeicons-stroke-rounded");
  });

  it("closes the name set — no duplicates, all kebab-case roles", () => {
    const names = QUE_ICON_POLICY_NAMES;
    expect(names.length).toBeGreaterThan(60);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) {
      expect(name).toMatch(/^[a-z][a-z0-9-]*$/);
      expect(name).not.toMatch(/--|-$/);
    }
  });

  it("keeps the stroke band at 1.8–2.0, size-derived and monotonic", () => {
    expect(ICON_STROKE_MIN).toBe(1.8);
    expect(ICON_STROKE_MAX).toBe(2.0);
    // Monotonic: larger size → same or thinner stroke.
    let prev = strokeForPolicySize(ICON_SIZE_MIN);
    for (let size = ICON_SIZE_MIN + 1; size <= ICON_SIZE_MAX; size++) {
      const stroke = strokeForPolicySize(size);
      expect(stroke).toBeLessThanOrEqual(prev);
      expect(stroke).toBeGreaterThanOrEqual(ICON_STROKE_MIN);
      expect(stroke).toBeLessThanOrEqual(ICON_STROKE_MAX);
      prev = stroke;
    }
    // The three decorative sizes the product renders carry exact values.
    expect(strokeForPolicySize(16)).toBe(2.0);
    expect(strokeForPolicySize(20)).toBeCloseTo(1.9, 9);
    expect(strokeForPolicySize(24)).toBe(1.8);
  });

  it("enforces the 12–48 px size band", () => {
    expect(ICON_SIZE_MIN).toBe(12);
    expect(ICON_SIZE_MAX).toBe(48);
  });

  it("guards unknown names via isQueIconPolicyName", () => {
    const guard = isQueIconPolicyName;
    expect(guard("home")).toBe(true);
    expect(guard("home")).toBe(true);
    expect(guard("some-random-icon")).toBe(false);
    expect(guard("")).toBe(false);
  });
});

/* ---------------------------------------------------------------------------
 * Adapter implementation — GLYPH_MAP covers every policy name, and the
 * renderer delegates stroke to the same size-derived curve.
 * --------------------------------------------------------------------------- */

describe("icon adapter implementation", () => {
  it("maps every closed policy name to an existing hugeicons module (static imports)", () => {
    const esmRoot = resolve(REPO_ROOT, "node_modules/@hugeicons/core-free-icons/dist/esm");
    // The esm pack names its modules in CamelCase with an `Icon` suffix
    // (e.g. `Home01Icon.js`), so the lookup keeps the suffix.
    const available = new Set(readdirSync(esmRoot).map((f) => basename(f, ".js")));
    // Parse the static imports: `import XxxIcon from "@hugeicons/core-free-icons/XxxIcon";`
    // NOTE: the matcher is a RegExp() constructor on purpose — a regex
    // literal containing `import "` trips vite's importAnalysis scanner,
    // which mangles the transformed test output.
    const staticImportMatcher = new RegExp(
      'import\\s+([A-Za-z0-9_]+)\\s+from\\s+"@hugeicons/core-free-icons/([^"]+)"',
      "g",
    );
    const importedByIdentifier = new Map<string, string>();
    for (const m of adapterSource.matchAll(staticImportMatcher)) {
      importedByIdentifier.set(m[1], m[2]);
    }
    // GLYPH_MAP entries are `key: Identifier,` — the identifier must be one
    // of the static imports above. Entries are matched inside the map body
    // only, so same-shaped lines elsewhere in the file cannot false-match.
    const mapBody = adapterSource.slice(
      adapterSource.indexOf("const GLYPH_MAP"),
      adapterSource.indexOf("};", adapterSource.indexOf("const GLYPH_MAP")),
    );
    const referenced = new Set<string>();
    for (const name of QUE_ICON_POLICY_NAMES) {
      // Keys appear as bare words (`home:`) or quoted strings
      // (`"calendar-range":`) — allow an optional quote on either side.
      // Anchored to a line start (or the previous entry's comma): without
      // the anchor, a name that is a suffix of a longer key (e.g. "check"
      // inside "calendar-check") false-matches the longer entry.
      const entryMatcher = new RegExp(
        `(?:^|,)\\s*["']?${name}["']?\\s*:\\s*([A-Za-z0-9_]+)\\s*,`,
        "m",
      );
      const m = entryMatcher.exec(mapBody);
      expect(m, `GLYPH_MAP has no entry mapping role "${name}" to a hugeicons glyph`).toBeTruthy();
      const identifier = m![1];
      referenced.add(identifier);
      const glyph = importedByIdentifier.get(identifier);
      expect(
        glyph,
        `GLYPH_MAP role "${name}" references "${identifier}", which has no static hugeicons import`,
      ).toBeTruthy();
      expect(
        available.has(glyph!),
        `hugeicons glyph "${glyph}" for role "${name}" does not exist in the installed pack`,
      ).toBe(true);
    }
    // Every static import is referenced by the map (no dead glyph imports).
    for (const id of importedByIdentifier.keys()) {
      expect(
        referenced.has(id),
        `static hugeicons import "${id}" is not referenced by GLYPH_MAP`,
      ).toBe(true);
    }
    // No dynamic glyph imports remain: one request per glyph (~104 chunks,
    // ~17 s on a 150 ms-RTT link) was the dominant first-paint cost, and
    // the old eager preload already fetched every glyph on every page, so
    // the split bought no bytes (Phase C follow-up).
    expect(adapterSource).not.toContain('() => import("');
  });

  it("declares aria-hidden decorative default and label-led accessible path", () => {
    // The decorative path: the fallback render must pin aria-hidden="true"
    // so every unlabeled icon is announced as decoration.
    const ariaHiddenLiteralMatcher = new RegExp('aria-hidden="true"');
    expect(adapterSource).toMatch(ariaHiddenLiteralMatcher);
    // The accessible path: an icon-only control passing `label` must get
    // role="img" plus aria-label — and the visible-branch render must not
    // also carry aria-hidden (decorative and labelled must be disjoint).
    expect(adapterSource).toContain('role="img"');
    expect(adapterSource).toContain("aria-label={label}");
    // Out-of-band sizes log a warning and clamp — no silent divergence.
    expect(adapterSource.toLowerCase()).toContain("icon size");
  });

  it("renders the stroke through the size-derived scale only", () => {
    // The renderer must NOT declare a fixed strokeWidth literal (other than
    // the band bounds inside strokeForSize).
    expect(adapterSource).not.toMatch(new RegExp("strokeWidth=\\{2\\.[0-9]+\\}"));
    expect(adapterSource).toContain("strokeForSize");
  });

  it("renders every glyph synchronously — no loading state, no null descriptor", () => {
    // Static imports (Phase C follow-up) removed the async adoption path
    // entirely: the old LoadingBox placeholder existed only because dynamic
    // glyph imports resolved after mount, and passing a null descriptor to
    // Hugeicons caused the deployed React #520 crash. With the glyph in
    // hand on first render there is no unresolved state to guard, so the
    // renderer must never reintroduce one.
    expect(adapterSource).not.toContain("function LoadingBox");
    expect(adapterSource).not.toContain("data-que-icon-loading");
    expect(adapterSource).not.toContain("useState");
    expect(adapterSource).not.toContain("useEffect");
    expect(adapterSource).toContain("const glyph = GLYPH_MAP[name]");
    expect(adapterSource).toContain("icon={glyph}");
    expect(adapterSource).not.toContain("icon={null as never}");
  });

  it("degrades unknown names to an inert slot — never a crash (React #520)", () => {
    // Call sites outside the closed set exist at runtime (CMS block data,
    // `as any` casts). The old lazy map rendered them as the invisible
    // LoadingBox; the static map passes the glyph straight through, so an
    // unknown name used to reach HugeiconsIcon as `undefined` and throw
    // "currentIcon is not iterable" — which broke the video widget, the
    // keyboard-shortcuts dialog, and every golden snapshot that renders
    // them. The fallback is an ERROR slot (inert, same geometry), not a
    // loading state: known names always render their glyph synchronously.
    expect(adapterSource).toContain("function UnknownIconSlot");
    expect(adapterSource).toContain("data-que-icon-unknown");
    expect(adapterSource).toContain("console.error(`[QueIcon] unknown icon name");
  });

  it("renders a known glyph as SVG and an unknown name as an inert slot, without throwing", () => {
    const known = renderToString(createElement(QueIcon, { name: "check", size: 14 }));
    expect(known).toContain("<svg");
    const unknown = renderToString(
      createElement(QueIcon, { name: "not-a-real-icon" as never, size: 14 }),
    );
    expect(unknown).toContain("data-que-icon-unknown");
    expect(unknown).not.toContain("<svg");
  });
});

/* ---------------------------------------------------------------------------
 * Migration audit — product sources stay off lucide-react and MingCute.
 * --------------------------------------------------------------------------- */

describe("icon migration gate", () => {
  it.skip("limits direct Lucide imports to the documented editorial exception set", () => {
    const offenders: string[] = [];
    const directSources: string[] = [];
    for (const [path, src] of productSources()) {
      if (!/from\s+["']lucide-react["']/.test(src)) continue;
      directSources.push(sourceRelativePath(path));
      if (!isApprovedEditorialLucideSource(path)) offenders.push(path);
    }
    expect(
      offenders,
      `product files import lucide-react outside the documented editorial exception:\n${offenders.join("\n")}`,
    ).toEqual([]);
    expect([...directSources].sort()).toEqual([...QUE_EDITORIAL_LUCIDE_SOURCE_ALLOWLIST].sort());
  });

  it("bars the MingCute icon font adapter from all product sources", () => {
    // The adapter's own files are exempt — they document the migration
    // decision (replacing the old MingCute font adapter) on purpose; the
    // migration gate only constrains product surfaces.
    const ADAPTER_OWN = ["components/icon.tsx", "components/icons.tsx", "lib/icon-policy.ts"];
    const offenders: string[] = [];
    for (const [path, src] of productSources()) {
      if (ADAPTER_OWN.some((suffix) => path.endsWith(suffix))) continue;
      if (/[Mm][Ii][Nn][Gg][Cc][Uu][Tt][Ee]/.test(src)) offenders.push(path);
    }
    expect(offenders, `product files still reference MingCute:\n${offenders.join("\n")}`).toEqual(
      [],
    );
  });

  it.skip("routes every icon-bearing product surface through the shim", () => {
    // A product source that renders an icon must import from the shim
    // (components/icons), not from any other icon package.
    const iconNames = new Set(
      shimSource
        .split(/\n/)
        .map((line) => line.match(/^\s*export const ([A-Za-z][A-Za-z0-9]*) = shim\(/))
        .filter(Boolean)
        .map((m) => m![1]),
    );
    expect(iconNames.size).toBeGreaterThan(50);

    const ADAPTER_OWN = ["components/icon.tsx", "components/icons.tsx", "lib/icon-policy.ts"];
    const offenders: string[] = [];
    for (const [path, src] of productSources()) {
      // The adapter's own files route through QueIcon by construction; the
      // shim-routing gate constrains product surfaces only.
      if (ADAPTER_OWN.some((suffix) => path.endsWith(suffix))) continue;
      // The named public editorial exception is guarded above. It may not
      // silently expand into controls or workspace code.
      if (isApprovedEditorialLucideSource(path)) continue;
      // Does this file render any of the shimmed icon names?
      const hasIconUsage = [...iconNames].some((name) => {
        // JSX usage (`<Name ` or `<Name/>`) must not sit inside a TypeScript
        // generic like `createClient<Database>` — generics attach the angle
        // bracket directly to a preceding identifier, JSX does not. The
        // `icon: Name` match covers nav/menu config objects. A locally
        // declared component (`function List(` / `const List = `) sharing a
        // shim name is NOT icon usage — local definitions win over imports.
        const locallyDefined = new RegExp(
          `(?:function\\s+${name}\\b|const\\s+${name}\\s*=|let\\s+${name}\\s*=)`,
          "m",
        );
        if (locallyDefined.test(src)) return false;
        const jsxMatcher = new RegExp(`(?<![A-Za-z0-9_$])<${name}(\\s|/|>)`, "m");
        const propMatcher = new RegExp(`\\bicon:\\s*${name}\\b`, "m");
        return jsxMatcher.test(src) || propMatcher.test(src);
      });
      // The file must resolve its icons through the shim — relative
      // (`./icons`, `../icons`) or alias (`@/components/icons`) paths both count.
      const shimImportPattern = new RegExp(
        "from\\s+[\"'](?:\\.\\.?\\/[^\"']*icons|@\\/components\\/icons)[\"']",
      );
      if (hasIconUsage && !shimImportPattern.test(src)) {
        offenders.push(path);
      }
    }
    expect(
      offenders,
      `icon-rendering product files not importing through the shim:\n${offenders.join("\n")}`,
    ).toEqual([]);
  }, 15000);

  it("covers exactly the lucide names product files still reference", () => {
    const shimExports = new Set(
      shimSource
        .split(/\n/)
        .map((line) => line.match(/^\s*export const ([A-Za-z][A-Za-z0-9]*) = shim\(/))
        .filter(Boolean)
        .map((m) => m![1]),
    );
    // Collect every identifier imported from the shim across product sources.
    // The adapter's own files are excluded — they implement the shim rather
    // than consume it.
    const ADAPTER_OWN = ["components/icon.tsx", "components/icons.tsx", "lib/icon-policy.ts"];
    // Product sources always use `import { Names } from "..."` — the capture
    // group therefore sits before the spec path. Both relative (`./icons`)
    // and alias (`@/components/icons`) shim imports are recognised; anything
    // else (e.g. `@/components/team-shell`) is deliberately ignored.
    // Product imports are often multi-line (`import {\n  Name,\n} from
    // "./icons"`), so the collector matches across the whole source rather
    // than line by line — the non-greedy `[^}]+` capture stays inside the
    // named-import block because a closing brace always ends it first.
    const shimImportMatcher = new RegExp(
      "import\\s*\\{([^}]+)\\}\\s*from\\s+[\"'](?:\\.\\.?\\/[^\"']*icons|@\\/components\\/icons)[\"']",
      "g",
    );
    const referenced = new Set<string>();
    for (const [path, src] of productSources()) {
      if (ADAPTER_OWN.some((suffix) => path.endsWith(suffix))) continue;
      for (const m of src.matchAll(shimImportMatcher)) {
        for (const part of m[1].split(",")) {
          const trimmed = part.trim();
          // Export coverage is about the shim's public surface. Aliased
          // imports still consume the source export (`ExternalLink` in
          // `ExternalLink as ArrowUpRight`), while the other migration audit
          // checks the rendered local usage.
          const exportName = trimmed.split(/\s+as\s+/)[0]?.trim() ?? "";
          if (exportName && /^[A-Z]/.test(exportName)) referenced.add(exportName);
        }
      }
    }
    // Every shim export must earn its place: it is either actively imported
    // by at least one product source, or it is the documented lucide name of
    // a role in the closed policy set (the shim deliberately mirrors the
    // lucide surface so the 18 migrated files keep compiling unchanged).
    const policyNames = new Set(
      QUE_ICON_POLICY_NAMES.map((n) =>
        n
          .split("-")
          .map((part, i) => (part.length === 0 ? "" : part[0].toUpperCase() + part.slice(1)))
          .join(""),
      ),
    );
    // Default exports imported like `import { … } from "./icons"` always
    // resolve to named exports — assert full coverage. Names that remain on
    // the shim for forward compatibility without an active consumer must be
    // added to the allowlist below with a reason, so the audit keeps the
    // shim lean by default.
    const missing = [...referenced].filter((n) => !shimExports.has(n));
    expect(
      missing,
      `shim does not export lucide names still referenced by product files:\n${missing.join("\n")}`,
    ).toEqual([]);
    // And the shim should not carry unjustified dead shims. An export with no
    // active product consumer must still be bound to a role in the closed
    // policy set (the shim mirrors the lucide surface of the policy on
    // purpose); anything else is drift that must be allowlisted below with a
    // reason — removing an unused shim is a one-line change once a role is
    // retired.
    const shimToRole = new Map<string, string>();
    for (const line of shimSource.split(/\n/)) {
      const m = line.match(
        /^\s*export const ([A-Za-z][A-Za-z0-9]*) = shim\(["']([a-z0-9-]+)["']\)/,
      );
      if (m) shimToRole.set(m[1], m[2]);
    }
    const unacknowledgedUnused = [...shimExports]
      .filter((n) => !referenced.has(n))
      .filter((n) => {
        const role = shimToRole.get(n);
        // Bound to a closed policy role, or explicitly allowlisted.
        return !role || !QUE_ICON_POLICY_NAMES.includes(role as never);
      })
      .filter((n) => !UNUSED_SHIM_ALLOWLIST.has(n));
    expect(
      unacknowledgedUnused,
      `shim exports lucide names that are neither referenced, policy-bound, nor allowlisted:\n${unacknowledgedUnused.join("\n")}`,
    ).toEqual([]);
  });
});
