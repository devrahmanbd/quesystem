/**
 * Integration handoff (2026-11-25) — signMediaPaths tenant-scope parity.
 *
 * Two functions named `signMediaPaths` exist: media.functions.ts (media
 * library) and gallery.functions.ts (dashboard gallery — the one the
 * gallery route actually imports). The media implementation scopes
 * signing to the caller's company folder and silently excludes
 * cross-tenant paths; the gallery implementation signed any path the
 * caller supplied, relying on storage RLS alone. The gallery handler
 * now resolves the caller's company (myCompanyId, the file's own
 * pattern) and filters through filterPathsToCompany before signing —
 * same input/output contract, same exclusion semantics.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { filterPathsToCompany } from "@/lib/gallery.functions";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

const COMPANY = "96e7b67e-fa39-4396-854d-4126dcb31781";
const OTHER = "123e4567-e89b-12d3-a456-426614174000";

describe("filterPathsToCompany", () => {
  it("keeps only paths inside the caller's company folder", () => {
    expect(
      filterPathsToCompany(
        [`${COMPANY}/a.jpg`, `${OTHER}/b.jpg`, `${COMPANY}/nested/c.jpg`],
        COMPANY,
      ),
    ).toEqual([`${COMPANY}/a.jpg`, `${COMPANY}/nested/c.jpg`]);
  });

  it("rejects prefix-squatting and bare-id paths", () => {
    expect(
      filterPathsToCompany(
        [`${COMPANY}-evil/a.jpg`, COMPANY, `${COMPANY}x/a.jpg`, "a.jpg"],
        COMPANY,
      ),
    ).toEqual([]);
  });

  it("returns an empty list for empty input", () => {
    expect(filterPathsToCompany([], COMPANY)).toEqual([]);
  });
});

describe("gallery signMediaPaths handler wiring", () => {
  const source = read("src/lib/gallery.functions.ts");
  const start = source.indexOf("export const signMediaPaths");
  const slice = source.slice(start, start + 1800);

  it("resolves the caller's company and filters before signing", () => {
    expect(slice).toContain("myCompanyId(context.supabase, context.userId)");
    expect(slice).toContain("filterPathsToCompany(data.paths, companyId)");
    expect(slice.indexOf("filterPathsToCompany")).toBeLessThan(
      slice.indexOf("createSignedUrls"),
    );
    expect(slice).toContain("createSignedUrls(ownPaths, 60 * 60)");
    expect(slice).not.toContain("createSignedUrls(data.paths");
  });

  it("keeps the public contract: { paths } in, Record<string,string> out", () => {
    expect(slice).toContain("paths: z.array(z.string()).max(100)");
    expect(slice).toContain("Record<string, string>");
  });
});

describe("media signMediaPaths (the scoped original) is unchanged", () => {
  const source = read("src/lib/media.functions.ts");
  const start = source.indexOf("export const signMediaPaths");
  const slice = source.slice(start, start + 1800);

  it("still capability-checks and excludes cross-tenant paths", () => {
    expect(slice).toContain('assertMediaCapability(context, data.companyId, "media.read")');
    expect(slice).toContain("path.startsWith(`${data.companyId}/`)");
  });
});
