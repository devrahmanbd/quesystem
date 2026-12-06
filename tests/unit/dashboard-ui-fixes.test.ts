/**
 * Dashboard UI fixes (Phase C) — static pins for the responsive repairs.
 *
 * Follows the repo's audit-test pattern (source-text probes): the defect-1
 * CSS fix, the calendar route's primary view, and the billing label fix
 * are pinned here so a later stylesheet re-layering cannot silently
 * reintroduce the 641–767px crush or the raw feature keys.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AgendaInsights } from "@/components/owner-performance";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

/** Probes only code lines — comments (JSDoc, //, CSS block) are stripped. */
const codeOnly = (source: string): string =>
  source
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (trimmed === "") return false;
      if (trimmed.startsWith("* ") || (trimmed.startsWith("*") && !trimmed.startsWith("*/")))
        return false;
      if (trimmed.startsWith("/*") || trimmed.startsWith("//")) return false;
      return true;
    })
    .join("\n");

describe("dashboard UI fixes", () => {
  it("distinguishes unavailable status counts from an authoritative empty day", () => {
    const base = { schedule: null, showSchedule: false, loading: false };
    const unavailable = renderToStaticMarkup(
      createElement(AgendaInsights, { ...base, counts: null }),
    );
    expect(unavailable).toContain("Complete status counts are unavailable for this day.");
    expect(unavailable).not.toContain("No appointments on this day.");

    const counts = { confirmed: 0, pending: 0, completed: 0, cancelled: 0, no_show: 0 };
    const empty = renderToStaticMarkup(createElement(AgendaInsights, { ...base, counts }));
    expect(empty).toContain("No appointments on this day.");
    expect(empty).not.toContain("Complete status counts are unavailable");
  });

  it("the decision card wraps at 767px, pairing the full-width button with wrapping", () => {
    const css = read("src/styles/dashboard-fixes.css");
    const mq767 = css.slice(css.indexOf("@media (max-width: 767px)"));
    expect(mq767).toContain(".que-workspace .workspace-decision");
    expect(mq767).toContain("flex-wrap: wrap");
  });

  it("the decision text column keeps a readable minimum so it can never crush to 0px", () => {
    const css = read("src/styles/dashboard-fixes.css");
    expect(css).toContain(".que-workspace .workspace-decision > .min-w-0.flex-1");
    expect(css).toContain("min-width: min(16rem, 100%)");
  });

  it("the dashboard layout loads the fixes stylesheet for every dashboard route", () => {
    const layout = read("src/routes/_authenticated/dashboard.tsx");
    expect(layout).toContain("dashboard-fixes.css?url");
    expect(layout).toContain('rel: "stylesheet"');
  });

  it("the calendar page leads with the month grid and keeps sync under a tab", () => {
    const page = read("src/routes/_authenticated/-dashboard.calendar-page.tsx");
    expect(page).toContain("WorkspaceCalendar");
    expect(page).toContain("Sync settings");
    expect(page).toContain("CalendarIntegrations");
    // The grid is the default tab, not the sync panel.
    expect(page.indexOf("WorkspaceCalendar")).toBeLessThan(
      page.indexOf("CalendarIntegrationsLazy"),
    );
    // The route shell itself stays thin (the perceived-speed audit caps
    // shells at 50 code lines) and lazy-loads the page.
    const shell = read("src/routes/_authenticated/dashboard.calendar.tsx");
    expect(shell).toContain("CalendarPage");
    expect(shell).toContain("lazyRouteComponent");
  });

  it("the billing page renders feature labels, never raw feature keys", () => {
    const billing = read("src/routes/_authenticated/dashboard.billing.tsx");
    expect(billing).toContain("planFeatureLabel(k)");
    expect(billing).not.toContain("{k}:");
  });

  it("the book page uses the design-system accent, a real step indicator, and no seconds", () => {
    const book = read("src/routes/u.$slug.book.tsx");
    // Accent contract updated (muse-frontend, 2026-12-02): the book page
    // no longer hardcodes the retired Phase-C accent #3e63dd. It injects
    // the TENANT accent through BrandStyle - getBookingConfig selects
    // companies.accent_color, falling back to DEFAULT_TENANT_ACCENT -
    // the same mechanism as the tenant shell and profile page, verified
    // live in the browser (Slice A). The retired palette must not return.
    expect(book).toContain("BrandStyle");
    expect(book).toContain("DEFAULT_TENANT_ACCENT");
    expect(book).not.toContain("#3e63dd");
    // Numbered steps with a connecting line, not slash-separated text.
    expect(book).toContain('aria-label="Booking progress"');
    expect(book).toContain("rounded-full border");
    expect(book).toContain("h-px flex-1");
    expect(book).not.toContain("{i + 1}. {t(`book.step.${s}` as any)}");
    // Event dates without seconds.
    expect(book).toContain("fmtDateTime(s.event_start_at)");
    expect(book).not.toContain("new Date(s.event_start_at).toLocaleString()");
  });

  it("the public shell Book Now button has no double ring, and the chat launcher is brand blue", () => {
    const shell = read("src/components/public/tenant-public-shell.tsx");
    expect(shell).not.toContain("ring-2 ring-primary ring-offset-2 ring-offset-background");
    const chat = read("src/components/ai/support-chat-widget.tsx");
    expect(chat).toContain("rounded-full bg-[#2459F3]");
  });

  it("billing cards align CTAs and offer a real upgrade path", () => {
    const billing = read("src/routes/_authenticated/dashboard.billing.tsx");
    // Equal-height cards with the CTA pinned to the bottom.
    expect(billing).toContain("flex flex-col rounded-xl border p-5");
    expect(billing).toContain("mt-auto pt-4");
    // The plan CTA is never washed out by disabled opacity (the old
    // plan button carried disabled:opacity-50; the new one is solid).
    expect(billing).not.toContain(
      "mt-4 w-full rounded-md border border-border px-3 py-2 text-xs disabled:opacity-50",
    );
    expect(billing).toContain("disabled:cursor-default");
    // The current plan is a selected-pattern span (soft tint + ring),
    // never a dark button with washed-out blue text.
    expect(billing).toContain("workspace-billing-plan__current");
    expect(billing).not.toContain("bg-foreground text-background");
    // Pro/Premium choose, Enterprise contacts sales — both record a tenant
    // ticket (Stripe is parked, so no payment is taken by this action).
    expect(billing).toContain("createTenantTicket");
    expect(billing).toContain("Choose ${p.name}");
    expect(billing).toContain("Contact sales");
    expect(billing).toContain("Plan upgrade request: ${p.name}");
    expect(billing).toContain("Requested ✓");
    // A failed billing-portal open is an honest toast, not a silent no-op.
    expect(billing).toContain("The billing portal isn't available yet");
  });

  it("the shell carries no header status pill and no primary action — Today owns it", () => {
    // Step 2: the single primary action (New booking) lives in the Today
    // page header, resolved from the deck payload. The shell topbar carries
    // neither a status pill nor a competing Book control.
    const shell = read("src/components/team-shell.tsx");
    expect(shell).not.toContain("WorkspaceStatusChip");
    expect(shell).not.toContain("LiveWorkline");
    expect(shell).not.toContain('data-cluster-member="primary-action"');
    expect(shell).not.toContain('to="/u/$slug/book"');
    const deck = read("src/components/decision-deck.tsx");
    expect(deck).toContain('data-cluster-member="primary-action"');
    expect(deck).toContain("New booking");
  });

  it("the Today link is exact-active so it cannot stay highlighted on sub-routes", () => {
    // Root cause of the sidebar double-active: TanStack marks a
    // /dashboard link active (aria-current="page") on every
    // /dashboard/* route, and the workspace CSS highlights any
    // [aria-current="page"] route link. Exact matching confines the
    // Today highlight to /dashboard itself. The sidebar RouteList is
    // the ONLY place that may emit aria-current (see the
    // single-current-item test below); the dock's copy of the same
    // exact-active options is gone with its router Links.
    const sidebar = read("src/components/workspace-sidebar-v2.tsx");
    expect(sidebar).toContain(
      'activeOptions={link.to === "/dashboard" ? { exact: true } : undefined}',
    );
    // The brand block is a plain anchor home, never a router Link: a
    // TanStack Link forces aria-current="page" on /dashboard itself,
    // duplicating the Today item (harness check (i) counts
    // document-wide). It navigates client-side via navigate().
    expect(sidebar).toContain('className="workspace-sidebar-v2__identity"');
    expect(sidebar).toContain('navigate({ to: "/dashboard" })');
    expect(sidebar).not.toContain("activeOptions={{ exact: true }}");
    const shell = read("src/components/team-shell.tsx");
    expect(shell).not.toContain("aria-current");
  });

  it("exactly one aria-current may exist in the dashboard chrome: the sidebar route link", () => {
    // Harness check (i) counts [aria-current="page"] document-wide, so
    // every duplicate — mobile dock, brand block, calendar tabs, intent
    // prefetcher — fails it even though the sidebar itself was correct.
    // A TanStack Link forces aria-current on its active route, so the
    // duplicates cannot be router Links at all: the dock and brand are
    // plain anchors + navigate, the tabs are buttons, the prefetcher is
    // plain anchors. Count the JSX expression form (aria-current={...});
    // prose mentions in comments use aria-current="page" and do not count.
    const countCurrent = (source: string) => (source.match(/aria-current=\{/g) || []).length;
    const sidebar = read("src/components/workspace-sidebar-v2.tsx");
    expect(countCurrent(sidebar)).toBe(1);
    expect(sidebar).toContain('aria-current={active ? "page" : undefined}');
    expect(countCurrent(read("src/components/team-shell.tsx"))).toBe(0);
    expect(countCurrent(read("src/routes/_authenticated/-dashboard.calendar-page.tsx"))).toBe(0);
    expect(countCurrent(read("src/components/intent-prefetcher.tsx"))).toBe(0);
    expect(read("src/components/intent-prefetcher.tsx")).not.toContain("@tanstack/react-router");
    // The bookings When column is operational data: JetBrains Mono 14/500
    // tabular (Workspace Design contract — the old "never monospace"
    // direction and its harness check (e) are superseded).
    const css = read("src/styles.css");
    const ruleStart = css.indexOf(".workspace-booking-table td:first-child");
    expect(ruleStart).toBeGreaterThan(-1);
    const rule = css.slice(ruleStart, css.indexOf("}", ruleStart));
    expect(rule).toContain("font-family: var(--que-font-mono)");
    expect(rule).toContain("font-size: 0.875rem");
    expect(rule).toContain("font-weight: 500");
    expect(rule).toContain("font-variant-numeric: tabular-nums");
  });

  it("navigation shows the pending skeleton immediately, never the previous page", () => {
    const router = read("src/router.tsx");
    expect(router).toContain("defaultPendingMs: 0");
    const layout = read("src/routes/_authenticated/dashboard.tsx");
    expect(layout).toContain("pendingMs: 0");
  });

  it("the content column is centred at a max width and the stray underlines are gone", () => {
    const css = read("src/styles/dashboard-fixes.css");
    expect(css).toContain(".que-workspace .workspace-route-content");
    expect(css).toContain("max-width: 80rem");
    expect(css).toContain("margin-inline: auto");
    expect(css).toContain(".que-workspace .workspace-topbar::after");
    expect(css).toContain(".que-workspace .workspace-daily-actions::after");
    expect(css).toContain("content: none");
  });

  it("Today never flashes the empty schedule while the deck query is still loading", () => {
    const deck = read("src/components/decision-deck.tsx");
    // While loading the DeckSkeleton is the only loading surface: the run
    // sheet — and with it the "No work scheduled yet" empty state and the
    // "0 schedule rows" counter — renders only once the query has resolved.
    expect(deck).toContain("!isLocalVisualFixture && isLoading && <DeckSkeleton />");
    expect(deck).toContain("{!isLoading && (");
    // Step 3: the time-based schedule renders only once the query resolved.
    expect(deck).toContain("<TodaySchedule");
    // A failed schedule query surfaces its own error state with retry,
    // never the genuine empty state.
    expect(deck).toContain("error={scheduleError}");
    expect(deck).toContain("onRetry={() => void refetchSchedule()}");
    // The genuine empty state itself stays, gated behind resolved rows.
    expect(deck).toContain("No work scheduled yet");
  });

  it("Today never presents approximated counts: the banner is gone and failures surface honestly", () => {
    const deck = read("src/components/decision-deck.tsx");
    expect(deck).not.toContain("are approximated because part of the data service");
    expect(deck).not.toContain("workspace-surface--partial");
    // The counts failure shows the decision error surface; the schedule
    // failure shows the run sheet's own error state with retry.
    expect(deck).toContain("deck?.primaryFailed");
    expect(deck).toContain("sheetFailed");
    expect(deck).toContain("Schedule couldn&apos;t load");
    const server = read("src/lib/decision-deck.functions.ts");
    expect(server).toContain("primaryFailed");
    expect(server).toContain("sheetFailed: sheetPartial");
    const contract = read("src/lib/decision-deck.ts");
    expect(contract).toContain('"primaryFailed"');
    expect(contract).toContain('"sheetFailed"');
  });

  it("Today has no broken image, no L-bracket, and no truncation in the run sheet", () => {
    const deck = read("src/components/decision-deck.tsx");
    expect(deck).not.toContain("manus-storage");
    expect(deck).not.toContain("workspace-atlas-evidence__line");
    expect(deck).not.toContain("truncate font-semibold");
    expect(deck).not.toContain("mt-0.5 truncate");
  });

  it("Today surfaces degraded data as a full status card inside the content", () => {
    const deck = read("src/components/decision-deck.tsx");
    expect(deck).toContain("workspace-deck__status");
    expect(deck).toContain("healthState.kind");
    expect(deck).toContain("refreshWorkspace");
    const css = read("src/styles/dashboard-fixes.css");
    expect(css).toContain(".workspace-deck__status");
  });

  it("there are no quick actions at all — the summary line and attention queue are the surfaces (step 2)", () => {
    // Step 2: DailyActions is gone with the decision lead. The only
    // post-schedule surfaces are the day-summary line and the Needs
    // attention queue; no action row competes with the schedule.
    const deck = read("src/components/decision-deck.tsx");
    expect(deck).not.toContain("DailyActions");
    expect(deck).not.toContain("workspace-daily-action");
    expect(deck).toContain("today-summary-line");
    expect(deck).toContain("Needs attention");
    // The "Next confirmed" L-bracket removal stays pinned.
    const css = read("src/styles/dashboard-fixes.css");
    expect(css).toContain(".que-workspace .workspace-atlas-evidence__next");
  });

  it("keeps route titles in the page and groups the sidebar with labelled navigation", () => {
    const shell = read("src/components/team-shell.tsx");
    expect(shell).not.toContain("workspace-topbar__route");
    expect(shell).not.toContain("activeRouteLabel");
    expect(shell).toContain("workspace-topbar__mobile-identity");
    const sidebar = read("src/components/workspace-sidebar-v2.tsx");
    expect(sidebar).not.toContain("workspace-sidebar-v2__group-heading");
    expect(sidebar).toContain('className="workspace-sidebar-v2__group-label" aria-hidden="true"');
    expect(sidebar).toContain("groupDetails");
    expect(sidebar).toContain("aria-label={details.label}");
    // Narrow rail: 14.5rem sidebar, matching content offsets.
    const css = read("src/styles.css");
    expect(css).toContain("width: 14.5rem");
    expect(css).toContain("padding-left: 15.25rem");
    // The active state has no left bar: half a dozen historic layers
    // re-add it (inset shadows, ::before/::after markers), so the fixes
    // layer — loaded last — removes them all with more specific selectors.
    const fixes = read("src/styles/dashboard-fixes.css");
    expect(fixes).toContain(
      ".que-workspace .workspace-sidebar-v2__nav .workspace-sidebar-v2__route.is-active::before",
    );
    expect(fixes).toContain("content: none !important");
  });

  it("Add feed always shows its label, even while the form is incomplete", () => {
    const integrations = read("src/routes/_authenticated/-dashboard.calendar-integrations.tsx");
    expect(integrations).toContain("Add feed");
    expect(integrations).toContain(
      'variant={saving || !staffId || !label || !url ? "outline" : "default"}',
    );
  });

  it("Bookings shows the count as a badge, dates without seconds, and named lifecycle rows", () => {
    const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");
    expect(bookings).toContain("workspace-count-badge");
    expect(bookings).not.toContain("font-mono text-base font-semibold");
    expect(bookings).not.toContain("new Date(r.scheduled_at).toLocaleString()");
    // 24-hour, like Today (contract: one consistent time presentation).
    expect(bookings).toContain('month: "short",');
    expect(bookings).toContain('day: "numeric",');
    expect(bookings).toContain('hour: "2-digit",');
    expect(bookings).toContain('minute: "2-digit",');
    expect(bookings).toContain('hourCycle: "h23"');
    expect(bookings).toContain('{r.customer_name || "Customer booking"}');
    expect(bookings).toContain("event.customerName");
    expect(bookings).toContain("event.serviceName");
    expect(bookings).toContain("workspace-booking-operations__event-name");
    const ops = read("src/lib/booking-operations.functions.ts");
    // Follow-up: the lifecycle signal reads the event ledger so each row
    // carries its own event time — it used to read bookings.updated_at,
    // whose batch stamp rendered as one shared timestamp on every row.
    expect(ops).toContain(
      'select("created_at, next_status, booking:bookings(customer_name, service:services(name))")',
    );
    expect(ops).not.toContain("identity-free lifecycle signal");
  });

  it("the bookings header, queue card, and operations grid have no detached gaps or voids", () => {
    const css = read("src/styles/dashboard-fixes.css");
    // The bookings header uses the shared page-header row; its h1 is 30px.
    // (The old `.workspace-bookings-header--atlas` rules were deleted with
    // the header restructure — the base `.workspace-display` clamp would
    // otherwise render the title at ~56px.)
    expect(css).toContain(".que-workspace .ws-page-header h1");
    expect(css).toContain("font-size: 1.875rem;");
    expect(css).toContain("justify-content: start");
    expect(css).toContain(".workspace-count-badge");
    expect(css).toContain(".que-workspace .workspace-booking-attention");
    expect(css).toContain("grid-template-columns: minmax(0, auto) minmax(0, 1fr)");
    expect(css).toContain(".que-workspace .workspace-booking-operations__grid");
    expect(css).toContain("align-items: start");
    expect(css).toContain(".que-workspace .workspace-status-select--confirmed");
  });

  it("the fixes stylesheet uses only the approved design-system token colours", () => {
    // The Workspace Design contract defines the palette once as --que-*
    // tokens in src/styles.css :root (brand.ts v2.1.0; see the tokens
    // test). Any hex outside that set is an ad-hoc colour and fails here.
    // Code lines only: comments may cite other values as examples.
    const css = codeOnly(read("src/styles/dashboard-fixes.css"));
    const hexes = css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    const approved = new Set([
      // Canonical --que-* values (brand.ts v2.1.0), lowercase as written.
      "#f7f9fc",
      "#ffffff",
      "#eef3f9",
      "#07111f",
      "#5c6b82",
      "#dce5f1",
      "#c2d0e2",
      "#2f6bff",
      "#1e53e5",
      "#1646c8",
      "#eaf0ff",
      "#7c4dff",
      "#6b3de8",
      "#5b2fd4",
      "#f0ebff",
      "#ff4f78",
      "#e84168",
      "#d43a5e",
      "#fff0f4",
      "#00bfc6",
      "#00a9b0",
      "#00949a",
      "#e8fbfb",
      "#f5a524",
      "#dd941b",
      "#c78415",
      "#fff7e5",
      "#16a36a",
      "#139060",
      "#0f7c52",
      "#ebfaf2",
      "#e5484d",
      "#cf3d42",
      "#b8343a",
      "#fff0f0",
      // Sanctioned text-on-action (pre-existing rules) and the color-mix
      // target for the -strong text variants.
      "#fff",
      "#000000",
      // Shared shell palette and focus ring, including the lighter workspace surface.
      "#202832",
      "#aebbd0",
      "#404b58",
      "#2e3945",
      "#364353",
      "#94b6ff",
      "#f0f3f8",
      "#172033",
      "#566277",
      "#dfe6ef",
      "#e3ebfb",
      "#e9eef7",
      "#f6f8fc",
    ]);
    const unknown = [...new Set(hexes.map((h) => h.toLowerCase()))].filter((h) => !approved.has(h));
    expect(unknown).toEqual([]);
  });

  it("the staff queue rows keep their time in-flow below 1023px: no negative-margin bleed past the route-content clip (step 2)", () => {
    // Root cause, pinned so a re-layering cannot silently reintroduce it:
    // the base layer bleeds every run-sheet row margin-inline -0.4rem,
    // and below 1023px .workspace-route-content has overflow-x: clip.
    // The staff queue sits flush against that clip, so the bleed cut the
    // first ~6px of the time ("3:00 PM" painted as ":00 PM") while
    // scrollWidth stayed equal to innerWidth. Owner rows are inset by
    // their schedule panel and keep the bleed; only the staff queue rows
    // are neutralised, at the clip's own breakpoint, so desktop is
    // untouched.
    const css = read("src/styles/dashboard-fixes.css");
    expect(css).toContain(
      "@media (max-width: 1023px) {\n" +
        "  .que-workspace .flow-view-root .workspace-flow-queue-row {\n" +
        "    margin-inline: 0;\n" +
        "  }\n" +
        "}",
    );
  });
});
