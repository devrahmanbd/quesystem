# ADR 2026-09-08 — Defer Dynamic OG Image Generation in Favor of Multi-Tier Static Fallbacks

**Status:** Accepted · **Decides:** TODO.md step 193 · **Applies to:** Phase K (steps 189–194)

## Context

Social sharing previews (Open Graph `og:image` and Twitter Card `twitter:image`) drive discoverability when prospective clients share landing pages, blog articles, and service booking links on messaging apps (WhatsApp, Slack, iMessage) and social networks (LinkedIn, X, Facebook).

Many modern content systems attempt on-the-fly server-side rasterization of Open Graph images using headless browser automation (e.g. Puppeteer/Chromium, Playwright), Node-Canvas, or Satori/Resvg SVG-to-PNG pipelines.

However, in QUE's multi-tenant booking and content architecture, server-side dynamic rasterization introduces unacceptable operational risks:
1. **Severe Cold-Start and Latency Penalties:** Spawning headless Chromium or executing Resvg native bindings on serverless edge runtimes (Cloudflare Workers, V8 isolates, micro-containers) adds 500ms–2500ms to preview generation requests and consumes 100MB+ RAM per instance.
2. **Denial-of-Service / CPU Exhaustion Risk:** Social scrapers (Twitterbot, LinkedInBot, FacebookExternalHit) crawl links concurrently upon sharing. Unbounded on-the-fly image rendering creates an un-rate-limited CPU exhaustion vector that starves real-time appointment booking workflows.
3. **C2 Enterprise Domain Isolation & Sandboxing:** Native binary dependencies (cairo, pango, libpng) complicate multi-architecture Docker container deployments and self-hosted environments.
4. **Maintenance Overhead & Visual Brittleness:** Template canvas engines break when font glyphs, long multi-line titles, or non-Latin scripts overflow layout bounding boxes.

## Decision

**Explicitly defer dynamic server-side raster/canvas OG image generation. Instead, enforce a deterministic, zero-latency 5-tier fallback hierarchy ending in lightweight platform SVG generation.**

### The 5-Tier Fallback Hierarchy (`resolveSocialImage`):
1. **Per-Object Explicit Override:** `seo_meta.og_image` specified in the page/post SEO & Social metabox.
2. **Content Media:** The post's uploaded `featuredImageUrl` or page's designated primary media asset.
3. **Tenant-Wide OG Default:** `seo_settings.default_og_image` configured in the tenant's SEO Settings Center.
4. **Company Hero Fallback:** The company's primary brand hero banner (`companies.hero_image_url`).
5. **Platform SVG Generator:** Lightweight, deterministic SVG endpoint `/api/public/og/:slug.svg` styled with the tenant's primary brand color, name, and Signal Atlas tokens.

### Twitter Card Type Contract (`resolveTwitterCard`):
- When an image candidate is resolved (tiers 1–4) or explicit override is set, emit `summary_large_image`.
- When falling back to standard profile visuals, emit `summary`.

## Trade-offs & Consequences

| Dimension | Decision Impact |
|---|---|
| **Performance & Latency** | **Sub-millisecond resolution**; zero Chromium/canvas cold start; edge micro-cached. |
| **System Reliability** | Zero risk of crawler traffic causing CPU exhaustion on the Node app tier or edge. |
| **Asset Portability** | Works identically on self-hosted Docker, Cloudflare Workers, and standard Node runtime without native C++ libraries. |
| **Visual Polish** | High-fidelity branding via curated featured images, hero banners, and vector SVG fallback. |
| **Future Extensibility** | When dynamic visual cards are revisited, the resolution engine can slot a pre-rendered or edge-cached PNG generator into Tier 5 without changing consumer routes. |

## Re-evaluation Triggers

1. Availability of a zero-dependency, WebAssembly-isolated rasterizer that operates under 15ms with < 5MB memory overhead.
2. Direct owner requirement for dynamic typography composite cards for social proof marketing.
