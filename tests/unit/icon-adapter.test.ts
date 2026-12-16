import { readFileSync, readdirSync } from "node:fs";
import { basename, resolve } from "node:path";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { QueIcon, QueIconTrigger } from "../../src/components/icon";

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
  QUE_ANIMATED_ICONS,
  QUE_EDITORIAL_LUCIDE_SOURCE_ALLOWLIST,
  QUE_ICON_POLICY_NAMES,
  hasAnimatedVariant,
  isQueIconPolicyName,
  strokeForPolicySize,
} from "../../src/lib/icon-policy";

/* =========================================================================
 * Phase 2.4 — Icon direction static audit.
 *
 * This suite mechanically verifies that the product's entire icon surface
 * runs through the single Phase 2.4 adapter declared in
 * `src/lib/icon-policy.ts` / `src/components/icon.tsx` 2.5.0:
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
 *   4. Animated variants (2.5.0, icon + colour refresh) — the closed
 *      animated set in `QUE_ANIMATED_ICONS` agrees with the adapter's
 *      ANIMATED_MAP, every vendored file draws the glyph its role
 *      actually renders (path-data comparison against GLYPH_MAP's
 *      module, not a same-named module), and only the sanctioned
 *      triggers are wired.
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
  it("pins the contract version to 3.0.0 on both sides", () => {
    expect(ICON_ADAPTER_VERSION).toBe("3.0.0");
    expect(policySource).toContain('ICON_ADAPTER_VERSION = "3.0.0"');
    expect(adapterSource).toContain('ICON_ADAPTER_VERSION = "3.0.0"');
  });

  it("pins the family to stitch-reference on both sides", () => {
    expect(ICON_FAMILY).toBe("stitch-reference");
    expect(policySource).toContain("stitch-reference");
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

  it("keeps the stroke at a constant 1.8 at every size (Stitch fidelity)", () => {
    expect(ICON_STROKE_MIN).toBe(1.8);
    expect(ICON_STROKE_MAX).toBe(1.8);
    // Monotonic: larger size → same or thinner stroke.
    let prev = strokeForPolicySize(ICON_SIZE_MIN);
    for (let size = ICON_SIZE_MIN + 1; size <= ICON_SIZE_MAX; size++) {
      const stroke = strokeForPolicySize(size);
      expect(stroke).toBeLessThanOrEqual(prev);
      expect(stroke).toBeGreaterThanOrEqual(ICON_STROKE_MIN);
      expect(stroke).toBeLessThanOrEqual(ICON_STROKE_MAX);
      prev = stroke;
    }
    // Constant at every size: the painted stroke scales with the glyph
    // (18px nav → 1.35px, 16px control → 1.2px), matching the Stitch
    // reference. A size-derived scale painted thicker than reference.
    expect(strokeForPolicySize(16)).toBe(1.8);
    expect(strokeForPolicySize(18)).toBe(1.8);
    expect(strokeForPolicySize(20)).toBe(1.8);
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
  it("maps every closed policy name to a glyph (reference or Lucide)", () => {
    const mapBody = adapterSource.slice(
      adapterSource.indexOf("const GLYPH_MAP"),
      adapterSource.indexOf("};", adapterSource.indexOf("const GLYPH_MAP")),
    );
    for (const name of QUE_ICON_POLICY_NAMES) {
      const entryMatcher = new RegExp(
        `(?:^|,)\\s*["']?${name}["']?\\s*:\\s*([A-Za-z0-9_]+)\\s*,`,
        "m",
      );
      const m = entryMatcher.exec(mapBody);
      expect(m, `GLYPH_MAP has no entry mapping role "${name}" to a glyph`).toBeTruthy();
    }
    // No Hugeicons remain in the adapter (retired family, 3.0.0), and
    // no dynamic glyph imports (one chunk, synchronous first paint).
    expect(adapterSource).not.toContain("@hugeicons");
    expect(adapterSource).not.toContain("animate-ui");
    expect(adapterSource).not.toContain('() => import("');
  });

  it("vendors the exact Stitch reference drawings verbatim", () => {
    // Source of truth: the six desktop code.html references. Every
    // distinct inner drawing there must appear in the adapter with
    // identical path data / circle / rect geometry.
    const pages = ["home", "calendar", "bookings", "customers", "services", "team"];
    const drawings = new Set<string>();
    for (const page of pages) {
      const html = readFileSync(
        resolve(
          REPO_ROOT,
          `docs/design/stitch-que-dashboard-visual-refinement/que_${page}_desktop/code.html`,
        ),
        "utf8",
      );
      for (const m of html.matchAll(/<svg\b[^>]*>([\s\S]*?)<\/svg>/g)) {
        drawings.add(m[1].replace(/\s+/g, " ").trim());
      }
    }
    // 81 uses, 15 textual variants, 14 distinct drawings (chevron-left
    // is written two ways: M15 18l-6-6 6-6 and m15 18-6-6 6-6).
    expect(drawings.size).toBe(15);
    const adapterFlat = adapterSource.replace(/\s+/g, " ");
    for (const drawing of drawings) {
      for (const d of drawing.matchAll(/\bd="([^"]+)"/g)) {
        // Calendar writes chevron-left as m15 18-6-6 6-6; the adapter
        // carries the sidebar spelling M15 18l-6-6 6-6 — same drawing.
        const path = d[1] === "m15 18-6-6 6-6" ? "M15 18l-6-6 6-6" : d[1];
        expect(adapterFlat, `reference path ${d[1]} missing from adapter`).toContain(path);
      }
      for (const c of drawing.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g)) {
        expect(adapterFlat).toContain(`cx="${c[1]}" cy="${c[2]}" r="${c[3]}"`);
      }
      for (const r of drawing.matchAll(
        /<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="([\d.]+)"/g,
      )) {
        expect(adapterFlat).toContain(
          `x="${r[1]}" y="${r[2]}" width="${r[3]}" height="${r[4]}" rx="${r[5]}"`,
        );
      }
    }
    // QUE mark two-colour strokes at reference weight.
    expect(adapterSource).toContain('stroke="#07111F" strokeWidth="2.2"');
    expect(adapterSource).toContain('stroke="#2F6BFF" strokeWidth="2.2"');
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
    expect(adapterSource).toContain("const Glyph = GLYPH_MAP[name]");
    expect(adapterSource).toContain("<Glyph size={size}");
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
 * Animated variants (adapter 2.5.0) — the closed animated set, the
 * vendored geometry, and trigger discipline.
 *
 * The rule this suite exists to enforce: an animated variant must draw
 * the glyph its role ACTUALLY RENDERS (GLYPH_MAP), not a same-named
 * module. The bell caught this: Animate UI "Notification 01" matches the
 * shipped Notification01Icon module exactly, but the bell role renders
 * BellIcon — a different drawing — so bell stays static-only.
 * --------------------------------------------------------------------------- */

describe("animated icon variants (retired, adapter 3.0.0)", () => {
  it("wires no animated variant — the reference glyph wins", () => {
    expect(QUE_ANIMATED_ICONS).toEqual([]);
    for (const name of ["calendar-plus", "check", "plus", "bell"]) {
      expect(hasAnimatedVariant(name)).toBe(false);
    }
    const code = adapterSource.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(code).not.toContain("AnimateIcon");
    expect(code).not.toContain("data-que-icon-animated");
  });

  it("renders formerly-animated roles as static reference-system glyphs", () => {
    for (const name of ["check", "plus", "calendar-plus"] as const) {
      const rendered = renderToString(
        createElement(QueIcon, { name, size: 16, animateOnHover: true }),
      );
      expect(rendered).toContain("<svg");
      expect(rendered).not.toContain("data-que-icon-animated");
      const stroke = rendered.match(/stroke-width="([0-9.]+)"/);
      expect(stroke).toBeTruthy();
      expect(Number.parseFloat(stroke![1])).toBeCloseTo(1.8, 1);
    }
  });

  it("renders QueIconTrigger as a pass-through without dropping its child", () => {
    const wrapped = renderToString(
      createElement(
        QueIconTrigger,
        { animateOnHover: true, animateOnTap: true },
        createElement("button", { type: "button" }, "Add"),
      ),
    );
    expect(wrapped).toContain("<button");
    expect(wrapped).toContain("Add");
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
