/**
 * Phase 4.1 static audit — the Prism Control shell.
 *
 * Mirrors the Phase 3.x audit pattern: these tests are **build-failing
 * regressions**, not behaviour tests. They read the actual source files and
 * the exported contract, and a drift between the contract, the TeamShell
 * component, and the TODO.md checklist fails the build here. Positive and
 * negative probes are both used — every rule is tested in both directions so
 * a silently relaxed invariant cannot pass.
 *
 * The suite intentionally never imports the component tree: React 19 /
 * TanStack Start components are tested by the existing e2e surface; auditing
 * source text keeps this fast and deterministic.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DAILY_NAV_ORDER,
  DAILY_NAV_PATHS,
  FORBIDDEN_ROOT_IMPORTS_FROM_TEAM,
  FORBIDDEN_TEAM_IMPORTS_FROM_ROOT,
  GLASS_TOKEN_PATTERNS,
  HEADER_CLUSTER_MEMBERS,
  MINERAL_PANEL_CLASS,
  MOBILE_SHEET_INVARIANTS,
  NAV_GROUP_ORDER,
  PRELOAD_POLICY,
  PRISM_SHELL_CONTRACT_VERSION,
  ROOT_SHELL_FILES,
  SPACING_GRID,
  WORKSPACE_NAVIGATION_MODES,
  TEAM_SHELL_FILES,
  validateNavOrder,
} from "@/lib/prism-shell";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

/** TeamShell source — re-read per section so line numbers stay stable. */
const shellSource = () => read("src/components/team-shell.tsx");

/* ---------------------------------------------------------------------------
 * 1. Contract identity.
 * --------------------------------------------------------------------------- */

describe("PRISM_SHELL_CONTRACT_VERSION", () => {
  it("declares the 5.0.0 version", () => {
    expect(PRISM_SHELL_CONTRACT_VERSION).toBe("5.0.0");
  });

  it("is pinned inside the contract source header", () => {
    const source = read("src/lib/prism-shell.ts");
    expect(source).toMatch(/PRISM_SHELL_CONTRACT_VERSION\s*=\s*"5\.0\.0"/);
  });

  it("TODO.md retains the current Phase 4 delivery plan", () => {
    const todo = read("TODO-PHASES-1-12.md");
    expect(todo).toContain("## 4. Phase 4 —");
    expect(todo).toContain("IN PROGRESS / FIXED-LOCAL");
  });
});

/* ---------------------------------------------------------------------------
 * 2. Navigation modes — fixed desktop rail, labelled mobile sheet.
 *    Hover must never reveal a hidden or intermediate state.
 * --------------------------------------------------------------------------- */

describe("workspace navigation modes", () => {
  const teamShell = read("src/components/team-shell.tsx");
  const sidebar = read("src/components/workspace-sidebar-v2.tsx");

  it("exposes the deliberate fixed-rail and mobile-sheet modes", () => {
    expect([...WORKSPACE_NAVIGATION_MODES]).toEqual(["fixed-desktop-rail", "mobile-sheet"]);
  });

  it("ships a dedicated stable desktop rail plus an explicit mobile Sheet", () => {
    expect(sidebar).toContain('className="workspace-sidebar-v2"');
    expect(sidebar).toContain("<Sheet open={navigationOpen}");
  });

  it("never registers mouseenter/hover handlers that could create a hidden rail state", () => {
    expect(sidebar).not.toMatch(/onMouseEnter=/);
    expect(sidebar).not.toMatch(/onMouseOver=/);
  });

  it("gives the mobile Sheet an accessible navigation label", () => {
    expect(sidebar).toContain("<SheetContent");
    expect(sidebar).toContain('aria-label="Workspace navigation"');
  });

  it("opens and closes the mobile sheet through an explicit button", () => {
    expect(teamShell).toContain("setMobileNavigationOpen(true)");
    expect(teamShell).toContain("setMobileNavigationOpen(false)");
  });

  it("provides a negative probe: an unsupported navigation mode must fail", () => {
    expect(() => {
      expect(WORKSPACE_NAVIGATION_MODES).toContain("hover-expand");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 3. Shell separation — TeamShell never shares RootShell components, tokens,
 *    or navigation; RootShell never imports team surfaces.
 * --------------------------------------------------------------------------- */

describe("shell separation", () => {
  const teamShell = read("src/components/team-shell.tsx");
  const rootShell = read("src/components/root-shell.tsx");

  it("records the dedicated team-shell file set", () => {
    expect([...TEAM_SHELL_FILES]).toEqual(["src/components/team-shell.tsx"]);
    expect([...ROOT_SHELL_FILES]).toEqual(["src/components/root-shell.tsx"]);
  });

  it("team shell never imports root-shell surfaces", () => {
    for (const target of FORBIDDEN_TEAM_IMPORTS_FROM_ROOT) {
      const pattern = new RegExp(`from\\s+["']@/components/${target}["']`);
      expect(teamShell).not.toMatch(pattern);
    }
  });

  it("root shell never imports team-shell surfaces", () => {
    for (const target of FORBIDDEN_ROOT_IMPORTS_FROM_TEAM) {
      const pattern = new RegExp(`from\\s+["']@/components/${target}["']`);
      expect(rootShell).not.toMatch(pattern);
    }
  });

  it("root navigation never enters the team shell", () => {
    // Marketing navigation lives only in the root shell lineage: the
    // dedicated SiteNav component and the root shell's inline nav block.
    const navImports = [/from\s+["']@\/components\/site-nav["']/, /from\s+["'].\/site-nav["']/];
    for (const pattern of navImports) {
      expect(teamShell).not.toMatch(pattern);
    }
    expect(read("src/components/site-nav.tsx")).toMatch(/export function SiteNav/);
    // The root shell must carry marketing navigation (its own inline nav), so
    // marketing surfaces always have navigation while the workspace never
    // borrows it.
    expect(rootShell).toMatch(/export function RootShell/);
    // The whole authenticated route tree must stay clear of marketing nav.
    for (const route of ["_authenticated/dashboard.tsx", "_authenticated/staff.tsx"]) {
      for (const pattern of navImports) {
        expect(read(`src/routes/${route}`)).not.toMatch(pattern);
      }
    }
  });

  it("the dedicated TeamShell export still exists and is imported by workspace routes", () => {
    expect(teamShell).toMatch(/export function TeamShell/);
    for (const route of ["dashboard.tsx", "staff.tsx"]) {
      expect(read(`src/routes/_authenticated/${route}`)).toContain("TeamShell");
    }
  });

  it("negative probe: importing root-shell in the team shell must fail", () => {
    expect(() => {
      expect(teamShell).toMatch(/from\s+["']@\/components\/root-shell["']/);
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 4. Navigation order — daily work leads.
 * --------------------------------------------------------------------------- */

describe("navigation order", () => {
  const teamShell = read("src/components/team-shell.tsx");
  const sidebar = read("src/components/workspace-sidebar-v2.tsx");

  it("pins the daily-work sequence exactly", () => {
    // Owner-directed Stitch composition (2026-12-13): Daily work — Home,
    // Calendar, Bookings, Recovery — then Catalog & people — Services,
    // Customers, Team, Availability. Locations/Reports left primary nav.
    expect(DAILY_NAV_PATHS).toEqual([
      "/dashboard",
      "/dashboard/calendar",
      "/dashboard/bookings",
      "/dashboard/recovery",
      "/dashboard/services",
      "/dashboard/customers",
      "/dashboard/staff",
      "/dashboard/availability",
    ]);
  });

  it("lists the Work group first, then Business / Growth / System", () => {
    expect([...NAV_GROUP_ORDER]).toEqual(["Work", "Business", "Growth", "System"]);
  });

  it("orders the component's raw link list through the contract helper", () => {
    expect(teamShell).toContain("orderNavLinks(teamLinks)");
  });

  it("declares every daily path in the component's link table", () => {
    for (const entry of DAILY_NAV_ORDER) {
      expect(teamShell).toContain(`to: "${entry.to}"`);
      expect(teamShell).toContain(`label: "${entry.label}"`);
    }
  });

  it("imports the governing daily-order constant (keeps drift visible)", () => {
    expect(teamShell).toContain("DAILY_NAV_ORDER");
  });

  it("validateNavOrder accepts the daily-first arrangement", () => {
    const ordered = [
      { to: "/dashboard", group: "Work" as const },
      { to: "/dashboard/calendar", group: "Work" as const },
      { to: "/dashboard/bookings", group: "Work" as const },
      { to: "/dashboard/recovery", group: "Work" as const },
      { to: "/dashboard/services", group: "Business" as const },
      { to: "/dashboard/customers", group: "Business" as const },
      { to: "/dashboard/staff", group: "Business" as const },
      { to: "/dashboard/availability", group: "Business" as const },
    ];
    expect(validateNavOrder(ordered)).toEqual({ ok: true });
  });

  it("validateNavOrder rejects a Business-first arrangement", () => {
    const inverted = [
      { to: "/dashboard/staff", group: "Business" as const },
      { to: "/dashboard", group: "Work" as const },
      { to: "/dashboard/calendar", group: "Work" as const },
      { to: "/dashboard/bookings", group: "Work" as const },
      { to: "/dashboard/recovery", group: "Work" as const },
      { to: "/dashboard/services", group: "Business" as const },
      { to: "/dashboard/customers", group: "Business" as const },
      { to: "/dashboard/availability", group: "Business" as const },
    ];
    const result = validateNavOrder(inverted);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.expectedTo).toBe("/dashboard");
      expect(result.actualTo).toBe("/dashboard/staff");
    }
  });

  it('retains preload="intent" on team navigation links', () => {
    // Phase 4.1 pinned the policy on the rail nav links and the context
    // menu's customer entry. Phase 4.3 consolidated the two 4.1 menu entries
    // into one governed persona-authority customer link, so this probe now
    // pins the two sanctioned sources: the nav map and the customer menu
    // entry — each must still carry the intent preload policy.
    const matches = sidebar.match(/preload="intent"/g);
    expect(matches).not.toBeNull();
    // Follow-up-6 (g): the count was 2 while the sidebar footer utility was
    // a router Link; the utility is now a plain anchor + navigate (it must
    // never carry aria-current), and a plain anchor carries no preload —
    // the same trade-off the brand block and the mobile dock already make.
    // The sanctioned sources stay two: the nav map here, and the customer
    // menu entry pinned on teamShell below.
    expect(matches!.length).toBeGreaterThanOrEqual(1);
    // Both sanctioned anchors keep the policy — the nav map covers the daily
    // set, and the customer menu entry covers the only customer surface the
    // workspace exposes.
    expect(teamShell).toMatch(/to="\/account\/bookings"[\s\S]{0,120}?preload="intent"/);
    expect(sidebar).toContain('preload="intent"');
    expect(sidebar).toContain("workspace-nav-link");
  });

  it("negative probe: moving Customers before Calendar must fail validateNavOrder", () => {
    const wrong = [
      { to: "/dashboard", group: "Work" as const },
      { to: "/dashboard/customers", group: "Work" as const },
      { to: "/dashboard/calendar", group: "Work" as const },
    ];
    expect(validateNavOrder(wrong).ok).toBe(false);
  });
});

/* ---------------------------------------------------------------------------
 * 5. Header cluster — identity, role, account control, live signal.
 * --------------------------------------------------------------------------- */

describe("header cluster", () => {
  const teamShell = read("src/components/team-shell.tsx");

  it("pins the three governed cluster members", () => {
    // Phase C: status pills left the header. Step 2 moved the page's single
    // primary action (New booking on Today) into the Today page header, so
    // the shell cluster is three members and the page header owns the action.
    // Status lives in a status card inside the page content.
    expect([...HEADER_CLUSTER_MEMBERS]).toEqual([
      "company-identity",
      "active-role",
      "account-profile-control",
    ]);
  });

  it("declares the cluster membership on the main region", () => {
    expect(teamShell).toContain(
      'data-cluster="company-identity,active-role,account-profile-control"',
    );
  });

  it("renders no status pill in the header (chip and workline strip moved to content)", () => {
    expect(teamShell).not.toContain("WorkspaceStatusChip");
    expect(teamShell).not.toContain("LiveWorkline");
    expect(teamShell).not.toContain("workspace-workline-wrap");
  });

  it("carries no primary action in the shell — Today owns it (step 2)", () => {
    // Step 2: the single primary action (New booking) lives in the Today
    // page header, resolved from the deck payload. The shell must not render
    // a competing Book control or resolve a primary company. Owner Stitch
    // shell (docs/handoffs/codex.md implementation table) adds one governed
    // exception: the icon-only Quick-add link in the Owner topbar, rendered
    // only when navigation is ready and the route is authorized. It is a
    // utility affordance, not a second primary action.
    expect(teamShell).not.toContain('data-cluster-member="primary-action"');
    expect(teamShell).not.toContain('to="/u/$slug/book"');
    expect(teamShell).toContain('aria-label="Quick add booking"');
    expect(teamShell).toContain('canNavigateTo("/dashboard/bookings/new")');
    expect(teamShell).not.toContain("getMyPrimaryCompany");
    const deck = read("src/components/decision-deck.tsx");
    expect(deck).toContain('data-cluster-member="primary-action"');
    expect(deck).toContain('to="/dashboard/bookings/new"');
  });

  it("keeps the shell free of duplicate management labels", () => {
    const sidebar = read("src/components/workspace-sidebar-v2.tsx");
    expect(sidebar).toContain("Workspace menu");
    expect(sidebar).not.toContain("modeLabel");
    expect(teamShell).not.toContain("Manage workspace");
  });

  it("binds company identity to the authorized envelope without a generic name", () => {
    expect(teamShell).toContain('envelope?.companyName?.trim() ?? ""');
    expect(teamShell).toMatch(
      /workspace-topbar__mobile-identity[^>]*>\s*\{companyIdentityLabel\}\s*<\/span>/,
    );
    expect(teamShell).toContain("companyIdentityLabel={companyIdentityLabel}");
  });

  it("declares the Stitch source list in rail order", () => {
    const recovery = teamShell.indexOf('to: "/dashboard/recovery"');
    const services = teamShell.indexOf('to: "/dashboard/services"');
    const customers = teamShell.indexOf('to: "/dashboard/customers"');
    expect(recovery).toBeGreaterThan(-1);
    expect(services).toBeGreaterThan(recovery);
    expect(customers).toBeGreaterThan(services);
  });

  it("keeps account/profile control with a separate sign-out (never inside a persona switcher)", () => {
    expect(teamShell).toContain("workspace-account-menu");
    expect(teamShell).toContain("function signOut");
  });

  it("negative probe: a cluster member may not be renamed silently", () => {
    expect(() => {
      expect(HEADER_CLUSTER_MEMBERS).toContain("switch-mode");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 6. Mobile sheet — focus trap, return focus, route announcement, scroll lock.
 * --------------------------------------------------------------------------- */

describe("mobile sheet invariants", () => {
  const teamShell = read("src/components/team-shell.tsx");

  it("pins the four governed sheet invariants", () => {
    expect([...MOBILE_SHEET_INVARIANTS]).toEqual([
      "focus-trap",
      "return-focus-to-trigger",
      "route-change-announcement",
      "scroll-lock-no-shift",
    ]);
  });

  it("trap: cycles Tab from last focusable to first and Shift+Tab back", () => {
    expect(teamShell).toContain("event.shiftKey && document.activeElement === firstItem");
    expect(teamShell).toContain("event.preventDefault()");
  });

  it("return focus: restores the previous focus on close", () => {
    expect(teamShell).toContain("previousFocus?.focus()");
    expect(teamShell).toContain("document.activeElement instanceof HTMLElement");
  });

  it("scroll lock: sets overflow hidden on open and restores the previous value", () => {
    expect(teamShell).toContain('document.body.style.overflow = "hidden"');
    expect(teamShell).toContain("document.body.style.overflow = previousOverflow");
  });

  it("scroll lock without shift: overflow style is the only change (no class/gutter swap)", () => {
    // The lock mutates the body overflow style only — swapping classes or
    // scrollbar-gutter values moves content and causes layout shift.
    expect(teamShell).not.toMatch(/scrollbar-gutter/);
    expect(teamShell).not.toMatch(/className.*overflow-hidden.*body/);
  });

  it("route changes are announced through the route announcer", () => {
    expect(teamShell).toContain("WorkspaceRouteAnnouncer");
    const announcer = read("src/components/workspace-route-announcer.tsx");
    expect(announcer).toContain("aria-live");
  });

  it("the sheet is a modal dialog with an accessible close", () => {
    const sidebar = read("src/components/workspace-sidebar-v2.tsx");
    expect(sidebar).toContain("<SheetContent");
    expect(sidebar).toContain('aria-label="Workspace navigation"');
    expect(teamShell).toContain("aria-expanded={mobileNavigationOpen}");
  });

  it("closes on Escape and returns focus to the menu trigger", () => {
    expect(teamShell).toContain('event.key !== "Escape"');
  });

  it("negative probe: removing previousFocus restore must fail the trap rule", () => {
    expect(() => {
      expect(teamShell).toContain("previousFocus?.blur()");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 7. Mineral panels — no glass containers in content regions.
 * --------------------------------------------------------------------------- */

describe("mineral panel surfaces", () => {
  it("pins the sanctioned panel class name", () => {
    expect(MINERAL_PANEL_CLASS).toBe("workspace-panel");
  });

  it("ships the mineral-panel stylesheet rules", () => {
    const css = read("src/styles.css");
    expect(css).toContain(".workspace-mineral-panel {");
    expect(css).toContain(".workspace-mineral-panel__rule {");
  });

  it("forbids heavy glass backdrops inside the team shell's content areas", () => {
    const teamShell = read("src/components/team-shell.tsx");
    for (const token of GLASS_TOKEN_PATTERNS) {
      // The top bar may stay material; the main content region may not carry
      // large backdrop-blur utilities at all.
      const mainRegion = teamShell.slice(teamShell.indexOf('id="workspace-main"'));
      expect(mainRegion).not.toContain(token);
    }
  });

  it("top bar is a material (paper) surface, not glass", () => {
    const css = read("src/styles.css");
    // The rail/top bar paper rule documents the material language.
    expect(css).toContain(".workspace-rail--material {");
  });

  it("negative probe: backdrop-blur-xl in the main region must fail", () => {
    const teamShell = read("src/components/team-shell.tsx");
    const mainRegion = teamShell.slice(teamShell.indexOf('id="workspace-main"'));
    expect(() => {
      expect(mainRegion).toContain("backdrop-blur-xl");
    }).toThrow();
  });
});

/* ---------------------------------------------------------------------------
 * 8. Spacing grid — no arbitrary values.
 * --------------------------------------------------------------------------- */

describe("explicit spacing grid", () => {
  const teamShell = shellSource();

  it("pins the sanctioned space steps", () => {
    expect([...SPACING_GRID.spaceStepsRem]).toEqual([
      0, 0.25, 0.375, 0.5, 0.625, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4, 6, 8,
    ]);
  });

  it("pins desktop and mobile padding steps (2rem / 1rem main grid)", () => {
    expect(SPACING_GRID.mainPaddingDesktopRem).toBe(2);
    expect(SPACING_GRID.mainPaddingMobileRem).toBe(1);
  });

  it("team shell main region uses the governed grid classes, not arbitrary values", () => {
    // p-4 = 1rem mobile, lg:p-8 = 2rem desktop — the exact grid steps.
    expect(teamShell).toContain("workspace-main-grid");
  });

  it("the shell stylesheet exposes the main-region grid", () => {
    const css = read("src/styles.css");
    expect(css).toContain(".workspace-main-grid {");
    expect(css).toMatch(/@media \(min-width: 1024px\)/);
  });

  it("rejects arbitrary bracket values across the authenticated workspace", () => {
    const files = [
      "src/components/team-shell.tsx",
      "src/routes/_authenticated/root.tsx",
      "src/routes/_authenticated/dashboard.tsx",
    ];
    for (const file of files) {
      const source = read(file);
      // Arbitrary *numeric* values (px/rem angles) are forbidden. Bracket
      // references to sanctioned design tokens (e.g. var(--ws-…)) and fluid
      // min()/clamp()/calc() widths remain allowed. Comment lines are
      // excluded because the audit's own prose demonstrates the notation.
      const codeLines = source
        .split("\n")
        .map((line) => line.replace(/\/\/.*/, "").replace(/\/\*.*?\*\//g, " "))
        .join("\n");
      const forbidden = /\b(?:p|w|shadow)-\[(?!min\(|clamp\(|calc\(|var\()/;
      expect(codeLines).not.toMatch(forbidden);
    }
  });

  it("negative probe: a sanctioned utility like p-4 must still pass the arbitrary check", () => {
    expect("p-4 lg:p-8").not.toMatch(/\bp-\[\d/);
  });
});

/* ---------------------------------------------------------------------------
 * 9. Preload policy.
 * --------------------------------------------------------------------------- */

describe("preload policy", () => {
  it("pins the intent preload policy", () => {
    expect(PRELOAD_POLICY).toBe("intent");
  });

  it("team navigation applies the policy", () => {
    const teamShell = read("src/components/team-shell.tsx");
    expect(teamShell).toContain('preload="intent"');
  });
});

describe("Phase 4.1 source-of-truth evidence", () => {
  it("ships the Prism Control shell source-of-truth document", () => {
    const document = read("docs/prism-shell-source-of-truth.md");
    expect(document).toContain("PRISM_SHELL_CONTRACT_VERSION 5.0.0");
    expect(document).toContain("Home, Calendar, Bookings, Recovery");
    expect(document).toContain("TeamShell");
    expect(document).toContain("mobile navigation");
  });

  it("keeps the recovery extraction notes beside the implementation evidence", () => {
    const notes = read("docs/phase-4-1-recovery-plan-notes.md");
    expect(notes).toContain("Build the Prism Control shell");
    expect(notes).toContain("Phase 4.2 immediately below");
  });
});
