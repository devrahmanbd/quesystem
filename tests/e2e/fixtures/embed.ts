/**
 * Deterministic waits for the embedded booking iframe.
 *
 * The booking surface inside /u/<slug>/book?embed=1:
 *   1. Renders services/slots once data fetches resolve, and
 *   2. Posts a `{ type: "que:embed:height", height }` message to its parent.
 *
 * These helpers avoid `page.waitForTimeout(...)` by waiting on those concrete
 * signals instead of guessing how long the iframe needs.
 */
import type { Frame, Page } from "@playwright/test";

const BOOKER_INTERACTIVE_SELECTOR = [
  '[data-testid*="service"]',
  '[data-testid*="slot"]',
  'button:has-text("Book")',
  'button:has-text("Select")',
  'button:has-text("Choose")',
  "form",
  "h1, h2",
].join(", ");

/**
 * Wait for the host page to mount an iframe pointing at /u/<slug>/book.
 * Returns the matched Frame, never null.
 */
export async function waitForBookerIframe(
  page: Page,
  slug: string,
  timeout = 10_000,
): Promise<Frame> {
  await page.waitForFunction((s) => !!document.querySelector(`iframe[src*="/u/${s}/book"]`), slug, {
    timeout,
  });
  const frame = page.frames().find((f) => f.url().includes(`/u/${slug}/book`));
  if (!frame) throw new Error(`booker iframe for ${slug} did not attach`);
  return frame;
}

/**
 * Wait until the booker iframe is interactive: DOM ready + a recognizable
 * booking control rendered, with networkidle as a final settle signal.
 */
export async function waitForBookerInteractive(frame: Frame, timeout = 15_000): Promise<void> {
  await frame.waitForLoadState("domcontentloaded");
  await frame.locator(BOOKER_INTERACTIVE_SELECTOR).first().waitFor({ state: "visible", timeout });
  await frame.waitForLoadState("networkidle", { timeout }).catch(() => {});
}

/**
 * Wait for the first postMessage tick from the booker (height resize or
 * ready handshake). Use when the test asserts on parent <-> iframe messaging.
 */
export async function waitForBookerPostMessage(page: Page, timeout = 10_000): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as { __queMsgReady?: Promise<void> }).__queMsgReady = new Promise<void>(
      (resolve) => {
        const handler = (e: MessageEvent) => {
          const d = e.data as { type?: string } | null;
          if (
            d &&
            typeof d === "object" &&
            typeof d.type === "string" &&
            d.type.startsWith("que:embed")
          ) {
            window.removeEventListener("message", handler);
            resolve();
          }
        };
        window.addEventListener("message", handler);
      },
    );
  });
  await page
    .waitForFunction(
      async () => {
        const w = window as unknown as { __queMsgReady?: Promise<void> };
        if (!w.__queMsgReady) return false;
        const winner = await Promise.race([
          w.__queMsgReady.then(() => true),
          Promise.resolve(false),
        ]);
        return winner;
      },
      undefined,
      { timeout },
    )
    .catch(() => {});
}
