/**
 * Phase B item 1 - public book page 500 regression
 * (GET /u/:slug/book -> "Cannot read properties of undefined (reading publication)").
 *
 * Root cause: the book route loader read `search.publication`, but the
 * installed @tanstack/router-core (1.168.25) never passes `search` to a
 * loader. Both getLoaderContext implementations - load-server.js (SSR) and
 * load-client.js - build the loader context from params/deps/location/
 * context/navigate/cause/abortController/preload/parentMatchPromise/route
 * only; there is no `search` key. The loader therefore threw on every load,
 * and the types still declare `search` on the loader context, so neither
 * tsc nor the file @ts-nocheck caught it. The sibling blog route works
 * because it reads `deps` (populated by loaderDeps), never `search`.
 *
 * These tests invoke the REAL loader with a context shaped exactly like the
 * router builds it - deliberately WITHOUT a `search` key - and assert it
 * resolves. Against the pre-fix loader they fail with the production
 * TypeError. Server functions are stubbed at the module boundary only; the
 * route options object, validateSearch, loaderDeps, and loader under test
 * are the real ones.
 */

import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/booking.functions", () => ({
  getBookingConfig: vi.fn(async () => ({ company: { slug: "acme-studio" } })),
  getAvailableSlots: vi.fn(),
  createPublicBooking: vi.fn(),
}));

vi.mock("@/lib/governed-booking-embeds.functions", () => ({
  resolveGovernedBookingEmbedFramePolicy: vi.fn(async () => ({
    frameAncestors: "frame-ancestors none",
    isActive: false,
  })),
}));

vi.mock("@/lib/public-tenant.server", () => ({
  getPublicTenantNav: vi.fn(async () => []),
}));

vi.mock("@tanstack/react-start/server", () => ({
  setResponseHeader: vi.fn(),
}));

import { Route } from "@/routes/u.$slug.book";
import { getBookingConfig } from "@/lib/booking.functions";
import { resolveGovernedBookingEmbedFramePolicy } from "@/lib/governed-booking-embeds.functions";

const PUBLICATION_ID = "123e4567-e89b-12d3-a456-426614174000";

/**
 * The loader context exactly as @tanstack/router-core 1.168.25 builds it
 * (getLoaderContext in load-server.js / load-client.js). Note: no `search`.
 */
function loaderContext(deps: unknown) {
  return {
    params: { slug: "acme-studio" },
    deps,
    preload: false,
    parentMatchPromise: undefined,
    abortController: new AbortController(),
    context: {},
    location: { pathname: "/u/acme-studio/book", search: {}, hash: "" },
    navigate: vi.fn(),
    cause: "enter",
    route: Route,
  };
}

describe("Phase B item 1: /u/$slug/book loader must not read `search`", () => {
  it("declares loaderDeps that forwards the validated publication id", () => {
    expect(typeof Route.options.loaderDeps).toBe("function");
    expect(Route.options.loaderDeps({ search: { publication: PUBLICATION_ID } })).toEqual({
      publication: PUBLICATION_ID,
    });
    expect(Route.options.loaderDeps({ search: {} })).toEqual({ publication: undefined });
  });

  it("validateSearch still accepts a valid publication UUID and drops anything else", () => {
    expect(Route.options.validateSearch({ publication: PUBLICATION_ID })).toEqual({
      embed: undefined,
      publication: PUBLICATION_ID,
    });
    expect(Route.options.validateSearch({ publication: "not-a-uuid" })).toEqual({
      embed: undefined,
      publication: undefined,
    });
    expect(Route.options.validateSearch({})).toEqual({
      embed: undefined,
      publication: undefined,
    });
  });

  it("loader resolves with no `search` in context (the production SSR shape)", async () => {
    const result = await Route.options.loader(loaderContext({ publication: undefined }));
    expect(result.config).toEqual({ company: { slug: "acme-studio" } });
    expect(result.embedPolicy).toEqual({
      frameAncestors: "frame-ancestors none",
      isActive: false,
    });
    expect(result.navItems).toEqual([]);
    expect(getBookingConfig).toHaveBeenCalledWith({ data: { slug: "acme-studio" } });
    expect(resolveGovernedBookingEmbedFramePolicy).toHaveBeenCalledWith({
      data: { bookingSlug: "acme-studio", publicationId: undefined },
    });
  });

  it("loader forwards the publication id from deps to the embed policy resolver", async () => {
    await Route.options.loader(loaderContext({ publication: PUBLICATION_ID }));
    expect(resolveGovernedBookingEmbedFramePolicy).toHaveBeenCalledWith({
      data: { bookingSlug: "acme-studio", publicationId: PUBLICATION_ID },
    });
  });

  it("loader throws notFound when the tenant config is missing", async () => {
    vi.mocked(getBookingConfig).mockResolvedValueOnce(null);
    await expect(
      Route.options.loader(loaderContext({ publication: undefined })),
    ).rejects.toThrow();
  });
});
