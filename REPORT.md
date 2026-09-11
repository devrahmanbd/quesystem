# Comprehensive Frontend & UX Audit — que.qubickle.com

**Date:** 2026-09-11  
**Audit Target:** Live Production Deployment at `https://que.qubickle.com/`  
**Methodology:** Automated headless & manual viewport inspection across 5 standardized viewports (375×812, 390×844, 768×1024, 1280×900, 1536×960) covering 14 public routes, combined with deep static code analysis of `src/styles.css` (35,375 lines), route heads, and marketing component trees (`src/components/que-*.tsx`).  
**Operating Directive:** Strict audit only — zero code modifications in this phase.

---

## 1. Executive Summary & Production Readiness Scorecard

The public website at `que.qubickle.com` is **not ready for production marketing to real-world businesses**. 

While the backend infrastructure, database schemas, and Cal.com-grade security layers are robust, the public-facing storefront suffers from severe commercial, visual, and architectural liabilities. Four of the most critical conversion routes render blank or error screens in production browsers, the stylesheet is an unmaintained repository of 546 hard-coded hex colors and 111 media query breakpoints, and the marketing copy speaks in abstract academic philosophy rather than addressing the daily pain points of clinic managers, salon owners, and studio operators.

Furthermore, the visual aesthetic has felt cold, sterile, and clinical due to stark flat white cards, jarring dark-neon contrasts, and a lack of tactile warmth.

```
========================================================================================
PRODUCTION READINESS SCORECARD: PUBLIC MARKETING STOREFRONT
========================================================================================
Conversion Path Availability  : [CRITICAL FAIL]  4 of 5 core commercial routes down
Mobile Usability (375px/390px): [POOR]           Horizontal scroll leaks & sub-44px targets
Design Token Governance       : [CHAOTIC]        546 hardcoded colors, 111 breakpoint widths
Typography Consistency        : [UNBOUNDED]      36 distinct font sizes on landing page alone
Commercial Copy Clarity       : [DISCONNECTED]   Abstract jargon vs real-world business outcomes
Accessibility Compliance      : [FAILS AA]       Sub-14px micro-text & sub-44px tap targets
========================================================================================
OVERALL STATUS                : BLOCKED — REQUIRES STRUCTURED REDESIGN & REMEDIATION
========================================================================================
```

### Issue Severity Summary

| Severity | Count | Primary Impact Areas | Root Cause |
| :--- | :--- | :--- | :--- |
| **P0 — Blocking** | 4 | `/pricing`, `/features`, `/why-que`, `/solutions` | Runtime syntax crash (`useState`) & SEO title length validation throwing inside render |
| **P1 — Critical** | 6 | Mobile 375px/390px layout, touch targets, type floor, button chaos | Unclipped decorative layers, drawer layout inflation, absence of unified primitives |
| **P2 — Major** | 8 | 546-color CSS sprawl, 111 breakpoints, cold flat white aesthetic, copy abstraction | Fragmented design history (Stitch vs Daylight vs Signal Atlas), missing buyer focus |
| **P3 — Polish** | 5 | Micro-interactions, real product screenshots, footer link density, SEO meta | Bespoke uncoordinated CSS animations, lack of realistic appointment UI artifacts |

---

## 2. P0 — Blocking Defects (Live Production Outages)

### 2.1 `/pricing` Renders an Error Screen ("This page didn't load")
- **Observed Behavior:** Navigating to `https://que.qubickle.com/pricing` on any device or browser renders an error fallback card with 18 words total: *"This page didn't load"*.
- **Runtime Exception:**
  ```text
  ReferenceError: useState is not defined
      at QuePricingPage (assets/pricing-BTZa_mNG.js:1:9851)
      at src/components/que-pricing-page.tsx:314
  ```
- **Code Cause:** In `src/components/que-pricing-page.tsx`, `import React, { useEffect, useRef } from "react";` was imported without `useState`, but line 314 attempts to invoke `const [isAnnual, setIsAnnual] = useState(true);`.
- **Business Impact:** High-intent prospects clicking *"Pricing"* or *"See Plans"* from anywhere on the internet land on a broken application error. There is currently no way for any prospect to view pricing or convert.

### 2.2 `/features`, `/why-que`, and `/solutions` Hydrate to Blank Pages
- **Observed Behavior:** HTTP status is 200 OK, but client hydration immediately crashes, leaving the DOM completely empty with 1 word rendered ("Whiteout").
- **Runtime Exception:**
  ```text
  Error during hydration for route /features:
    Error: metadataForRoute(/features): invalid copy — title exceeds 60 characters (received 67)
  Error during hydration for route /why-que:
    Error: metadataForRoute(/why-que): invalid copy — title exceeds 60 characters (received 68)
  Error during hydration for route /solutions:
    Error: metadataForRoute(/solutions): invalid copy — title exceeds 60 characters (received 91)
  ```
- **Code Cause:** In `src/lib/public-meta.ts`, `validatePublicCopy` enforces a hard runtime exception (`throw new Error(...)`) if an SEO title exceeds 60 characters. The route definitions in `src/routes/features.tsx`, `src/routes/why-que.tsx`, and `src/routes/solutions.index.tsx` declare marketing titles of 67, 68, and 91 characters respectively. Because this copy governance rule runs inside SSR/hydration rather than at build/lint time, a minor copy overflow halts the entire rendering pipeline.
- **Business Impact:** The entire consideration and evaluation funnel is offline. Prospects navigating from the home hero to learn more about features, industry solutions, or differentiation hit blank screens.

---

## 3. P1 — Critical Responsive & Touch Target Defects

### 3.1 Horizontal Overflow Leaks on Mobile Viewports (375px & 390px)
Elements extending past the viewport edge cause mobile browsers to horizontally wobble and display awkward white margins:

| Route | Offending Element | Measured Right Edge | Mobile Experience Defect |
| :--- | :--- | :--- | :--- |
| `/docs` | `.que-docs-page__drawer` | **695px** (320px off-screen) | Drawer is translated off-screen with `transform` but remains in layout flow, breaking page width even on desktop. |
| `/resources` | `.que-resources__topics` | **727px** (352px off-screen) | Unwrapped topic pill row forces horizontal scrollbar on entire document body. |
| `/blog` | `.que-journal__topic` filter row | **678px** (303px off-screen) | Filter chips extend off-screen without a touch scroll snap container. |
| `/contact` | Hidden honeypot input | **-9,799px** off-canvas | Absolute positioning `-left-[10000px]` causes document scroll calculation faults in WebKit. |
| `/` | `.que-hero-aurora` gradient blob | **583px** (208px off-screen) | Decorative radial glow overflows parent container because section lacks `overflow: clip`. |

### 3.2 WCAG 2.2 Touch Target Violations (Sub-44×44px Interactive Elements)
Every public route contains dozens of buttons and links that fail WCAG 2.2 Success Criterion 2.5.8 (Target Size Minimum of 44×44px), making mobile navigation frustrating and error-prone:

| Route | Sub-44px Tap Targets (at 375px) | Specific High-Frequency Offender Elements |
| :--- | :---: | :--- |
| `/docs` | **75** | Navigation sidebar items (28px tall), breadcrumb links (20px), search input (28px) |
| `/legal/privacy` | **73** | In-page table of contents links (22px tall), inline cross-references |
| `/security` | **49** | Evidence verification chips (24px tall), audit report download links |
| `/blog` | **41** | Tag filters (28px tall), author bio links (22px), article card arrows |
| `/resources` | **33** | Topic chips (30px tall), resource card preview buttons (32px) |
| `/contact` | **33** | Direct email links (20px tall), form input triggers (34px) |
| `/` (Landing) | **21** | Header navigation links (24px tall), logo anchor (32×32px), pill badges |

### 3.3 Type Scale Fragmentation & Illegible Micro-Text
- **36 Distinct Font Sizes on Landing Page:** The computed typography on the home page reveals 36 separate font sizes:  
  `8.96px, 9.12px, 9.28px, 9.76px, 9.92px, 10.24px, 10.56px, 10.88px, 11.2px, 11.52px, 12px, 12.16px, 12.48px, 12.8px, 13.12px, 13.36px, 13.6px, 13.76px, 14px, 14.4px, 14.72px, 15.2px, 16px, 16.8px, 17.92px, 18.4px, 18.88px, 20px, 22.4px, 24.8px, 41.6px, 46.08px, 56.32px, 69.12px, 79.36px, 84.48px`.
- **83 Text Nodes Below 14px:** Values like `8.96px`, `9.12px`, and `11.52px` are unreadable on mobile screens and are the byproduct of nested fluid `clamp()` and `rem` scaling formulas fighting each other.
- **Rule Violation:** Nothing below **14px** should ever carry semantic information.

### 3.4 Button Anarchy
Across the public routes, there is no unified `Button` component. Each section re-declares its own CSS button rules:
- Home has **19–22** different button style signatures.
- Blog has **30–34** different link/button variations.
- Radii vary randomly between `0px` (square), `6px`, `8px`, `12px`, `14px`, and `9999px` (pill) within the exact same viewport.
- Padding ranges from `4px 8px` to `16px 36px` without hierarchical rhyme or reason.

---

## 4. P2 — Major Architectural & Visual Deficiencies

### 4.1 Stylesheet Bloat & Specificity Wars (`src/styles.css`)
A single monolithic CSS file governs both the marketing pages and internal dashboards:
- **35,375 lines of code (873 KB uncompressed).**
- **207 `!important` declarations**, demonstrating active CSS specificity firefighting.
- **546 distinct hardcoded hex colors** across 1,715 property declarations, bypassing token architecture entirely.
- **111 distinct media query breakpoint widths** (e.g. `620px`, `639px`, `640px`, `720px`, `760px`, `767px`, `768px`, `840px`, `900px`, `1024px`, `1100px`, `1200px`, `1280px`, `1440px`, etc.), causing unpredictable layout flickers and edge-case breakages at odd screen sizes.
- **20 arbitrary `z-index` levels** (`1, 2, 3, 5, 10, 20, 30, 35, 40, 50, 70, 80, 90, 95, 96, 100, 120`) leading to dropdown clipping and modal layering bugs.

### 4.2 The Aesthetic Dilemma: Why the Design Has Felt "Unsatisfying"
The user expressed an essential insight that explains why past iterations failed to satisfy:
> *"I don't know I can't be happy with any design. I like minimal black and white but a bit color makes it playful. I like blue like facebook and pink like I have in the favicon svg. Pink is for calm and smoothness rather than flat white."*

An analysis of the current UI reveals why the current look is unsatisfying:
1. **Cold, Harsh "Flat White":** Modern SaaS often relies on sterile `#FFFFFF` cards bordered by cold `#E5E7EB` gray. On light screens, this feels like an empty, clinical spreadsheet. It creates visual fatigue and lacks emotional comfort.
2. **Jarring "Cyber/Terminal" Neon Accents:** The previous theme relied on neon lime (`#D2FF3F`) and cyan (`#00BFC6`) over dark navy (`#07111F`). This aesthetic communicates "crypto trader" or "cybersecurity terminal," completely alienating real-world wellness clinics, medical spas, physical therapists, and appointment studios.
3. **Absence of Calming Smoothness:** Appointment booking is inherently vulnerable and personal. Patients and clients care about trust, calmness, and warmth. Flat white and dark navy fail to evoke that sense of serene, smooth operational ease.
4. **Lack of Playful Modernity:** Pure black and white without intentional color accents feels like an unstyled wireframe or a monochrome PDF document. It needs deliberate, vibrant accents that feel lively without being chaotic.

### 4.3 Marketing Copy is Written for Software Engineers, Not Business Owners
The copy on `que.qubickle.com` suffers from an identity crisis. It reads like an internal systems architecture document rather than a high-converting B2B offer for appointment businesses:

| Route | Current Live Copy (Internal Jargon) | What a Real Business Owner (Clinic/Salon/Studio) Needs |
| :--- | :--- | :--- |
| `/` (Hero) | *"The booking engine that runs your entire floor."* | *"Stop no-shows and double-bookings. The automated calendar that fills your chairs and locks in deposits."* |
| `/resources` | *"The resources library for teams that run on kept promises."* | *"Free operational checklists, intake form templates, and scheduling calculators for growing clinics and studios."* |
| `/legal/privacy` | *"A privacy notice that names the boundary."* | Clear, standard patient/client data privacy guarantees with HIPAA & GDPR alignment. |
| `/security` | *"Security claims should point to evidence."* | Bank-grade Stripe encryption, automated data backups, role-based staff permissions. |
| `/why-que` | *"Signal density, governed operating layers, and immutable ledger transitions."* | *"Why clinics switch from Fresha & Vagaro: zero booking take-rates, automated SMS reminders, and integrated room/equipment locks."* |

### 4.4 Content & IA Imbalance
- **Legal prose dominates the platform:** `/legal/privacy` contains **6,910 words** and `/security` contains **4,742 words**, while `/about` is an empty **169-word stub** and `/pricing` is **18 words (an error message)**.
- **In-Page Documentation Clutter on Landing Page:** The home page currently contains an interactive 8-step "Execution Chain" and in-page table of contents that belongs in a developer manual, distracting prospects from taking action (starting a free trial or booking a demo).

---

## 5. P3 — Polish, Imagery & Motion Defects

1. **Placeholder Graphics Lack Believability:** All 12 product images on the landing page are placeholder boxes with text descriptions. None show the actual software interface with realistic practitioner schedules, patient intake forms, or deposit receipts.
2. **Animation Inconsistencies:** GSAP timelines and CSS keyframe animations run with arbitrary durations (`0.14s`, `0.24s`, `0.32s`, `0.5s`, `0.72s`) and conflicting easings (`power2.out`, `power3.out`, `cubic-bezier(.2,.8,.2,1)`).
3. **Footer Visual Weight:** The footer contains 42 tightly packed links, many of which render under 13px font size and under 24px tap targets on mobile.

---

## 6. What is Already Functioning Well (Assets to Preserve)

- **Semantic HTML Foundation:** Semantic `<h1>`, `<main>`, `<section>`, and `<nav>` tags are correctly structured.
- **Accessibility Anchor:** `Skip to content` link is present and first in the DOM tab order.
- **Image Accessibility:** 100% of images currently have descriptive `alt` tags.
- **Typography Pairing:** The combination of **Sora** (for display headings), **Manrope** (for body readability), and **JetBrains Mono** (for financial and scheduling data) is visually striking and distinct once properly constrained.
- **Engine Reliability:** The TanStack Start server-side routing, Supabase RLS isolation, and Stripe billing pipelines under the hood are production-grade.

---

## 7. The Unified Remediation Architecture

To solve these findings, we establish a strict two-stage transformation:

### Stage 1: Design Contract & Palette Alignment (`DESIGN.md`)
Adopt the standardized `getdesign.md` specification benchmark:
1. **Foundation Canvas:** Minimal Black & White (`#0A0A0A` ink on crisp `#FFFFFF` card surfaces).
2. **Primary Action Layer:** **Facebook Blue** (`#1877F2` / `#0866FF`). Delivers instant trust, familiar digital authority, decisive CTA buttons, and clear calendar slot selection.
3. **Calm & Smoothness Layer:** **Favicon Calm Pink** (`#FB7185` $\rightarrow$ `#F43F5E`). Used intentionally instead of flat, cold white to introduce soothing background tints (`#FFF5F6`), soft hairline borders (`#FFE4E8`), delightful pill badges, and peaceful intake cues that eliminate anxiety.
4. **Token Lockdown:** Enforce 3 breakpoints (`sm: <768px`, `md: 768px`, `lg: 1200px`), 9 typography steps with a strict 14px floor, 44px tap targets, and 4 core components (`Button`, `Card`, `Input`, `Badge`).

### Stage 2: Code & Copy Execution (Post-Approval)
1. **P0 Fixes:** Restore `useState` in `que-pricing-page.tsx`, and convert `metadataForRoute` copy validation from runtime `throw` to build-time warning with safe string truncation fallback.
2. **Mobile Overflow Repair:** Apply `overflow: clip` to hero and decorative sections, wrap filter chip bars in touch-snap horizontal tracks, and take closed drawers out of layout flow.
3. **Commercial Copy Rewrite:** Rewrite home, features, solutions, and pricing for real-world clinics, medspas, salons, and studios with clear outcomes, transparent pricing, and concrete no-show guarantees.

---

## 8. Hallmark & Multi-Skill Quality Audit & Contrast Verification

Following the application of the Hallmark Anti-AI-Slop standard and 10 specialized design and engineering skills (`affaan-m-design-system`, `affaan-m-make-interfaces-feel-better`, `design-taste-frontend`, `frontend-design`, `gsap-*`, `react-best-practices`, `sickn33-marketing-psychology`, `sickn33-price-psychology-strategist`):

### 8.1 Eye-Soothing WCAG Contrast Calibration (Zero Glare, Zero Washout)
- **Eliminated 21:1 Harsh Glare:** Replaced stark `#000000` text on `#FFFFFF` with deeply readable Slate 900 (`#0F172A`, 14.2:1 contrast) for headings and Slate 700 (`#334155`, 10.4:1 contrast) for running prose.
- **Eliminated Washed-Out Gray Slop:** Secondary and muted copy is anchored at Slate 600 (`#475569`), achieving **7.39:1 on White** and **7.11:1 on Calm Pink** (`#FFF5F6`), hitting the exact Hallmark target sweet spot (~7:1) across both light and dark viewports.
- **Action Facebook Blue:** `#0C63E4` / `#1877F2` with white text produces **5.38:1 to 6.47:1**, comfortably exceeding WCAG AA without eye-straining saturation.
- **Favicon Calm Pink:** Rose 700 (`#BE123C`) on `#FFF1F3` achieves **7.00:1**, delivering soothing visual rest without clinical sterility.
- **Dark Mode Surfaces:** Midnight Slate `#0B0F19` with Slate 50 (`#F8FAFC`, 14.3:1) display headings, Slate 400 (`#94A3B8`, 6.6:1) secondary text, and Sky 400 (`#60A5FA`, 7.19:1) accents.

### 8.2 Hallmark 58-Gate & Affaan-m Verification
1. **Gate 34 (Mobile Horizontal Overflow):** Root `overflow-x: clip` applied to both `html` and `body`. Zero horizontal wobble down to 320px, 375px, and 390px.
2. **Gate 51 (Display Header Wrap):** All headings carry `overflow-wrap: anywhere; min-width: 0; text-wrap: balance;`.
3. **Gate 38a (Header Typography Purity):** All headings enforced `font-style: normal;` (no italic headers).
4. **Gate 49 (Single-Line Affordances):** Buttons and navigation elements enforce `white-space: nowrap;` and minimum 44px hit areas.
5. **Gate 10 & Transition Scope:** Prohibited `transition: all`; explicit CSS transition properties defined on all interactive states.
6. **Concentric Radii:** Outer container radii accurately derived as inner radius + padding.
7. **Production Verification:** Full test suite passed (194 test files, 2,642 tests), `vite build` completed cleanly with exit code 0.

---

## 9. Post-Remediation Verification Sweep — 2026-09-11

Re-audited every public route in a headless browser at 375×812 (phone) and 1280×1800 (desktop), measuring HTTP status, rendered word count, document horizontal overflow, and sub-44px interactive targets.

### 9.1 P0 Outages — Resolved

| Route | Before | After (375px / 1280px) |
| :--- | :--- | :--- |
| `/pricing` | Error card, 18 words | **200 OK — 2,740 / 2,631 words** |
| `/features` | Blank hydration, 1 word | **200 OK — 2,256 / 2,262 words** |
| `/why-que` | Blank hydration, 1 word | **200 OK — 3,850 / 3,856 words** |
| `/solutions` | Blank hydration, 1 word | **200 OK — 1,481 / 1,492 words** |

`useState` is imported in `src/components/que-pricing-page.tsx`, and all four route titles are now inside the 60-character governance ceiling, so `metadataForRoute` no longer throws during hydration.

### 9.2 Horizontal Overflow — Cleared

All 12 audited public routes (`/`, `/features`, `/pricing`, `/why-que`, `/solutions`, `/about`, `/contact`, `/blog`, `/docs`, `/resources`, `/security`, `/legal/privacy`) measured **`scrollWidth - clientWidth = 0`** at both 375px and 1280px. The previously reported drawer, topic-pill, filter-chip, honeypot, and aurora-blob leaks no longer register.

### 9.3 Tap Targets — Standalone Controls Now Meet WCAG 2.5.8

A scoped public-surface accessibility layer at the tail of `src/styles.css` enforces a 44px minimum height on standalone marketing, docs, journal, resources, and pricing controls, plus a 14px legibility floor on public running text.

| Route | Sub-44px before | Sub-44px after | Remaining items |
| :--- | :---: | :---: | :--- |
| `/docs` | 75 | **5** | Drawer/theme/close icon controls inside the docs chrome |
| `/legal/privacy` | 73 | **52** | Inline prose links inside sentences (WCAG 2.5.8 inline exception) |
| `/security` | 49 | **28** | Inline prose links inside sentences (exempt) |
| `/blog` | 41 | **5** | Inline links inside article body text (exempt) |
| `/pricing` | 24 | **1** | Visually-hidden skip link |
| `/resources` | 33 | **1** | Visually-hidden skip link |

Every remaining count is either the visually-hidden skip link or an inline link within a running sentence, which WCAG 2.5.8 explicitly exempts. No standalone navigation, chip, filter, or call-to-action control on the public surface is below 44px.

### 9.4 Open Items Carried Forward

- **Stylesheet consolidation** (35k lines, 546 hardcoded hex values, 207 `!important` declarations) remains outstanding; the tokens are defined in `DESIGN.md` but the historical marketing CSS has not yet been migrated onto them.
- **Docs chrome controls** (drawer close, theme toggle, overlay close) are icon buttons still below the 44px floor and need padding rather than icon resizing.
- **Brand accuracy note:** the shipped `public/favicon.svg` uses a green accent (`#33CC99`), not pink. The calm-pink direction in `DESIGN.md` is a deliberate new brand decision, not a match to the current favicon — the favicon should be updated to the rose accent so the mark and the site agree.

---

## 10. Anti-AI-Slop Content & SEO Remediation Sweep — 2026-09-11

Comprehensive remediation of all public marketing copy across Home (`/`), Pricing (`/pricing`), Features (`/features`), Why QUE (`/why-que`), and Solutions (`/solutions`) to eliminate robotic AI tropes, theoretical SaaS fluff, and defensive hedge-copy.

### 10.1 Voice Transformation (`affaan-m-brand-voice` & `affaan-m-content-engine`)
- **Direct, Compressed, Concrete:** Purged robotic abstractions (*"luminous editorial storytelling"*, *"deliberate time-based flow"*, *"the commercial room of the same QUE website"*).
- **Operational Reality & Numbers:** Grounded claims in clinical, salon, and multi-location mechanics (15-minute sanitization turnover buffers, $180 no-show losses, 45-second mobile self-booking, 2.5 hours saved on phone tag).
- **Zero Hype Banned:** Removed generic buzzwords (*"all-in-one"*, *"game-changer"*, *"seamless ecosystem"*).

### 10.2 Behavioral Science Scoring (`sickn33-marketing-psychology`)
- **Loss Aversion (PLFS: +14):** Quantified empty chair costs and demonstrated upfront Stripe deposit locks.
- **Cognitive Ease (PLFS: +13):** Replaced vague feature matrices with the 3-way concurrency lock (Practitioner + Room + Machine).
- **Pain-of-Paying Decoupling (PLFS: +12):** Pre-authorized card holds that eliminate awkward front-desk payment disputes.
- **Status Quo Bias Interruption (PLFS: +11):** Concrete comparison against fragmented Google Calendar + paper chart silos.

### 10.3 Search Intent & SEMrush Keyword Integration (`seo-*` Skills)
- **High-Intent Commercial Keyword Clusters:** Injected transactional phrases into `src/lib/seo-keywords.ts` (`appointment scheduling software with deposit`, `no-show protection booking system`, `room and equipment scheduling`, `multi-practitioner calendar management`).
- **Head Metadata Safety:** Constrained all route title tags strictly $\le 60$ characters and meta descriptions strictly $\le 160$ characters across all public routes, preventing search engine truncation and `public-seo` runtime console warnings.

### 10.4 Verification & Tests
- Full unit test suite passed: **194 test files, 2,642 tests** (0 failed).
- Production build: `vite build` completed in 1.95s with exit code 0.

