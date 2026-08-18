/**
 * @que/sdk — Embed Helper
 *
 * Renders the QUE booking widget (iframe) with pre-fill support.
 * Compatible with Next.js, Vanilla React, and plain HTML/JS.
 *
 * Usage:
 * ```typescript
 * import { renderQueEmbed } from "@que/sdk/embed";
 *
 * renderQueEmbed({
 *   tenantSlug: "acme-corp",
 *   container: document.getElementById("que-widget"),
 *   mode: "inline", // "inline" | "popup" | "floating"
 *   prefill: { name: "John", email: "john@example.com" },
 *   darkMode: false,
 * });
 * ```
 */

export type EmbedMode = "inline" | "popup" | "floating";

export interface QueEmbedOptions {
  /** The tenant/company slug */
  tenantSlug: string;
  /** DOM element to mount into (for inline mode) */
  container?: HTMLElement | null;
  /** Display mode */
  mode?: EmbedMode;
  /** Pre-fill booking form fields */
  prefill?: {
    name?: string;
    email?: string;
    phone?: string;
    notes?: string;
  };
  /** Enable dark mode styling */
  darkMode?: boolean;
  /** Custom domain (if tenant uses one) */
  domain?: string;
  /** Callback when booking completes */
  onBookingComplete?: (data: { bookingId: string; serviceSlug: string }) => void;
  /** Width for inline mode (default: 100%) */
  width?: string;
  /** Height for inline mode (default: 600px) */
  height?: string;
}

const DEFAULT_BASE_URL = "https://que.qubickle.com";

/**
 * Build the SDK script URL for a tenant.
 */
export function buildSdkUrl(tenantSlug: string, domain?: string): string {
  const base = domain ?? DEFAULT_BASE_URL;
  return `${base}/embed/que-embed.v1.js?tenant=${encodeURIComponent(tenantSlug)}`;
}

/**
 * Render the QUE embed widget.
 *
 * For inline mode: injects an iframe into the container.
 * For popup mode: shows a modal with the widget.
 * For floating mode: shows a floating action button that opens the widget.
 */
export function renderQueEmbed(options: QueEmbedOptions): { destroy: () => void } {
  const {
    tenantSlug,
    container,
    mode = "inline",
    prefill = {},
    darkMode = false,
    domain,
    onBookingComplete,
    width = "100%",
    height = "600px",
  } = options;

  const baseUrl = domain ?? DEFAULT_BASE_URL;
  const encodedPrefill = Object.entries(prefill)
    .filter(([, v]) => v)
    .map(([k, v]) => `prefill_${k}=${encodeURIComponent(String(v))}`)
    .join("&");

  const iframeSrc =
    `${baseUrl}/${tenantSlug}${encodedPrefill ? `?${encodedPrefill}` : ""}` +
    `${darkMode ? `${encodedPrefill ? "&" : "?"}dark=1` : ""}`;

  // Load the SDK script
  const script = document.createElement("script");
  script.src = buildSdkUrl(tenantSlug, domain);
  script.async = true;

  // Listen for postMessage events from the iframe
  const messageHandler = (event: MessageEvent) => {
    // Validate origin
    const allowedOrigin = new URL(baseUrl).origin;
    if (event.origin !== allowedOrigin) return;

    if (event.data?.type === "que:booking-complete" && onBookingComplete) {
      onBookingComplete(event.data.payload ?? {});
    }
  };

  window.addEventListener("message", messageHandler);
  document.head.appendChild(script);

  let destroyed = false;

  if (mode === "inline" && container) {
    const iframe = document.createElement("iframe");
    iframe.src = iframeSrc;
    iframe.style.cssText = `width:${width};height:${height};border:none;border-radius:8px;`;
    iframe.setAttribute("title", "QUE Booking Widget");
    iframe.setAttribute("loading", "lazy");
    container.appendChild(iframe);

    return {
      destroy() {
        if (destroyed) return;
        destroyed = true;
        window.removeEventListener("message", messageHandler);
        script.remove();
        iframe.remove();
      },
    };
  }

  if (mode === "popup") {
    // Create modal
    const overlay = document.createElement("div");
    overlay.style.cssText =
      "position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);z-index:99999;display:flex;align-items:center;justify-content:center;";

    const modal = document.createElement("div");
    modal.style.cssText =
      "position:relative;background:#fff;border-radius:12px;padding:0;width:90%;max-width:480px;height:70vh;overflow:hidden;";

    const closeBtn = document.createElement("button");
    closeBtn.textContent = "×";
    closeBtn.style.cssText =
      "position:absolute;top:8px;right:12px;font-size:24px;background:none;border:none;cursor:pointer;z-index:1;color:#333;";

    const iframe = document.createElement("iframe");
    iframe.src = iframeSrc;
    iframe.style.cssText = "width:100%;height:100%;border:none;";
    iframe.setAttribute("title", "QUE Booking Widget");

    modal.appendChild(closeBtn);
    modal.appendChild(iframe);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    const close = () => {
      overlay.remove();
      window.removeEventListener("message", messageHandler);
      script.remove();
    };

    closeBtn.addEventListener("click", close);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });

    return {
      destroy() {
        if (destroyed) return;
        destroyed = true;
        close();
      },
    };
  }

  // Floating mode
  const fab = document.createElement("button");
  fab.textContent = "📅 Book Now";
  fab.style.cssText =
    "position:fixed;bottom:24px;right:24px;padding:12px 20px;background:#d2ff3f;color:#07111f;border:none;border-radius:24px;font-size:14px;font-weight:600;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.3);z-index:99998;";

  let fabIframe: HTMLElement | null = null;

  fab.addEventListener("click", () => {
    if (fabIframe) {
      fabIframe.remove();
      fabIframe = null;
      return;
    }

    const popup = document.createElement("div");
    popup.style.cssText =
      "position:fixed;bottom:72px;right:24px;width:90vw;max-width:420px;height:70vh;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,0.4);z-index:99999;";

    const closeBtn = document.createElement("button");
    closeBtn.textContent = "×";
    closeBtn.style.cssText =
      "position:absolute;top:8px;right:12px;font-size:20px;background:#fff;border:none;cursor:pointer;z-index:1;color:#333;";
    closeBtn.addEventListener("click", () => {
      popup.remove();
      fabIframe = null;
    });

    const iframe = document.createElement("iframe");
    iframe.src = iframeSrc;
    iframe.style.cssText = "width:100%;height:100%;border:none;";
    iframe.setAttribute("title", "QUE Booking Widget");

    popup.appendChild(closeBtn);
    popup.appendChild(iframe);
    document.body.appendChild(popup);
    fabIframe = popup;
  });

  document.body.appendChild(fab);

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      fab.remove();
      fabIframe?.remove();
      window.removeEventListener("message", messageHandler);
      script.remove();
    },
  };
}
