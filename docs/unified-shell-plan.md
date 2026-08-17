# QUE unified website system — plan & audit (2026-08-17)

User guide: /home/ubuntu/upload/pasted_content_5.txt (P0 freeze → P16 page matrix; DoD at end). Core demand: ONE BRAND → ONE SHELL → MANY PURPOSEFUL PAGES. Every public page must render the SAME global header (logo, Product/Solutions/Resources/Pricing/Company mega groups, search where appropriate, Sign in, primary CTA) and SAME global footer (Product/Solutions/Resources/Company/Legal columns + copyright). No page outside the shell.

## AUDIT UPDATE (architecture decision)
Renderer landscape discovered:
- `/platform/*` + `/solutions/*` use `MarketingPageView` (marketing-page.tsx) — renders main only, NO header/footer. These are pages the visitor sees WITHOUT the shell. PRIORITY FIX.
- `/features`, `/why-que` etc. use `GovernedMarketingContentPage` — already renders PublicSiteNav at line 68 + footer.
- `que-flagship-landing.tsx` renders PublicSiteNav + its own tiny footer (.que-flagship__footer).
- `/docs` layout has sidebar + "No docs yet." placeholder.
- Platform pages (booking-engine, headless-cms, payments, analytics, integrations, clinics-medspas, studios-salons, multi-location-teams, enterprise) are in src/lib/marketing-content.ts.
DECISION: Build `GlobalSiteShell` (src/components/global-site-shell.tsx) = header (PublicSiteNav with active-route highlighting) + `QueSiteFooter` (new). Wrap MarketingPageView + docs layout + flagship landing footer in the shell instead of letting pages self-render. Keep GovernedMarketingContentPage's own nav but also add footer consistency. Replace flagship landing's .que-flagship__footer with QueSiteFooter.

## Audit findings (local repo /home/ubuntu/quesystem2-full)
- Routes: index, features, why-que, pricing, solutions.index, solutions.$slug, platform.$slug, documentation, docs (layout w/ sidebar), docs.index, docs.$slug, resources, blog (+blog.$slug), contact, security, legal.$slug, legal.privacy, legal.terms, refund-policy, about, help, support, status, auth.* u.$slug.* _authenticated
- HEADER: `PublicSiteNav` (src/components/public-site-nav.tsx) is ALREADY shared + mature mega menu (keyboard Escape/outside-click/focus, mobile dialog). Used by flagship landing, blog, governed page renderers. Nav groups: Product (features, why-que, platform/booking-engine, platform/headless-cms, documentation, pricing), Solutions (overview + 3 slugs), Resources (resources, blog, docs), Company (contact, security, legal/privacy). Actions: Sign in + "Start with QUE" → /auth.
- FOOTER problem: flagship landing has its own tiny `.que-flagship__footer` (brand line + copyright, lines ~406-413 que-flagship-landing.tsx). `.que-public-footer` exists in styles.css (~6954) and is used only in src/routes/index.tsx (the OLD landing?) — NOT in the flagship landing component. Other governed pages: check whether GovernedMarketingContentPage renders footer (yes — footer detected in governed-marketing-content-page, governed-phase-8, que-flagship-landing, staff-flow-view, blog routes).
- Docs: `/docs` layout has sidebar; "No docs yet." placeholder exists when CMS returns 0 (P10 forbids this).
- "reserved for" markers exist in decision-deck.tsx, execution-routes.ts, flow-view.ts, phase-2-design.ts (libs — check whether any render into public pages).
- P9: content claims to audit: medical compliance, WhatsApp automation, payroll, NPS, data residency, franchise economics — check marketing-content .md files for these claims.

## Implementation plan (phases)
1. **GlobalShell component** `src/components/global-site-shell.tsx`: accepts {children} + optional pageMeta (active path highlighting); renders PublicSiteNav header + new `QueSiteFooter` (columns Product/Solutions/Resources/Company/Legal, copyright, social placeholder avoided). Refactor each public route to wrap content in shell. Routes using shell: index (flagship landing), features, why-que, pricing, solutions.*, platform.*, documentation, docs (docs has own sidebar layout — keep shell header only? shell header required by matrix), resources, blog, blog.$slug, contact, security, legal.*, refund-policy.
2. **QueSiteFooter** `src/components/que-site-footer.tsx`: columns Product (Features, Why QUE, Pricing), Solutions (Clinics & Medspas, Studios & Salons, Multi-location Teams), Resources (Documentation, Resources, Blog), Company (Contact, Security), Legal (Privacy, Terms, Refund Policy). CSS in styles.css namespace `.que-site-footer`.
3. **Nav refinements**: parent groups link to real destinations (Product→? currently no top-level; add links: Product group header → features? Better: make group label clickable → "/features" isn't right; guide says "Every parent should be a real destination" — Product → /features? No — add parent links: Product→"/features"? ambiguous. Choose: Product → /features, Solutions → /solutions, Resources → /resources, Company → /contact? Safer: label clickable navs to each overview). Pricing standalone top-level link per guide ("Pricing" listed in header). Add /about? Guide Company: About, Contact — but no /about page; keep existing valid links only ("Only include routes that actually exist").
4. **Homepage trim (P4)**: flagship landing keeps hero/product/problem/transformation/overview/benefits; ensure NO "reserved for approved outcome" style internal notes render (check TransformationScene / content for those phrases in que-flagship-landing.tsx and phase-2-design).
5. **Features rewrite toward human experience (P5/P6)**: restructure content rendering to lead with human problem → QUE moment → outcome → mechanism. Governed content is in docs/marketing-content/features.md — check the renderer (governed-marketing-content-page) for ordering; add "fun & hopeful" copy touches + before/after.
6. **Solutions pages (P7/P8)**: governed renderers must use shell; breadcrumb (Solutions → name); personality accents via CSS custom props per slug; claim audit (P9) — remove/mark unsupported claims (medical compliance, WhatsApp, payroll, NPS, franchise, data residency) in solutions content files.
7. **Docs (P10)**: replace "No docs yet." with a real curated doc entry index built from docs/marketing-content/*.md (docs slugs come from CMS or content contract). Sidebar categories: Introduction, Getting Started, Concepts, Bookings, Scheduling, Customers, Teams, Resources, Payments, Forms, Integrations, Embeds, API, Webhooks, Security, Self-hosting, Troubleshooting.
8. **Contact (P11)**: hero "Talk to QUE", qualification, routing, assurance — uses shell (verify).
9. **Contrast (P12)**: audit --que support greys; no low-opacity-grey important text; check hero text contrast.
10. **QA matrix (P15/P16)**: smoke all 15 routes × mobile UA 360/430 via curl headers + HTML checks; fill matrix in docs/unified-shell-plan.md.

## Validation/build recipes
- Route gen: `npx --yes @tanstack/router-cli generate` (with --yes to skip prompt)
- Build: `rm -rf .output node_modules/.nitro .tanstack && NITRO_PRESET=node-server RUNTIME=node pnpm exec vite build`
- Start: `env RUNTIME=node PORT=4321 HOST=0.0.0.0 NODE_ENV=production node .output/server/index.mjs` (from repo root with envs sourced: `source /home/ubuntu/.user_env`)
- Port 4321 preview; expose via `expose` tool
- Push: `git push origin main` — PAT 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 works (newer ghp_Y0lzp... invalid); remote currently set to https://x-access-token:TOKEN@github.com/devrahmanbd/quesystem2.git
- Blog bug note: nested /blog/$slug renders because BlogIndex returns <Outlet /> when location.pathname !== "/blog" (useLocation). Article routes must stay as-is; do not regenerate route tree with new route files (causes vite circular chunk bug).
- Current git state: main matches origin (4f60e4d). Working tree clean.
