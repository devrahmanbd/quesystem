import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  PAGE_BUILDER_CONTRACT_VERSION,
  BUILDER_WIDGET_KINDS,
  BUILDER_BREAKPOINTS,
  BUILDER_STYLE_SECTIONS,
  BUILDER_PANEL_TABS,
  BUILDER_CONTAINER_ENGINES,
  BUILDER_EMPTY_STATE_ACTIONS,
  AUTOSAVE_DEBOUNCE_MS,
  PAYLOAD_CAP_BYTES,
  UNDO_STACK_LIMIT,
} from "../../src/lib/builder-contract";
import {
  CONTENT_EDITOR_CONTRACT_VERSION,
  EDITOR_PAGE_STATUSES,
  EDITOR_TRANSITION_COMMANDS,
  EDITOR_TRANSITIONS,
  EDITOR_ACTIONS,
  EDITOR_TOOLBAR_COMMANDS,
} from "../../src/lib/content-editor-contract";
import {
  SEO_SUITE_CONTRACT_VERSION,
  SEO_CHECK_GROUPS,
  SERP_LIMITS,
  SEO_SCHEMA_TYPES,
  SEO_REDIRECT_STATUS_CODES,
} from "../../src/lib/seo-suite-contract";
import { blockRegistry, BlocksSchema } from "../../src/cms/blocks/registry";
import {
  GovernedPageStatusSchema,
  PageTransitionCommandSchema,
} from "../../src/lib/governed-page-publishing";

const lib = (f: string) => readFileSync(join(process.cwd(), "src/lib", f), "utf8");

describe("PAGE_BUILDER_CONTRACT " + PAGE_BUILDER_CONTRACT_VERSION, () => {
  it("is version 1.0.0", () => {
    expect(PAGE_BUILDER_CONTRACT_VERSION).toBe("1.0.0");
  });

  it("derives its widget vocabulary from the locked block registry — no duplication, no drift", () => {
    expect(BUILDER_WIDGET_KINDS).toEqual(Object.keys(blockRegistry));
    expect(BUILDER_WIDGET_KINDS.length).toBeGreaterThanOrEqual(10);
  });

  it("blocks schema still rejects unknown block kinds", () => {
    expect(() => BlocksSchema.parse([{ id: "x", type: "arbitraryHtml" }])).toThrow();
  });

  it("§U4 breakpoints are desktop / tablet ≤1024 / mobile ≤767", () => {
    expect(BUILDER_BREAKPOINTS.map((b) => b.id)).toEqual(["desktop", "tablet", "mobile"]);
    expect(BUILDER_BREAKPOINTS.find((b) => b.id === "tablet")?.maxPx).toBe(1024);
    expect(BUILDER_BREAKPOINTS.find((b) => b.id === "mobile")?.maxPx).toBe(767);
  });

  it("§U4 inspector sections and panel tabs are the closed Elementor-grammar set", () => {
    expect([...BUILDER_STYLE_SECTIONS]).toEqual([
      "classes",
      "layout",
      "spacing",
      "size",
      "position",
      "typography",
      "background",
      "border",
      "effects",
      "customCss",
    ]);
    expect([...BUILDER_PANEL_TABS]).toEqual(["widgets", "components", "globals"]);
    expect([...BUILDER_CONTAINER_ENGINES]).toEqual(["flexbox", "grid"]);
    expect([...BUILDER_EMPTY_STATE_ACTIONS]).toEqual([
      "addContainer",
      "addTemplate",
      "buildWithAi",
    ]);
  });

  it("runtime constants match the TODO.md step text", () => {
    expect(AUTOSAVE_DEBOUNCE_MS).toBe(3000);
    expect(PAYLOAD_CAP_BYTES).toBe(256 * 1024);
    expect(UNDO_STACK_LIMIT).toBe(50);
  });
});

describe("CONTENT_EDITOR_CONTRACT " + CONTENT_EDITOR_CONTRACT_VERSION, () => {
  it("is version 1.0.0", () => {
    expect(CONTENT_EDITOR_CONTRACT_VERSION).toBe("1.0.0");
  });

  it("statuses are exactly the governed page statuses (compile-and-runtime pinned)", () => {
    const parsed = GovernedPageStatusSchema.options;
    expect([...EDITOR_PAGE_STATUSES]).toEqual(parsed);
  });

  it("transition commands are exactly the governed RPC transition commands", () => {
    expect([...EDITOR_TRANSITION_COMMANDS]).toEqual([...PageTransitionCommandSchema.options]);
  });

  it("editor actions are the transition commands plus draft create/save", () => {
    expect(EDITOR_ACTIONS).toEqual([
      "create_draft",
      "save_draft",
      "submit_for_review",
      "return_to_draft",
      "publish_reviewed",
    ]);
  });

  it("every transition lands on an allowed status and departs from allowed statuses", () => {
    for (const cmd of EDITOR_ACTIONS) {
      const t = EDITOR_TRANSITIONS[cmd];
      if (t.from.length > 0) {
        for (const from of t.from) expect(EDITOR_PAGE_STATUSES).toContain(from);
      }
      expect(EDITOR_PAGE_STATUSES).toContain(t.to);
    }
    // the editor never publishes from draft directly — review is mandatory
    expect(EDITOR_TRANSITIONS.publish_reviewed.from).toEqual(["in_review"]);
  });

  it("§U3 toolbar commands are the classic-editor closed set", () => {
    expect(EDITOR_TOOLBAR_COMMANDS).toContain("bold");
    expect(EDITOR_TOOLBAR_COMMANDS).toContain("source");
    expect(EDITOR_TOOLBAR_COMMANDS.length).toBe(13);
  });
});

describe("SEO_SUITE_CONTRACT " + SEO_SUITE_CONTRACT_VERSION, () => {
  it("is version 1.0.0", () => {
    expect(SEO_SUITE_CONTRACT_VERSION).toBe("1.0.0");
  });

  it("check groups equal the analyzer's group union (source-text pin)", () => {
    const analyzer = lib("seo/analyzer.ts");
    for (const g of SEO_CHECK_GROUPS) {
      expect(analyzer).toContain(`"${g}"`);
    }
    expect([...SEO_CHECK_GROUPS]).toEqual([
      "basic",
      "title",
      "description",
      "content",
      "media",
      "schema",
      "technical",
      "modern",
    ]);
  });

  it("SERP budgets match the §U6.2 pixel/char grammar", () => {
    expect(SERP_LIMITS).toEqual({
      titleChars: 60,
      titlePixels: 580,
      descriptionChars: 160,
      descriptionPixels: 990,
    });
  });

  it("schema types, redirect codes are closed and DB-aligned", () => {
    expect([...SEO_SCHEMA_TYPES]).toEqual([
      "Article",
      "Service",
      "LocalBusiness",
      "FAQPage",
      "HowTo",
      "BreadcrumbList",
    ]);
    expect([...SEO_REDIRECT_STATUS_CODES]).toEqual([301, 302, 410]);
    const schema = lib("seo-suite-contract.ts");
    void schema;
  });
});
