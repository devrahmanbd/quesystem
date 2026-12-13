/**
 * Workspace Design contract — computed-style gate (unit half).
 *
 * The static presence tests (brand/typography contract tests) proved
 * insufficient: they check token *presence*, not the values the workspace
 * actually renders. Three palettes coexisted for months while those tests
 * passed, because a late override re-declared the canonical names with
 * wrong values and the fixes layer remapped tokens under Today roots only.
 *
 * This gate audits the authored CSS as the browser will resolve it:
 *
 *   1. No retired token names (--ws-*, --ds-*, --sig-*) in *code* lines of
 *      either stylesheet or any src TS/TSX file. Comments may describe the
 *      retirement; code must not reference the retired names.
 *   2. The canonical values in styles.css :root (hairline #DCE5F1,
 *      action #2F6BFF) — the two values the old overrides got wrong.
 *   3. No gradient() paint on workspace surfaces, except the two keepers:
 *      .workspace-aurora (required by the aurora-policy test) and the
 *      .workspace-skeleton::after shimmer (a loading indicator).
 *   4. No resting drop shadow on the rendered panel/decision surfaces
 *      (panels, decision cards, icon tiles, developer keys, content
 *      create button). Shadows survive only for genuinely floating
 *      surfaces (account menu, command palette, context menu) — pinned
 *      positively so a blanket deletion fails here too.
 *   5. The KPI strip is gone from CSS and from the bookings page.
 *   6. The contract type roles are pinned where they are authored
 *      (H1 Sora 30/700; run-sheet time mono 14/500).
 *   7. Section headings (H2 Sora 18/700) are pinned for every surface that
 *      renders one — the gate used to assert H1 only, which is exactly how
 *      15px/400 workline headings and 22px month titles shipped (fix-up
 *      2026-11-23). The collapsed-rail width, calendar chip clock, palette
 *      marker ban, and workline value split are pinned here too.
 *
 * What this proves: the authored stylesheets contain no competing values.
 * What it does NOT prove: the browser's computed styles — a rule can still
 * lose a specificity fight or be overridden by a later layer. That half is
 * tests/e2e/design-contract-computed.spec.ts, which reads computed styles
 * from the live staging render. Both halves must pass; neither alone is
 * the gate.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

/** Strip /* ... *\/ comments (CSS + JSDoc) so comments cannot satisfy or break a code assertion. */
const stripComments = (source: string): string =>
  source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/[^\n]*/g, "$1");

/** Code lines only, lowercased (same probe the other audits use). */
const codeOnly = (source: string): string =>
  stripComments(source)
    .split("\n")
    .filter((line) => line.trim() !== "")
    .join("\n")
    .toLowerCase();

interface CssRule {
  selector: string;
  body: string;
}

/**
 * Flat list of every rule in a stylesheet, including rules nested inside
 * @media blocks. At-rules themselves are skipped; their inner rules are
 * collected with their own selectors. Multi-line selectors are joined.
 */
function parseRules(css: string): CssRule[] {
  const code = stripComments(css);
  const rules: CssRule[] = [];
  const stack: { selector: string; bodyStart: number }[] = [];
  let selectorStart = 0;
  for (let i = 0; i < code.length; i += 1) {
    const ch = code[i];
    if (ch === "{") {
      const selector = code.slice(selectorStart, i).replace(/\s+/g, " ").trim();
      stack.push({ selector, bodyStart: i + 1 });
      selectorStart = i + 1;
    } else if (ch === "}") {
      const frame = stack.pop();
      if (frame && !frame.selector.startsWith("@")) {
        rules.push({ selector: frame.selector, body: code.slice(frame.bodyStart, i) });
      }
      selectorStart = i + 1;
    }
  }
  return rules;
}

const RETIRED_TOKEN = /--(?:ws|ds|sig)-/;

function srcFiles(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(ts|tsx|css)$/.test(entry)) out.push(path);
    }
  };
  walk(resolve(ROOT, "src"));
  return out;
}

describe("design contract — retired tokens are gone from code", () => {
  it("no --ws-/--ds-/--sig- references in either stylesheet's code", () => {
    for (const rel of ["src/styles.css", "src/styles/dashboard-fixes.css"]) {
      expect(codeOnly(read(rel))).not.toMatch(RETIRED_TOKEN);
    }
  });

  it("no --ws-/--ds-/--sig- references in any src TS/TSX/CSS code", () => {
    const offenders: string[] = [];
    for (const path of srcFiles()) {
      if (path.endsWith("marketing-v3.css")) continue; // marketing copy, out of workspace scope
      if (RETIRED_TOKEN.test(codeOnly(readFileSync(path, "utf8")))) {
        offenders.push(path.replace(`${ROOT}/`, ""));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("the canonical values are the ones declared in :root", () => {
    const root = codeOnly(read("src/styles.css"));
    expect(root).toContain("--que-hairline: #dce5f1");
    expect(root).toContain("--que-action: #2f6bff");
    expect(root).toContain("--que-canvas: #f7f9fc");
    expect(root).toContain("--que-ink: #07111f");
    // No workspace-scoped override re-declares the action to the old blue.
    const workspaceOverrides = [
      ...root.matchAll(/\.que-workspace\s*\{[^}]*--que-action:\s*(#[0-9a-f]{6})/g),
    ];
    for (const [, hex] of workspaceOverrides) {
      expect(hex).toBe("#2f6bff");
    }
  });
});

describe("design contract — no gradients on workspace surfaces", () => {
  it("gradient() appears only in the two keepers", () => {
    const keepers = [/\.workspace-aurora\b/, /\.workspace-skeleton::after\b/];
    for (const rel of ["src/styles.css", "src/styles/dashboard-fixes.css"]) {
      const offenders = parseRules(read(rel)).filter(
        (rule) =>
          /gradient\(/.test(rule.body) &&
          (/\.que-workspace\b/.test(rule.selector) || /\.workspace-/.test(rule.selector)) &&
          !keepers.some((keeper) => keeper.test(rule.selector)),
      );
      expect(offenders.map((rule) => `${rel} :: ${rule.selector}`)).toEqual([]);
    }
  });
});

describe("design contract — shadows only for floating surfaces", () => {
  /** Resting surfaces that must carry no drop shadow. */
  const RESTING = [
    ".workspace-panel",
    ".workspace-mineral-panel",
    ".workspace-decision",
    ".workspace-decision__icon",
    ".developer-keys__list",
    ".content-workspace__create",
  ];

  it("no resting shadow on panels, decision cards, icon tiles, or settings lists", () => {
    const offenders: string[] = [];
    for (const rel of ["src/styles.css", "src/styles/dashboard-fixes.css"]) {
      for (const rule of parseRules(read(rel))) {
        const shadow = rule.body.match(/box-shadow\s*:\s*([^;]+);?/);
        if (!shadow) continue;
        // A shadow value is a resting drop shadow only when at least one
        // comma-separated layer is not `none` and not a pure `inset`
        // hairline highlight. `none !important` is still none, and an
        // inset-only 1px edge light is not elevation.
        const layers = shadow[1].split(",").map((layer) => layer.replace(/!important/g, "").trim());
        if (!layers.some((layer) => layer !== "" && layer !== "none" && !layer.startsWith("inset")))
          continue;
        // Match whole class tokens: `.workspace-panel--schedule` is a
        // different class from `.workspace-panel` and must not trip it.
        const classes = new Set(rule.selector.match(/\.[\w-]+/g) ?? []);
        if (RESTING.some((surface) => classes.has(surface))) {
          offenders.push(`${rel} :: ${rule.selector} :: box-shadow: ${shadow[1].trim()}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("floating surfaces keep the one floating shadow system", () => {
    const fixes = codeOnly(read("src/styles/dashboard-fixes.css"));
    const styles = codeOnly(read("src/styles.css"));
    const combined = `${styles}\n${fixes}`;
    for (const surface of [
      ".workspace-account-menu",
      ".workspace-command-palette",
      ".workspace-context-menu",
    ]) {
      const rules = parseRules(combined).filter((r) => r.selector.includes(surface));
      expect(rules.length).toBeGreaterThan(0);
      expect(rules.some((rule) => rule.body.includes("var(--que-shadow-float)"))).toBe(true);
    }
    expect(combined).toContain("--que-shadow-float:");
  });
});

describe("design contract — KPI strip is gone", () => {
  it("no KPI strip selectors in either stylesheet", () => {
    for (const rel of ["src/styles.css", "src/styles/dashboard-fixes.css"]) {
      const code = codeOnly(read(rel));
      expect(code).not.toContain(".ws-kpi-strip");
      expect(code).not.toContain(".ws-kpi-tile");
    }
  });

  it("the bookings page renders a summary line, not KPI tiles", () => {
    const bookings = codeOnly(read("src/routes/_authenticated/dashboard.bookings.tsx"));
    expect(bookings).not.toContain("ws-kpi-strip");
    expect(bookings).not.toContain("ws-kpi-tile");
    expect(bookings).toContain("workspace-booking-summary-line");
    expect(bookings).toContain("summarizebookingqueue");
  });
});

describe("design contract — type roles as authored", () => {
  it("H1 is Sora 30/700 in the fixes layer", () => {
    const fixes = read("src/styles/dashboard-fixes.css");
    const h1 = parseRules(fixes).find((rule) => rule.selector.includes(".ws-page-header h1"));
    expect(h1).toBeDefined();
    expect(h1!.body).toContain("1.875rem");
    expect(h1!.body).toMatch(/font-weight:\s*700/);
  });

  it("run-sheet times are mono 14/500 tabular", () => {
    const fixes = read("src/styles/dashboard-fixes.css");
    const time = parseRules(fixes).find(
      (rule) =>
        rule.selector.includes(".workspace-run-sheet-row__time") && rule.body.includes("0.875rem"),
    );
    expect(time).toBeDefined();
    expect(time!.body).toMatch(/font-weight:\s*500/);
  });

  it("no 11px type for decision-critical text in the fixes layer", () => {
    const fixes = codeOnly(read("src/styles/dashboard-fixes.css"));
    // 11px survives only as the tertiary floor (12px is the floor; 11px
    // appears in legacy comments and the skeleton shimmer only). Any
    // font-size: 11px / 0.6875rem declaration in code is a violation.
    const declarations = [...fixes.matchAll(/font-size:\s*(0\.6875rem|11px)/g)];
    expect(declarations.map((d) => d[0])).toEqual([]);
  });

  it("eyebrows read in sentence case, not 10px caps", () => {
    // The base .workspace-eyebrow is 10px/700 uppercase (staff "RACHEL KIM
    // · ACME STUDIO"); the fixes layer must complete the contract mapping
    // to 13/400 sentence case or the caps survive (text-transform is not
    // overridden by font-size/weight alone).
    const fixes = read("src/styles/dashboard-fixes.css");
    const eyebrow = parseRules(fixes).find((rule) => rule.selector.includes(".workspace-eyebrow"));
    expect(eyebrow).toBeDefined();
    expect(eyebrow!.body).toContain("0.8125rem");
    expect(eyebrow!.body).toContain("text-transform: none");
    expect(eyebrow!.body).not.toContain("text-transform: uppercase");
  });

  it("workline segment labels read in sentence case at the 12px floor", () => {
    // Same 10px/700 caps defect as the eyebrow, on the strip labels
    // ("NEXT" / "AT RISK"). The copy is sentence case in code; only CSS
    // upper-cases it.
    const fixes = read("src/styles/dashboard-fixes.css");
    const label = parseRules(fixes).find((rule) =>
      rule.selector.includes(".workspace-workline__label"),
    );
    expect(label).toBeDefined();
    expect(label!.body).toContain("0.75rem");
    expect(label!.body).toContain("text-transform: none");
    expect(label!.body).not.toContain("text-transform: uppercase");
  });

  it("section H2s are Sora 18/700 wherever they are authored", () => {
    // The gate hole that shipped D2: H1 was asserted, H2 never was. Every
    // H2 surface gets its own assertion so a 15px/400 workline heading, a
    // 16.32px operations heading, or a 22px month title fails here again.
    const fixes = read("src/styles/dashboard-fixes.css");
    const rules = parseRules(fixes);
    // Size and weight need not live in one rule: the month title's weight
    // (700) is in its base rule while its size (1.125rem) is in the
    // .que-workspace override. Both must be authored for each H2.
    const hasSize = (fragment: string) =>
      rules.some((rule) => rule.selector.includes(fragment) && rule.body.includes("1.125rem"));
    const hasWeight = (fragment: string) =>
      rules.some(
        (rule) => rule.selector.includes(fragment) && /font-weight:\s*700/.test(rule.body),
      );
    for (const fragment of [
      ".today-workline__heading",
      ".workspace-booking-operations__header h2",
      ".today-schedule__heading",
    ]) {
      expect(hasSize(fragment), `${fragment} at 1.125rem`).toBe(true);
      expect(hasWeight(fragment), `${fragment} at 700`).toBe(true);
    }
    // And the authored H2s must not carry a second size: the workline
    // heading's old 0.9375rem rule and the month title's 1.375rem rule are
    // overridden by the .que-workspace rules above, never left as the only
    // value a lower-specificity reader could take.
    expect(
      rules.some(
        (rule) =>
          rule.selector.includes(".que-workspace .today-workline__heading") &&
          rule.body.includes("1.125rem"),
      ),
    ).toBe(true);
    // Desktop Stitch fidelity Task 3: the calendar period label is the
    // date-nav group label at the contract h4 role (Manrope 14/600),
    // not a section H2; pin its authored style here instead.
    expect(
      rules.some(
        (rule) =>
          rule.selector.includes(".ws-cal__period") &&
          rule.body.includes("600 0.875rem/1.25rem var(--que-font-body)"),
      ),
    ).toBe(true);
  });

  it("the collapsed rail keeps its 4.5rem width at 1024-1199px", () => {
    // D1: styles.css:30686 re-declares the rail width as 14.5rem at
    // (0,2,0), beating the collapsed-rail media rule at (0,1,0) — the
    // rail stayed 232px wide while content offset was 5.25rem. The fixes
    // layer must carry the collapsed width at the same specificity.
    const fixes = read("src/styles/dashboard-fixes.css");
    const rules = parseRules(fixes);
    expect(
      rules.some(
        (rule) =>
          rule.selector.includes(".workspace-sidebar-v2") && rule.body.includes("width: 4.5rem"),
      ),
    ).toBe(true);
  });

  it("calendar chips read 24-hour company-local times at 13px or larger", () => {
    // D8: month chips rendered viewer-local 12-hour ("9:37 PM") with 12px
    // service names. The formatter must be 24-hour with an hourCycle, and
    // the service name must sit at the 13px supporting floor, wrapping.
    const lib = read("src/lib/workspace-calendar.ts");
    expect(lib).toContain('hourCycle: "h23"');
    expect(lib).not.toContain('hour: "numeric"');
    const cal = read("src/components/workspace-calendar.tsx");
    // Updated (muse-frontend, 2026-12-02): chips format with the viewed
    // range's timezone - rangeTimezone = data?.timezone ?? companyTimezone -
    // which is the company timezone for the range on screen. The contract
    // (always an explicit company-local zone, never a bare call) is unchanged.
    expect(cal).toContain("formatBookingTime(row.scheduled_at, rangeTimezone)");
    expect(cal).not.toMatch(/formatBookingTime\(row\.scheduled_at\)/);
    const fixes = read("src/styles/dashboard-fixes.css");
    // The base .ws-cal-chip__service rule carries only overflow/ellipsis;
    // the 13px size lives in the .que-workspace override — find that one.
    const service = parseRules(fixes).find((rule) =>
      rule.selector.includes(".que-workspace .ws-cal-chip__service"),
    );
    expect(service).toBeDefined();
    expect(service!.body).toContain("0.8125rem");
  });

  it("the command palette carries no internal STAGED label", () => {
    // D3: the palette rendered "Staged" badges on Communications / QUE
    // Agent / MCP. The contract forbids internal labels such as "STAGED".
    const palette = read("src/components/workspace-command-palette.tsx");
    expect(palette).not.toContain("staged-tag");
    expect(palette).not.toContain(">Staged<");
  });

  it("workline segment values split times from words", () => {
    // D7 tension: one slot carried "14:00" and "Needs human review" at
    // 13px/700 Manrope. Times must read mono 14/500, words 13/400.
    const fixes = read("src/styles/dashboard-fixes.css");
    const rules = parseRules(fixes);
    const time = rules.find((rule) => rule.selector.includes(".workspace-workline__value--time"));
    expect(time).toBeDefined();
    expect(time!.body).toContain("0.875rem");
    expect(time!.body).toMatch(/font-weight:\s*500/);
    expect(time!.body).toContain("var(--que-font-mono)");
    const text = rules.find((rule) => rule.selector.includes(".workspace-workline__value--text"));
    expect(text).toBeDefined();
    expect(text!.body).toContain("0.8125rem");
    expect(text!.body).toMatch(/font-weight:\s*400/);
    const workline = read("src/components/live-workline.tsx");
    expect(workline).toContain("WORKLINE_SEGMENT_VALUE_KIND");
    expect(workline).toContain(
      "workspace-workline__value--${WORKLINE_SEGMENT_VALUE_KIND[segment]}",
    );
  });

  it("the workline Next time uses the shared 24-hour company clock", () => {
    // The retired local formatter rendered viewer-local 12-hour ("3:00 PM")
    // on the staff NEXT chip while every other workspace time reads 24-hour
    // company-local ("15:00"). Both call sites must go through
    // formatAppointmentTime with the company timezone threaded in.
    const workline = read("src/components/live-workline.tsx");
    expect(workline).not.toContain("formatScheduledTime");
    expect(workline).not.toMatch(/hour:\s*"numeric"/);
    expect(workline).toContain("formatAppointmentTime(");
    expect(workline).toContain("companyTimezone");
  });
});

describe("design contract — icon + colour refresh (2026-11-23)", () => {
  it("nav icons shift to Energy on hover/focus, never on the active route", () => {
    // User-directed revision: Energy is the hover/focus icon accent.
    // Resting icons stay ink/muted; the active route's icon stays action
    // blue (the selection signal is unchanged).
    const fixes = read("src/styles/dashboard-fixes.css");
    const rules = parseRules(fixes);
    const hasEnergyShift = (fragment: string) =>
      rules.some(
        (rule) =>
          rule.selector.includes(fragment) &&
          rule.selector.includes("[data-que-icon]") &&
          rule.body.includes("color: var(--que-energy)"),
      );
    for (const fragment of [
      ".workspace-nav-link:not(.is-active):hover",
      ".workspace-nav-link:not(.is-active):focus-visible",
      ".workspace-mobile-dock__link:not(.is-active):hover",
      ".workspace-mobile-dock__link:not(.is-active):focus-visible",
    ]) {
      expect(hasEnergyShift(fragment), `${fragment} shifts its icon to Energy`).toBe(true);
    }
    // No authored rule may paint an active nav icon Energy — the active
    // cue is action blue, in the base stylesheet. The `:not(.is-active)`
    // exclusion in the hover rules contains the ".is-active" substring,
    // so it is stripped before the check.
    const activeEnergy = rules.some((rule) => {
      const withoutNot = rule.selector.replace(/:not\([^)]*\)/g, "");
      return (
        withoutNot.includes(".is-active") &&
        rule.selector.includes("[data-que-icon]") &&
        rule.body.includes("var(--que-energy)")
      );
    });
    expect(activeEnergy, "no rule paints an active nav icon Energy").toBe(false);
    // The account menu button's chevron shifts to Energy on hover/focus.
    // The chevron renders directly inside the button (no wrapper span),
    // so the rule targets its data hook — and the avatar's user icon is
    // a different hook and must not be caught by it.
    const menuChevron = rules.some(
      (rule) =>
        rule.selector.includes('.workspace-menu-button:hover [data-que-icon="chevron-down"]') &&
        rule.body.includes("color: var(--que-energy)"),
    );
    expect(menuChevron, "menu-button hover shifts its chevron to Energy").toBe(true);
  });

  it("icon buttons get the Energy-soft hover wash and the Energy icon shift, except danger", () => {
    const fixes = read("src/styles/dashboard-fixes.css");
    const rules = parseRules(fixes);
    const wash = rules.find((rule) =>
      rule.selector.includes(".workspace-icon-button:not(.workspace-icon-button--danger):hover"),
    );
    expect(wash).toBeDefined();
    expect(wash!.body).toContain("background: var(--que-energy-soft)");
    expect(wash!.body).toContain("var(--que-energy)");
    const shift = rules.some(
      (rule) =>
        rule.selector.includes(
          ".workspace-icon-button:not(.workspace-icon-button--danger):hover [data-que-icon]",
        ) && rule.body.includes("color: var(--que-energy)"),
    );
    expect(shift, "icon-button hover shifts its icon to Energy").toBe(true);
    // The wash also covers the icon-only controls that actually render:
    // the Today date nav and the Calendar prev/next buttons (not the
    // text-only --today button). The workspace-icon-button class has no
    // non-danger instance in the workspace today — its only render is
    // the Staff delete button — so the date nav is the live surface.
    const dateNavWash = rules.some(
      (rule) =>
        rule.selector.includes(".today-date-nav__button:hover") &&
        rule.body.includes("background: var(--que-energy-soft)"),
    );
    expect(dateNavWash, "date-nav button hover paints the Energy wash").toBe(true);
    const calNavWash = rules.some(
      (rule) =>
        rule.selector.includes(".ws-cal__nav-button:not(.ws-cal__nav-button--today):hover") &&
        rule.body.includes("background: var(--que-energy-soft)"),
    );
    expect(calNavWash, "calendar-nav button hover paints the Energy wash").toBe(true);
    const dateNavShift = rules.some(
      (rule) =>
        rule.selector.includes(".today-date-nav__button:hover [data-que-icon]") &&
        rule.body.includes("color: var(--que-energy)"),
    );
    expect(dateNavShift, "date-nav button hover shifts its icon to Energy").toBe(true);
    // The wash is a hover state, not a permanent tile: no resting
    // icon-button rule may carry the Energy-soft background.
    const restingWash = rules.some(
      (rule) =>
        rule.selector.includes(".workspace-icon-button") &&
        !rule.selector.includes(":hover") &&
        !rule.selector.includes(":focus-visible") &&
        rule.body.includes("var(--que-energy-soft)"),
    );
    expect(restingWash, "no resting icon-button rule carries the Energy wash").toBe(false);
  });

  it("the released capacity count reads in deep Live teal", () => {
    // Live mixed 62% toward ink holds 4.9:1 on white at 14px; the live
    // chip's lighter mix does not, so it is not reused here.
    const fixes = read("src/styles/dashboard-fixes.css");
    const released = parseRules(fixes).find((rule) =>
      rule.selector.includes(".today-summary-line__segment--released .today-summary-line__count"),
    );
    expect(released).toBeDefined();
    expect(released!.body).toContain(
      "color: color-mix(in srgb, var(--que-live) 62%, var(--que-ink))",
    );
  });

  it("the confirm toast check reads in completion green", () => {
    const fixes = read("src/styles/dashboard-fixes.css");
    const toastCheck = parseRules(fixes).find((rule) =>
      rule.selector.includes(".workspace-toast-check"),
    );
    expect(toastCheck).toBeDefined();
    expect(toastCheck!.body).toContain("color: var(--que-completion)");
  });
});
