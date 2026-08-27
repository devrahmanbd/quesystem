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
    expect(shell).toContain('to: "/dashboard/content"');
    expect(shell).toContain('to: "/dashboard/cms"');
    expect(shell).toContain('to: "/dashboard/pages"');
    expect(shell).toContain('to: "/dashboard/forms"');
    expect(shell).toContain('to: "/dashboard/newsletter"');
    expect(shell).toContain('to: "/dashboard/embed"');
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
    expect(styles).toContain("--ws-canvas: #f7f8fc");
    expect(styles).toContain("--ws-action: #2459f3");
    expect(styles).toContain("Phase 10 — Daylight Relay content-operating-system rebuild");
    expect(styles).toContain("background: #ffffff");
  });
});
