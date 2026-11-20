/**
 * Deferred stylesheets — hard-reload first paint (Phase C follow-up 2).
 *
 * Root cause (measured 2026-11-21, preview :3143, 1.6 Mbps / 150 ms RTT,
 * cache disabled): the 906 KB app stylesheet is a render-blocking
 * `<link rel="stylesheet">` in <head>, so the browser cannot paint
 * anything — including the inline-styled boot skeleton already present in
 * the served HTML — until the stylesheet finishes. Bookings, throttled:
 * skeleton in the DOM at ~220 ms, first paint at 13,380 ms, stylesheet
 * responseEnd 13,247 ms. The skeleton sat unpainted for 13 s: the user
 * saw pure blank white on a hard reload, while in-app navigation (CSS
 * cached) painted the skeleton at once.
 *
 * A stylesheet marked `media="print"` + `data-que-deferred-css` does not
 * block first paint: a non-matching media stylesheet is fetched but never
 * render-blocking. This module swaps such sheets to `media="all"` once
 * loaded, so the page is styled as soon as the sheet arrives. The boot
 * skeleton is an opaque fixed overlay, so it covers the unstyled interval
 * — the user sees the branded "QUE Loading..." skeleton, never a flash of
 * unstyled content and never blank white.
 *
 * The swap is DOM-driven, not React state: head links are rendered by
 * TanStack Asset (from `head()` descriptors) and React never rewrites
 * an attribute whose prop did not change, so a DOM mutation of `media`
 * survives client-side navigation. Sheets added later (a route own
 * stylesheet on navigation) are picked up by the MutationObserver.
 */

export const DEFERRED_CSS_ATTR = "data-que-deferred-css";

/** A deferred stylesheet: render-blocking opted out via print media. */
export function isDeferredStylesheet(link: HTMLLinkElement): boolean {
  return (
    link.rel === "stylesheet" && link.media === "print" && link.hasAttribute(DEFERRED_CSS_ATTR)
  );
}

export function deferredStylesheets(doc: Document): HTMLLinkElement[] {
  return Array.from(
    doc.querySelectorAll<HTMLLinkElement>(
      `link[rel="stylesheet"][media="print"][${DEFERRED_CSS_ATTR}]`,
    ),
  );
}

/**
 * Activate one deferred sheet: apply it as soon as it has loaded. A sheet
 * whose `sheet` is already present applies immediately; otherwise the load
 * event applies it. An error also resolves (a failed sheet must not hold
 * the boot gate) — there is simply nothing to apply. Never rejects.
 */
export function activateDeferredStylesheet(link: HTMLLinkElement): Promise<void> {
  if (!isDeferredStylesheet(link)) return Promise.resolve();
  if (link.sheet) {
    link.media = "all";
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const done = () => {
      link.media = "all";
      resolve();
    };
    link.addEventListener("load", done, { once: true });
    link.addEventListener("error", done, { once: true });
  });
}

/**
 * Activate every deferred sheet currently in the document. Resolves when
 * all of them are applied — or after `timeoutMs`, so one hung sheet can
 * never hold the boot skeleton forever. Never rejects.
 */
export function activateDeferredStylesheets(doc: Document, timeoutMs = 30_000): Promise<void> {
  const links = deferredStylesheets(doc);
  if (links.length === 0) return Promise.resolve();
  return Promise.race([
    Promise.all(links.map((link) => activateDeferredStylesheet(link))).then(() => undefined),
    new Promise<void>((resolve) => {
      globalThis.setTimeout(resolve, timeoutMs);
    }),
  ]);
}

/**
 * Watch <head> for deferred sheets added after mount (client-side
 * navigation to a route with its own stylesheet) and activate them on
 * arrival. Fire-and-forget: these never gate the boot skeleton, which is
 * already gone by then. Returns a disconnect function.
 */
export function observeDeferredStylesheets(doc: Document): () => void {
  if (typeof MutationObserver === "undefined") return () => undefined;
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of Array.from(mutation.addedNodes)) {
        if (node instanceof HTMLLinkElement && isDeferredStylesheet(node)) {
          void activateDeferredStylesheet(node);
        }
      }
    }
  });
  const head = doc.head ?? doc.getElementsByTagName("head")[0];
  if (head) observer.observe(head, { childList: true });
  return () => observer.disconnect();
}
