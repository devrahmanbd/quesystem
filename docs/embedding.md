# QUE Embed — governed publications (legacy guide retired)

> **Status: legacy embed retired.** The slug-based embed script described
> below (`/embed/que-embed.v1.js`, `/api/public/embed/{slug}.js`) returns
> HTTP 410. The current path is a governed embed publication created in
> the workspace (Embed settings): allow the exact host origin and use
> the snippet QUE generates for that publication, or simply link to the
> public booking page. The historical guide below is retained for
> reference only — do not ship its snippets.

QUE provides a production-grade embed SDK that lets you integrate booking widgets directly into your website. The SDK supports three embedding modes, theme customization, and programmatic control via the `QueEmbed` API.

## Quick Start

Add the following script tag to your HTML page:

```html
<script src="https://que.qubickle.com/embed/que-embed.v1.js?tenant=your-slug&mode=inline"></script>
<div data-que-booking="your-slug"></div>
```

Replace `your-slug` with your organization's slug.

## Embedding Modes

### Inline Mode (default)

The booking widget renders directly in the page at the location of the `[data-que-booking]` element.

```html
<script src="https://que.qubickle.com/embed/que-embed.v1.js?tenant=your-slug&mode=inline"></script>
<div data-que-booking="your-slug"></div>
```

### Popup Mode

The widget opens in a modal dialog when triggered. Attach the `data-que-popup` attribute to any element:

```html
<script src="https://que.qubickle.com/embed/que-embed.v1.js?tenant=your-slug&mode=popup"></script>
<button data-que-popup="your-slug">Book Now</button>
```

### Floating Widget Mode

A floating action button appears in the bottom-right corner of the page:

```html
<script src="https://que.qubickle.com/embed/que-embed.v1.js?tenant=your-slug&mode=floating&label=Book+Meeting&color=%230f172a"></script>
```

## URL Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `tenant` | string | required | Your organization slug |
| `mode` | string | `inline` | One of: `inline`, `popup`, `floating` |
| `color` | string | `#0f172a` | Accent color for the floating button (hex) |
| `label` | string | `Book now` | Text label for the floating button |
| `dark` | boolean | `false` | Enable dark mode styling (`1` or `true`) |
| `prefillName` | string | — | Pre-fill customer name field |
| `prefillEmail` | string | — | Pre-fill customer email field |

## QueEmbed JavaScript API

The SDK exposes a global `QueEmbed` object for programmatic control:

```javascript
// Open the booking modal (popup/floating mode)
QueEmbed.open();

// Close the booking modal
QueEmbed.close();

// Listen for booking events
const unsubscribe = QueEmbed.listen(function(event) {
  if (event.type === 'booking-created') {
    console.log('Booking created:', event.data);
  }
});

// Stop listening
unsubscribe();

// Destroy the widget entirely
QueEmbed.destroy();
```

### Event Types

| Event | Triggered When |
|-------|---------------|
| `booking-created` | A booking is successfully completed |
| `booking-started` | A visitor begins the booking flow |
| `booking-viewed` | The widget is loaded/visible |

## Origin Allowlist

QUE supports restricting which domains can embed your booking widget. This prevents unauthorized sites from displaying your booking page.

### Configuring Allowed Origins

Add allowed origins in the QUE dashboard under **Settings → Embedding → Allowed Origins**.

Each entry can be:
- A specific origin: `https://example.com`
- A wildcard: `*` (allows all origins — not recommended for production)

When no allowlist entries exist, all origins are allowed by default (backward compatibility).

### How It Works

1. The embed script checks the embedder's `window.location.origin` against the allowlist
2. If the origin is not allowed, the widget refuses to render and logs a warning
3. The check is performed client-side for UX, but the booking page also enforces the restriction server-side

## Security Features

- **Sandboxed iframe**: The booking widget runs in a sandboxed iframe with `allow-scripts` only (no `allow-same-origin`)
- **Origin validation**: Both client-side (embed script) and server-side (booking page) origin checks
- **Rate limiting**: Embed script fetches are rate-limited per IP (ANONYMOUS tier: 60 requests/minute)
- **UTM pass-through**: Query parameters like `utm_source` are automatically forwarded to the booking page

## Analytics

QUE automatically tracks embed analytics per origin:
- **Views**: Widget loaded on the page
- **Starts**: Visitor began the booking flow
- **Completions**: Booking successfully created

View analytics in the dashboard under **Settings → Embedding → Analytics**.

## Dark Mode

Enable dark mode for the popup/modal styling:

```html
<script src="https://que.qubickle.com/embed/que-embed.v1.js?tenant=your-slug&mode=popup&dark=1"></script>
```

## Pre-filling Customer Data

For logged-in visitors on your site, pre-fill their name and email:

```html
<script src="https://que.qubickle.com/embed/que-embed.v1.js?tenant=your-slug&mode=inline&prefillName=John+Doe&prefillEmail=john@example.com"></script>
```

## Mobile Responsiveness

The embed SDK is fully responsive:
- **390px**: Full-width inline mode, modal takes 95% viewport width
- **768px+**: Standard modal sizing (max 560px width)
- Floating button: Fixed bottom-right, touch-friendly (48px+ tap target)

## Versioning

The SDK URL is versioned (`que-embed.v1.js`). Future versions will be published as `que-embed.v2.js`, etc. Each version is immutable and stable. Breaking changes will only occur in new major versions.

**Current version**: v1 (published 2026-08-18)

## Changelog

### v1.0.0 (2026-08-18)
- Initial release
- Three embedding modes: inline, popup, floating
- Theme customization (color, label, dark mode)
- `QueEmbed` JavaScript API (open/close/listen/destroy)
- Origin allowlist support
- Embed analytics (view/start/complete)
- Sandboxed iframe security
- UTM pass-through
- Pre-fill customer data
