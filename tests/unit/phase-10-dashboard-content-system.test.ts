/**
 * Phase 10 source contract: dashboard discoverability must remain attached to
 * the real permission-gated shell, with no accidental promise that governed
 * content operations are publicly released or provider-backed.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("Phase 10 content-operating-system dashboard", () => {
  const shell = read("src/components/team-shell.tsx");
  const content = read("src/routes/_authenticated/dashboard.content.tsx");
  const styles = read("src/styles.css");

  it("makes source-backed content routes visible through the real shared shell", () => {
    // Contract 5.0.0 (2026-11-22 workspace redesign): the daily rail is
    // restrained to the Nov 21 MVP list, so content routes no longer live in
    // teamLinks — but discoverability stays attached to the real
    // permission-gated shell. The Settings surface links the Content hub,
    // and the hub is the owning surface for the sub-routes: it links each
    // one and states its release posture. The sub-routes themselves are NOT
    // linked from setup — most are registry-gated (cms/forms/newsletter/
    // embed) and /dashboard/pages fails to load on staging, so a direct
    // setup link would be a dead end; the hub is the honest entry point.
    const setup = read("src/routes/_authenticated/dashboard.profile.tsx");
    const hub = read("src/routes/_authenticated/dashboard.content.tsx");
    expect(setup).toContain('to: "/dashboard/content"');
    expect(setup).not.toContain('to: "/dashboard/cms"');
    expect(setup).not.toContain('to: "/dashboard/pages"');
    expect(setup).not.toContain('to: "/dashboard/forms"');
    expect(setup).not.toContain('to: "/dashboard/newsletter"');
    expect(setup).not.toContain('to: "/dashboard/embed"');
    for (const path of [
      "/dashboard/cms",
      "/dashboard/pages",
      "/dashboard/forms",
      "/dashboard/newsletter",
      "/dashboard/embed",
    ]) {
      expect(hub).toContain(`to: "${path}"`);
    }
    expect(shell).not.toContain('to: "/dashboard/content"');
    expect(shell).toContain("canDiscoverCapabilityRequirement");
    expect(shell).toContain("DAILY_NAV_ORDER.flatMap");
  });

  it("uses the canonical embeds capability everywhere in the content launcher", () => {
    expect(content).toContain('permission: "embeds.manage"');
    expect(content).not.toContain('permission: "embed.manage"');
  });

  it("states the content release boundary instead of presenting a false ready-to-send promise", () => {
    expect(content).toContain("Available in source");
    expect(content).toContain("Governed — release evidence required");
    expect(content).toContain("SEO lives with the post and page metadata surfaces");
    expect(content).not.toMatch(/sendNewsletter|dispatchNewsletter|queueDelivery|webhook/i);
  });

  it("keeps the Daylight Relay system light, opaque, and action-led inside the workspace scope", () => {
    // v3.0: the Signal Atlas values are repointed at the contract tokens.
    expect(styles).toContain("--ws-canvas: var(--que-canvas)");
    expect(styles).toContain("--ws-action: var(--que-action)");
    expect(styles).toContain("Phase 10 — Daylight Relay content-operating-system rebuild");
    expect(styles).toContain("background: #ffffff");
  });
});
