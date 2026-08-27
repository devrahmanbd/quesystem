import { createFileRoute } from "@tanstack/react-router";

/**
 * Phase 6 governed embed loader. The opaque publication URL is its only input;
 * CSP on the framed booking route remains the authorization decision.
 */
export const Route = createFileRoute("/embed/que-embed/v2")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const bookingSlug = url.searchParams.get("booking") ?? "";
        const publicationId = url.searchParams.get("publication") ?? "";

        if (!/^[a-z0-9-]{1,64}$/.test(bookingSlug) || !isUuid(publicationId)) {
          return javascriptResponse("// invalid governed embed configuration", 400);
        }

        const bookingUrl = new URL(`/u/${encodeURIComponent(bookingSlug)}/book`, url.origin);
        bookingUrl.searchParams.set("embed", "1");
        bookingUrl.searchParams.set("publication", publicationId);

        return javascriptResponse(
          buildGovernedEmbedLoader({
            bookingUrl: bookingUrl.toString(),
            expectedQueOrigin: url.origin,
            publicationId,
          }),
        );
      },
    },
  },
});

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function javascriptResponse(body: string, status = 200) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    },
  });
}

function buildGovernedEmbedLoader(options: {
  bookingUrl: string;
  expectedQueOrigin: string;
  publicationId: string;
}) {
  return `
;(function () {
  "use strict";
  var bookingUrl = ${JSON.stringify(options.bookingUrl)};
  var expectedQueOrigin = ${JSON.stringify(options.expectedQueOrigin)};
  var publicationId = ${JSON.stringify(options.publicationId)};
  var mountedFrames = [];

  function mount(host) {
    if (!host || host.dataset.queEmbedMounted === "1") return null;
    host.dataset.queEmbedMounted = "1";
    var frame = document.createElement("iframe");
    frame.src = bookingUrl;
    frame.title = host.getAttribute("data-que-title") || "Book an appointment";
    frame.loading = "lazy";
    frame.setAttribute("sandbox", "allow-forms allow-scripts allow-popups allow-popups-to-escape-sandbox");
    frame.setAttribute("allow", "payment");
    frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    frame.style.cssText = "display:block;width:100%;min-height:720px;border:0;background:transparent;";
    host.appendChild(frame);
    mountedFrames.push(frame);
    return frame;
  }

  function mountAll() {
    var hosts = document.querySelectorAll('[data-que-booking-publication="' + publicationId + '"]');
    hosts.forEach(mount);
  }

  window.addEventListener("message", function (event) {
    if (event.origin !== expectedQueOrigin || !event.data || typeof event.data !== "object") return;
    if (event.data.type !== "que:height" || event.data.queEmbedPublication !== publicationId) return;
    var height = Number(event.data.height);
    if (!Number.isFinite(height) || height < 200 || height > 8000) return;
    mountedFrames.forEach(function (frame) {
      if (event.source === frame.contentWindow) frame.style.height = Math.round(height) + "px";
    });
  });

  window.QUEBookingEmbedV2 = window.QUEBookingEmbedV2 || {};
  window.QUEBookingEmbedV2.mount = mountAll;
  window.QUEBookingEmbedV2.destroy = function () {
    mountedFrames.forEach(function (frame) { frame.remove(); });
    mountedFrames = [];
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountAll, { once: true });
  else mountAll();
})();
`.trim();
}
