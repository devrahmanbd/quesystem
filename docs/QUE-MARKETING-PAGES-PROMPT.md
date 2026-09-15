# QUE Marketing Surface Redesign — 7-Page Nav, Premium Execution

## Project Context

QUE is a multi-tenant booking, CMS, and visual page-builder SaaS for appointment businesses
(medspas, wellness clinics, salons, studios, fitness trainers). Stack: TanStack Start (React 19,
Vite 7), Tailwind v4, Supabase. Deployed on Cloudflare Workers.

**Current problem:** `src/styles.css` is 36,000 lines — a monolithic CSS file containing all
marketing page styles. This must be decomposed into per-route CSS modules or Tailwind utility
classes to stay maintainable.

**Current nav has 15+ links.** We are collapsing to 7 core nav items. Each page must be a
self-contained route with its own scoped styles (CSS modules, Tailwind @apply, or inline Tailwind)
— NOT additions to styles.css.

---

## 1. NAVIGATION ARCHITECTURE (7 Items)

Restructure the public nav from the current 15+ items to exactly 7:

| # | Nav Item | Route | Content Scope |
|---|----------|-------|---------------|
| 1 | **Home** | `/` | Hero, social proof, product overview, roles, pricing teaser, FAQ, CTA |
| 2 | **Products** | Dropdown → "Why QUE" (`/why-que`), "Features" (`/features`) | Two sub-pages under one parent |
| 3 | **Pricing** | `/pricing` | Full pricing comparison, plan details, FAQ |
| 4 | **About** | `/about` | Company story, mission, team, careers, contact — all in one page |
| 5 | **Blog** | `/blog` | Blog index + individual posts (`/blog/$slug`) |
| 6 | **Docs** | `/docs` | Documentation hub + individual docs (`/docs/$slug`) |
| 7 | **CTA** | "Start Free Trial" → `/auth?mode=signup` | Button only, not a page |

**Products dropdown behavior:**
- Desktop: hover/click reveals "Why QUE" and "Features" as a 2-item mega or simple dropdown
- Mobile: expandable accordion under "Products"
- NO other dropdowns. The nav is flat and fast.

**Footer expands** to cover the full sitemap (Solutions, Compare, Security, Resources,
Legal, etc.) — these are discoverable via footer, not the nav bar.

---

## 2. DESIGN SYSTEM (Non-Negotiable Tokens)

Use QUE's existing DESIGN.md tokens. Do NOT invent new colors or fonts.

### Colors
- **Ink:** `#0A0A0A` (headings, primary text)
- **Body:** `#374151` (prose)
- **Muted:** `#6B7280` (secondary copy — NEVER below 5.5:1 contrast)
- **Canvas:** `#FFFFFF` (page background)
- **Surface-soft:** `#F9FAFB` (alternating sections)
- **Action Blue:** `#1877F2` (primary CTAs, active states, focus rings)
- **Action Blue Hover:** `#0866FF`
- **Calm Pink Surface:** `#FFF5F6` (gentle section tinting)
- **Calm Pink Border:** `#FFE4E8` (card borders, pill badges)
- **Calm Pink Deep:** `#E11D48` (calm accent text)
- **Success:** `#10B981`
- **Hairline:** `#E5E7EB` (card borders, dividers)

### Typography
- **Display:** Sora (headings h1–h3, section eyebrows, button labels)
- **Body:** Manrope (prose, feature descriptions, form inputs)
- **Data:** JetBrains Mono (pricing figures, time slots, stats)

### Type Scale
| Token | Size | Weight | Font |
|-------|------|--------|------|
| display-xl | 64px | 700 | Sora |
| display-lg | 48px | 700 | Sora |
| display-md | 36px | 650 | Sora |
| title-lg | 22px | 700 | Manrope |
| title-md | 18px | 600 | Manrope |
| body-md | 16px | 400 | Manrope |

### Spacing
- Section padding: `96px` vertical (desktop), `48px` (mobile)
- Card padding: `32px` (desktop), `24px` (mobile)
- Container max-width: `1200px` with `32px` horizontal margin

### Buttons
- **Primary:** bg `#1877F2`, text `#FFFFFF`, height `48px`, radius `8px`
- **Secondary:** bg `#FFFFFF`, border `#E5E7EB`, text `#0A0A0A`
- **Calm:** bg `#FFF5F6`, border `#FFE4E8`, text `#E11D48`
- Mobile: primary CTAs go full-width

### Breakpoints (3 gates only)
| Name | Query | Max-Width | Columns |
|------|-------|-----------|---------|
| sm | < 768px | 100% | 4 |
| md | ≥ 768px | 720px | 8 |
| lg | ≥ 1200px | 1200px | 12 |

---

## 3. ANTI-SLOP RULES (From Hallmark + Design-Taste + Frontend-Design)

These are hard constraints. Violating any = redo.

### Banned Patterns
1. **No AI-purple gradients** — QUE uses Facebook Blue + Calm Pink, not purple glow
2. **No Inter font** — Sora + Manrope + JetBrains Mono (already locked)
3. **No identical 3-column feature cards** — use asymmetric grids, zigzag, or bento layouts
4. **No centered hero with gradient blob** — use split-screen or left-aligned content
5. **No eyebrow labels above every section** — max 1 eyebrow per 3 sections
6. **No "transition: all"** — specify changed properties explicitly
7. **No pure black `#000000`** — use `#0A0A0A` (QUE ink)
8. **No italic headers** — emphasis via weight, accent color, or underline
9. **No em-dashes as design flourish** — use commas or periods
10. **No fake screenshots with divs** — use real product images or omit
11. **No invented metrics** — "trusted by 50,000+" is banned unless real
12. **No `h-screen`** — use `min-h-[100dvh]` for viewport sections
13. **No horizontal scroll on mobile** — `overflow: clip` on backgrounds
14. **No washed-out gray-on-gray** — muted text minimum 5.5:1 contrast
15. **No duplicate CTA intent** — one "Start Free Trial" label everywhere, not mixed variants

### Required Patterns
1. **Concentric radii** — outer card `12px` = inner badge `8px` + padding `4px`
2. **44×44px minimum touch targets** on all interactive elements
3. **`text-wrap: balance`** on headings, `text-wrap: pretty` on body
4. **`font-variant-numeric: tabular-nums`** on pricing figures
5. **Focus rings:** 2px solid `#1877F2` with 2px offset
6. **Section rhythm:** alternate white `#FFFFFF` with soft `#F9FAFB` or calm `#FFF5F6`
7. **Hero fits in initial viewport** — headline max 2 lines, subtext max 20 words, CTAs visible
8. **Nav renders single line on desktop** — condense if needed, never wrap to 2 lines
9. **Mobile nav:** full-screen overlay with backdrop blur, staggered link reveal
10. **Scroll reveal:** elements enter with `translate-y-16 blur-md opacity-0` → resolved over 800ms, using Motion's `whileInView` or IntersectionObserver — never `window.addEventListener('scroll')`

---

## 4. PAGE-BY-PAGE SPEC

### 4.1 Home (`/`)
**Goal:** Convert visitor to sign-up in < 60 seconds.
**Sections:**
1. **Hero** — Split: left = headline + subtext + dual CTA (Start Free Trial + View Demo), right = product mockup or live calendar visual
2. **Social Proof Bar** — Logo wall of recognizable brands (real logos only, no text wordmarks)
3. **Problem Statement** — "Stop no-shows. Fill every treatment room." — 3 pain points with icons
4. **How It Works** — 3-step flow (Setup → Sync → Grow) with numbered progression
5. **Features Grid** — Asymmetric bento: 1 large feature + 4 smaller, real product screenshots
6. **Roles Section** — Owner vs Staff vs Customer views, tabbed or stacked
7. **Pricing Teaser** — 3 tiers from live config, CTA to /pricing
8. **Testimonials** — Max 3 quotes, real names + roles, 3-line max quotes
9. **FAQ** — Accordion, 5-6 questions from real support tickets
10. **Final CTA** — Full-width calm pink surface, "Start your 14-day free trial"
11. **Footer** — Full sitemap, legal links, social links

### 4.2 Why QUE (`/why-que`)
**Goal:** Differentiate from Cal.com, Calendly, Acuity.
**Sections:**
1. **Hero** — "Why teams switch to QUE" — outcome-focused headline
2. **Comparison Table** — QUE vs competitors (real feature matrix, not fake)
3. **3 Deep Dives** — No-show protection, Multi-location management, Page builder — each with product screenshot
4. **Migration CTA** — "Switch in under 10 minutes"

### 4.3 Features (`/features`)
**Goal:** Show full capability without overwhelming.
**Sections:**
1. **Hero** — "Everything your appointment floor needs"
2. **Feature Categories** — Grouped by: Booking, Payments, Content, Embeds, Security
3. **Each category** — 2-3 features with icons, short descriptions, product screenshots
4. **Integration Grid** — Calendar, payment, email, SMS integrations
5. **CTA** — "Start building with QUE"

### 4.4 Pricing (`/pricing`)
**Goal:** Clear plan comparison, reduce decision friction.
**Sections:**
1. **Hero** — "Simple pricing, no surprises"
2. **Plan Cards** — 3 tiers from live `getMarketingConfig()`, featured tier highlighted with calm pink
3. **Feature Comparison Matrix** — Horizontal scroll on mobile, full table on desktop
4. **FAQ** — Pricing-specific questions (billing, refunds, per-booking fees)
5. **Trust Signals** — "No per-booking fees · Cancel anytime · 14-day free trial"
6. **Final CTA** — Match hero CTA

### 4.5 About (`/about`)
**Goal:** Build trust, show the team, cover Company submenu content.
**Sections:**
1. **Hero** — Company mission statement
2. **Story** — Origin, why QUE exists (2-3 paragraphs max)
3. **Values** — 4 core values with icons
4. **Team** — Grid of team members (photos if available, else initials)
5. **Careers** — Open positions or "We're hiring" CTA
6. **Contact** — Simple form or email link + office info
7. **Legal Links** — Privacy, Terms, Refund Policy

### 4.6 Blog (`/blog`)
**Goal:** SEO content hub, establish authority.
**Sections:**
1. **Hero** — "Insights for appointment businesses"
2. **Featured Post** — Large card with image
3. **Post Grid** — 2-3 columns, image + title + excerpt + date
4. **Categories** — Filter pills (Product, Industry, Guide)
5. **Newsletter CTA** — "Get weekly insights" with email capture

### 4.7 Docs (`/docs`)
**Goal:** Developer + user documentation hub.
**Sections:**
1. **Hero** — "Documentation" with search bar
2. **Category Cards** — Getting Started, API Reference, Embed Guide, Page Builder
3. **Quick Links** — Most popular docs
4. **Sidebar navigation** on individual doc pages

---

## 5. CSS ARCHITECTURE (Fix the 36K-Line Problem)

**Do NOT add to `src/styles.css`.** Instead:

1. **Each route gets its own CSS module** or uses Tailwind utilities inline:
   - `src/routes/index.tsx` → `src/routes/index.module.css` or Tailwind classes
   - `src/routes/pricing.tsx` → `src/routes/pricing.module.css` or Tailwind
   - etc.

2. **Shared tokens** go in `src/styles/tokens.css` (design tokens only — colors, fonts, spacing)
3. **Shared components** go in `src/styles/components.css` (button, card, badge, input)
4. **Migration strategy:**
   - Extract existing `.que-public-*` classes from styles.css into modules
   - Replace with Tailwind utilities where possible
   - Keep styles.css only for legacy routes until fully migrated

---

## 6. MOTION & MICRO-INTERACTIONS

- **Max animation duration:** 320ms
- **Easing:** `cubic-bezier(0.16, 1, 0.3, 1)` for entrances
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` → all durations 0
- **Hero entrance:** staggered fade-up (headline → subtext → CTAs, 100ms delay between)
- **Card hover:** subtle `translateY(-2px)` + shadow lift, 200ms
- **Button press:** `scale(0.98)` on `:active`
- **Mobile menu:** backdrop blur + staggered link reveal from bottom
- **Scroll reveals:** `IntersectionObserver` based, `once: true`, fade + translateY(24px)
- **No infinite loops**, no parallax scroll hijacking, no GSAP ScrollTrigger for marketing pages (keep it lightweight)

---

## 7. SEO & ACCESSIBILITY

- Every page gets: `<title>` ≤ 60 chars, `<meta description>` ≤ 155 chars, canonical URL, Open Graph tags
- JSON-LD: Organization (homepage), FAQPage (home, pricing), Product (home), BreadcrumbList (all)
- Structured data emitted SSR-only (guard: `typeof window !== "undefined" ? [] : [...]`)
- WCAG 2.2 AA: contrast ≥ 4.5:1, tap targets ≥ 44×44px, keyboard nav, aria-labels on all interactive elements
- Zero console errors, zero hydration mismatches

---

## 8. CONVERSION COPYWRITING RULES

- **Headlines:** Outcome for the business owner, not feature descriptions
  - Good: "Stop No-Shows. Fill Every Treatment Room."
  - Bad: "Our AI-Powered Scheduling Algorithm Optimizes Your Calendar"
- **Subheadlines:** Mechanism + proof in ≤ 22 words
- **CTAs:** "Start 14-Day Free Trial" (primary) + "View Live Demo" (secondary)
- **Ban jargon:** No "signal layer", "governed floor", "kept promises" — use plain business language
- **Active voice:** "Automate reminders" not "Reminders can be automated"
- **Specificity:** "4 hours every week" beats "save time"
- **One CTA per intent:** "Start Free Trial" everywhere — not "Get Started" + "Sign Up" + "Try Free"

---

## 9. EXECUTION ORDER

1. **Create token file** — `src/styles/tokens.css` with all design tokens as CSS custom properties
2. **Create shared components CSS** — buttons, cards, badges, inputs
3. **Build Home page** — full redesign with new nav, all 11 sections
4. **Build Pricing page** — plan cards, comparison matrix
5. **Build Features page** — feature grid with categories
6. **Build Why QUE page** — comparison + deep dives
7. **Build About page** — company + team + careers + contact
8. **Build Blog index** — post grid with categories
9. **Build Docs hub** — category cards + search
10. **Update global nav** — implement 7-item nav with Products dropdown
11. **Update footer** — full sitemap with all old routes discoverable
12. **Migrate styles.css** — extract `.que-public-*` classes into route modules
13. **Test** — responsive at 375px, 390px, 768px, 1200px; keyboard nav; screen reader; Lighthouse
14. **Verify** — zero console errors, zero hydration mismatches, all pages pass WCAG AA

---

## 10. VERIFICATION CHECKLIST

Before marking any page complete:
- [ ] Renders correctly at 375px, 390px, 768px, 1200px
- [ ] No horizontal scroll on any viewport
- [ ] All interactive elements ≥ 44×44px touch target
- [ ] Focus ring visible on keyboard tab
- [ ] Contrast ratio ≥ 4.5:1 for all text
- [ ] Hero fits in initial viewport (no scroll to find CTA)
- [ ] Nav renders single line on desktop
- [ ] Mobile nav is accessible (aria-expanded, focus trap, close on Escape)
- [ ] No `transition: all` anywhere
- [ ] No AI slop patterns (purple gradients, identical cards, invented metrics)
- [ ] All copy is active voice, specific, jargon-free
- [ ] JSON-LD emitted SSR-only
- [ ] Zero console errors
- [ ] Lighthouse accessibility score ≥ 90
- [ ] styles.css did NOT grow (ideally shrank)
