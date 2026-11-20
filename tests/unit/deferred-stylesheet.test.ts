// @vitest-environment jsdom
/**
 * Phase C follow-up 2 — deferred stylesheet activation.
 *
 * The app stylesheet (and every route stylesheet) is served with
 * `media="print"` so it can never block first paint; this module swaps
 * such sheets to `media="all"` once loaded. These tests pin the swap:
 * already-loaded sheets apply at once, pending sheets apply on load, a
 * failed sheet never hangs the boot gate, and sheets added to <head>
 * after mount (client-side navigation) are picked up by the observer.
 */
import { describe, expect, it } from "vitest";
import {
  activateDeferredStylesheet,
  activateDeferredStylesheets,
  deferredStylesheets,
  isDeferredStylesheet,
  observeDeferredStylesheets,
} from "@/lib/deferred-stylesheet";

function makeLink(attrs: Record<string, string>): HTMLLinkElement {
  const link = document.createElement("link");
  for (const [k, v] of Object.entries(attrs)) link.setAttribute(k, v);
  return link;
}

const DEFERRED = {
  rel: "stylesheet",
  media: "print",
  "data-que-deferred-css": "true",
};

describe("isDeferredStylesheet", () => {
  it("matches only print-media deferred sheets", () => {
    expect(isDeferredStylesheet(makeLink(DEFERRED))).toBe(true);
    expect(
      isDeferredStylesheet(
        makeLink({ rel: "stylesheet", media: "all", "data-que-deferred-css": "true" }),
      ),
    ).toBe(false);
    expect(isDeferredStylesheet(makeLink({ rel: "stylesheet", media: "print" }))).toBe(false);
    expect(
      isDeferredStylesheet(
        makeLink({
          rel: "preload",
          as: "style",
          media: "print",
          "data-que-deferred-css": "true",
        }),
      ),
    ).toBe(false);
  });
});

describe("activateDeferredStylesheet", () => {
  it("applies an already-loaded sheet immediately", async () => {
    const link = makeLink(DEFERRED);
    Object.defineProperty(link, "sheet", {
      value: {} as CSSStyleSheet,
      configurable: true,
    });
    await activateDeferredStylesheet(link);
    expect(link.media).toBe("all");
  });

  it("applies the sheet on load", async () => {
    const link = makeLink(DEFERRED);
    document.head.appendChild(link);
    const done = activateDeferredStylesheet(link);
    link.dispatchEvent(new Event("load"));
    await done;
    expect(link.media).toBe("all");
    link.remove();
  });

  it("resolves on error so a failed sheet never hangs the boot gate", async () => {
    const link = makeLink(DEFERRED);
    document.head.appendChild(link);
    const done = activateDeferredStylesheet(link);
    link.dispatchEvent(new Event("error"));
    await expect(done).resolves.toBeUndefined();
    expect(link.media).toBe("all");
    link.remove();
  });

  it("ignores a non-deferred sheet", async () => {
    const link = makeLink({ rel: "stylesheet", media: "all" });
    await activateDeferredStylesheet(link);
    expect(link.media).toBe("all");
  });
});

describe("activateDeferredStylesheets", () => {
  it("resolves when all present sheets are applied", async () => {
    const link = makeLink(DEFERRED);
    Object.defineProperty(link, "sheet", {
      value: {} as CSSStyleSheet,
      configurable: true,
    });
    document.head.appendChild(link);
    await activateDeferredStylesheets(document);
    expect(link.media).toBe("all");
    link.remove();
  });

  it("resolves immediately when no deferred sheet is present", async () => {
    await expect(activateDeferredStylesheets(document, 10)).resolves.toBeUndefined();
  });

  it("times out instead of hanging on a sheet that never loads", async () => {
    const link = makeLink(DEFERRED);
    document.head.appendChild(link);
    await expect(activateDeferredStylesheets(document, 10)).resolves.toBeUndefined();
    expect(link.media).toBe("print");
    link.remove();
  });
});

describe("deferredStylesheets", () => {
  it("finds only deferred sheets", () => {
    const deferred = makeLink(DEFERRED);
    const plain = makeLink({ rel: "stylesheet", media: "all" });
    document.head.append(deferred, plain);
    expect(deferredStylesheets(document)).toEqual([deferred]);
    deferred.remove();
    plain.remove();
  });
});

describe("observeDeferredStylesheets", () => {
  it("activates a deferred sheet added to head after mount", async () => {
    const stop = observeDeferredStylesheets(document);
    const link = makeLink(DEFERRED);
    document.head.appendChild(link);
    await new Promise((r) => setTimeout(r, 0));
    link.dispatchEvent(new Event("load"));
    await new Promise((r) => setTimeout(r, 0));
    expect(link.media).toBe("all");
    stop();
    link.remove();
  });
});
