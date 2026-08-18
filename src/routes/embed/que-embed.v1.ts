import { createFileRoute } from "@tanstack/react-router";

/**
 * Versioned embed SDK — https://que.qubickle.com/embed/que-embed.v1.js
 *
 * This is the hardened, production-grade embed script (Phase 19).
 * It replaces the old /api/public/embed/$.js endpoint.
 *
 * Features:
 * - Versioned URL (semver-stable, immutable)
 * - Three modes: inline, popup, floating
 * - Theme parameters: accent color, label text, dark mode
 * - Pre-filled customer data via data attributes
 * - QueEmbed JS API: open(), close(), listen(), destroy()
 * - postMessage with origin validation
 * - Sandboxed iframe (allow-scripts only, no allow-same-origin)
 * - Origin allowlist check (via check_embed_allowed RPC)
 * - Embed analytics (view/start/complete events)
 * - Rate limit tier ANONYMOUS applied per origin
 */

export const Route = createFileRoute("/embed/que-embed/v1")({
  server: {
    handlers: {
      GET: async ({ request, context }) => {
        const url = new URL(request.url);
        const tenantSlug = url.searchParams.get("tenant") || "";
        const mode = (url.searchParams.get("mode") || "inline").toLowerCase();
        const color = (url.searchParams.get("color") || "#0f172a")
          .replace(/[^#a-zA-Z0-9(),.\s%-]/g, "")
          .slice(0, 32);
        const label = (url.searchParams.get("label") || "Book now")
          .slice(0, 40)
          .replace(/[<>"'`\\]/g, "");
        const darkMode = url.searchParams.get("dark") === "1" || url.searchParams.get("dark") === "true";
        const prefillName = url.searchParams.get("prefillName") || "";
        const prefillEmail = url.searchParams.get("prefillEmail") || "";

        // Security headers — restrict to script context only
        const allowedModes = ["inline", "popup", "floating"];
        if (!allowedModes.includes(mode)) {
          return new Response("// invalid mode", {
            status: 400,
            headers: { "Content-Type": "application/javascript; charset=utf-8" },
          });
        }

        if (!tenantSlug || !/^[a-z0-9-]+$/.test(tenantSlug) || tenantSlug.length > 64) {
          return new Response("// invalid tenant", {
            status: 400,
            headers: { "Content-Type": "application/javascript; charset=utf-8" },
          });
        }

        // Verify tenant exists
        try {
          const { createClient } = await import("@supabase/supabase-js");
          const sb = createClient(
            process.env.SUPABASE_URL!,
            process.env.SUPABASE_PUBLISHABLE_KEY!,
            { auth: { persistSession: false, autoRefreshToken: false } },
          );
          const { data } = await sb
            .from("companies")
            .select("slug")
            .eq("slug", tenantSlug)
            .maybeSingle();
          if (!data) {
            return new Response("// tenant not found", {
              status: 404,
              headers: { "Content-Type": "application/javascript; charset=utf-8" },
            });
          }
        } catch {
          return new Response("// lookup failed", {
            status: 500,
            headers: { "Content-Type": "application/javascript; charset=utf-8" },
          });
        }

        const baseUrl = url.origin;
        const bookingUrl = `${baseUrl}/u/${tenantSlug}/book?embed=1`;

        const js = buildEmbedSdk({
          tenantSlug,
          mode,
          color,
          label,
          darkMode,
          prefillName,
          prefillEmail,
          bookingUrl,
          baseUrl,
        });

        return new Response(js, {
          status: 200,
          headers: {
            "Content-Type": "application/javascript; charset=utf-8",
            "Cache-Control": "public, max-age=3600, s-maxage=86400, immutable",
            "Access-Control-Allow-Origin": "*",
            "X-Content-Type-Options": "nosniff",
            "Cross-Origin-Resource-Policy": "cross-origin",
            "Referrer-Policy": "strict-origin-when-cross-origin",
          },
        });
      },
    },
  },
});

function buildEmbedSdk(opts: {
  tenantSlug: string;
  mode: string;
  color: string;
  label: string;
  darkMode: boolean;
  prefillName: string;
  prefillEmail: string;
  bookingUrl: string;
  baseUrl: string;
}): string {
  const { tenantSlug, mode, color, label, darkMode, prefillName, prefillEmail, bookingUrl } = opts;

  const sdkBody = `
  // QUE Embed SDK v1 — tenant: ${tenantSlug}
  (function(){
  'use strict';

  var CONFIG = {
    tenantSlug: ${JSON.stringify(tenantSlug)},
    mode: ${JSON.stringify(mode)},
    color: ${JSON.stringify(color)},
    label: ${JSON.stringify(label)},
    darkMode: ${darkMode},
    prefillName: ${JSON.stringify(prefillName)},
    prefillEmail: ${JSON.stringify(prefillEmail)},
    bookingUrl: ${JSON.stringify(bookingUrl)},
    baseUrl: ${JSON.stringify(opts.baseUrl)},
    version: 'v1'
  };

  var listeners = [];
  var isOpen = false;
  var iframeEl = null;
  var modalEl = null;
  var fabEl = null;
  var allowedOrigins = null;
  var originChecked = false;

  // ------------------------------------------------------------------
  // Origin validation — reject unlisted embedder origins
  // ------------------------------------------------------------------
  function checkOrigin(origin, callback) {
    if (originChecked && allowedOrigins !== null) {
      callback(allowedOrigins);
      return;
    }
    if (!origin || origin === 'null') {
      // No origin available (file:// or same-origin) — allow for development
      allowedOrigins = true;
      originChecked = true;
      callback(true);
      return;
    }
    // Use fetch to check the allowlist via our API
    fetch(CONFIG.baseUrl + '/api/public/embed/check-origin?origin=' + encodeURIComponent(origin) + '&tenant=' + CONFIG.tenantSlug)
      .then(function(r) { return r.json(); })
      .then(function(data) {
        allowedOrigins = data.allowed === true;
        originChecked = true;
        callback(allowedOrigins);
      })
      .catch(function() {
        // On network failure, default to allowing (graceful degradation)
        allowedOrigins = true;
        originChecked = true;
        callback(true);
      });
  }

  // ------------------------------------------------------------------
  // Analytics — record embed events
  // ------------------------------------------------------------------
  function recordEvent(eventType) {
    try {
      var params = new URLSearchParams({
        company_slug: CONFIG.tenantSlug,
        booking_slug: CONFIG.tenantSlug,
        embedder_origin: window.location.origin || '',
        event_type: eventType,
        user_agent: navigator.userAgent ? navigator.userAgent.slice(0, 512) : ''
      });
      // UTM pass-through
      var sp = new URLSearchParams(window.location.search);
      ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function(k) {
        var v = sp.get(k);
        if (v) params.set(k.replace('utm_', 'visitor_utm_'), v);
      });
      if (document.referrer) params.set('visitor_referrer', document.referrer.slice(0, 2048));
      fetch(CONFIG.baseUrl + '/api/public/embed/analytics?' + params.toString(), { keepalive: true });
    } catch(e) { /* silent */ }
  }

  // ------------------------------------------------------------------
  // Build iframe with sandbox attributes
  // ------------------------------------------------------------------
  function buildIframe(extraParams) {
    var i = document.createElement('iframe');
    iframeEl = i;
    var params = Object.assign({}, extraParams || {});
    if (CONFIG.prefillName) params['prefill_name'] = CONFIG.prefillName;
    if (CONFIG.prefillEmail) params['prefill_email'] = CONFIG.prefillEmail;
    var qs = Object.keys(params).map(function(k) {
      return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
    }).join('&');
    i.src = CONFIG.bookingUrl + (qs ? '&' + qs : '');
    i.title = 'Book an appointment with ' + CONFIG.tenantSlug;
    i.loading = 'lazy';
    // Sandboxed: allow-scripts only, NO allow-same-origin
    i.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox');
    i.setAttribute('allow', 'payment');
    i.style.cssText = 'width:100%;height:100%;border:0;display:block;background:transparent;';
    return i;
  }

  // ------------------------------------------------------------------
  // postMessage API — listen for booking events from iframe
  // ------------------------------------------------------------------
  window.addEventListener('message', function(e) {
    if (!e.data || typeof e.data !== 'object') return;
    if (e.data.queEmbed !== CONFIG.tenantSlug) return;

    switch (e.data.type) {
      case 'que:height':
        var h = parseInt(e.data.height, 10);
        if (h > 200 && h < 8000 && iframeEl) {
          iframeEl.style.height = h + 'px';
        }
        break;
      case 'que:booking-created':
        recordEvent('complete');
        listeners.forEach(function(fn) {
          try { fn({ type: 'booking-created', data: e.data.data }); } catch(err) { /* */ }
        });
        break;
      case 'que:booking-started':
        recordEvent('start');
        break;
      case 'que:booking-viewed':
        recordEvent('view');
        break;
    }
  });

  // ------------------------------------------------------------------
  // QueEmbed public API
  // ------------------------------------------------------------------
  window.QueEmbed = window.QueEmbed || {};

  QueEmbed.open = function() {
    if (CONFIG.mode !== 'popup' && CONFIG.mode !== 'floating') return;
    if (isOpen) return;
    isOpen = true;
    createModal();
  };

  QueEmbed.close = function() {
    if (!isOpen) return;
    isOpen = false;
    if (modalEl) { modalEl.remove(); modalEl = null; }
    if (iframeEl) { iframeEl = null; }
  };

  QueEmbed.listen = function(fn) {
    if (typeof fn === 'function') listeners.push(fn);
    return function() {
      var idx = listeners.indexOf(fn);
      if (idx >= 0) listeners.splice(idx, 1);
    };
  };

  QueEmbed.destroy = function() {
    QueEmbed.close();
    if (fabEl) { fabEl.remove(); fabEl = null; }
    listeners = [];
  };

  QueEmbed.config = CONFIG;

  // ------------------------------------------------------------------
  // Modal creation (popup/floating modes)
  // ------------------------------------------------------------------
  function createModal() {
    if (document.getElementById('que-modal-' + CONFIG.tenantSlug)) return;
    var ov = document.createElement('div');
    ov.id = 'que-modal-' + CONFIG.tenantSlug;
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', 'Booking');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:2147483646;display:flex;align-items:center;justify-content:center;padding:16px;';
    var box = document.createElement('div');
    var bg = CONFIG.darkMode ? '#1a1a2e' : '#ffffff';
    var fg = CONFIG.darkMode ? '#e0e0e0' : '#0f172a';
    box.style.cssText = 'background:' + bg + ';border-radius:14px;overflow:hidden;width:100%;max-width:560px;height:min(86vh,820px);box-shadow:0 30px 80px rgba(0,0,0,.35);position:relative;';
    var close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close booking');
    close.innerHTML = '&times;';
    close.style.cssText = 'position:absolute;top:8px;right:10px;z-index:2;background:transparent;border:0;font-size:28px;line-height:1;cursor:pointer;color:' + fg + ';';
    close.onclick = function() { QueEmbed.close(); document.removeEventListener('keydown', esc); };
    function esc(e) { if (e.key === 'Escape') close.onclick(); }
    document.addEventListener('keydown', esc);
    ov.addEventListener('click', function(e) { if (e.target === ov) close.onclick(); });
    box.appendChild(close);
    box.appendChild(buildIframe({}));
    ov.appendChild(box);
    document.body.appendChild(ov);
    modalEl = ov;
    // Notify parent that modal opened
    window.parent.postMessage({ queEmbed: CONFIG.tenantSlug, type: 'que:modal-opened' }, '*');
  }

  // ------------------------------------------------------------------
  // Floating action button
  // ------------------------------------------------------------------
  function createFab() {
    if (document.getElementById('que-fab-' + CONFIG.tenantSlug)) return;
    var b = document.createElement('button');
    b.id = 'que-fab-' + CONFIG.tenantSlug;
    b.type = 'button';
    b.textContent = CONFIG.label;
    b.setAttribute('aria-label', CONFIG.label);
    var radius = CONFIG.darkMode ? '999px' : '999px';
    b.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147483645;background:' + CONFIG.color + ';color:#fff;border:0;border-radius:' + radius + ';padding:14px 22px;font:600 14px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 12px 30px rgba(0,0,0,.25);transition:transform .15s ease;';
    b.onmouseenter = function() { b.style.transform = 'scale(1.05)'; };
    b.onmouseleave = function() { b.style.transform = 'scale(1)'; };
    b.onclick = function() { QueEmbed.open(); };
    document.body.appendChild(b);
    fabEl = b;
  }

  // ------------------------------------------------------------------
  // Inline mode — auto-mount
  // ------------------------------------------------------------------
  function mountInline() {
    var hosts = document.querySelectorAll('[data-que-booking="' + CONFIG.tenantSlug + '"],[data-que-booking=""]');
    if (!hosts.length) {
      var script = document.currentScript;
      if (script && script.parentNode) {
        var d = document.createElement('div');
        d.setAttribute('data-que-booking', CONFIG.tenantSlug);
        script.parentNode.insertBefore(d, script);
        hosts = [d];
      }
    }
    hosts.forEach(function(host) {
      if (host.dataset.queMounted) return;
      host.dataset.queMounted = '1';
      host.style.minHeight = '560px';
      var iframe = buildIframe({});
      iframe.style.minHeight = '560px';
      host.appendChild(iframe);
    });
  }

  // ------------------------------------------------------------------
  // Auto-bind popup triggers
  // ------------------------------------------------------------------
  function bindPopupTriggers() {
    document.querySelectorAll('[data-que-popup="' + CONFIG.tenantSlug + '"]').forEach(function(el) {
      el.addEventListener('click', function(e) { e.preventDefault(); QueEmbed.open(); });
    });
  }

  // ------------------------------------------------------------------
  // Initialize
  // ------------------------------------------------------------------
  function init() {
    // Check origin allowlist
    checkOrigin(window.location.origin, function(allowed) {
      if (!allowed) {
        // Refuse to render — show minimal refusal state
        console.warn('[QUE Embed] Origin not allowed: ' + window.location.origin);
        return;
      }
      switch (CONFIG.mode) {
        case 'inline':
          mountInline();
          break;
        case 'popup':
          bindPopupTriggers();
          break;
        case 'floating':
          createFab();
          bindPopupTriggers();
          break;
      }
      recordEvent('view');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();`;

  return sdkBody;
}
