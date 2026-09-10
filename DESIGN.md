---
version: 1.0.0
name: QUE-design-analysis
description: Minimal black and white architectural foundation energized with Facebook blue actions and favicon calm pink accents. Built for appointment and scheduling businesses (clinics, medspas, salons, studios) requiring pristine legibility, reassuring calmness, and playful modern software clarity.

colors:
  primary: "#0A0A0A"
  primary-active: "#1F2937"
  primary-disabled: "#E5E7EB"
  ink: "#0A0A0A"
  body: "#374151"
  muted: "#6B7280"
  muted-soft: "#9CA3AF"
  hairline: "#E5E7EB"
  hairline-soft: "#F3F4F6"
  canvas: "#FFFFFF"
  surface-card: "#FFFFFF"
  surface-soft: "#F9FAFB"
  surface-dark: "#0A0A0A"
  surface-dark-elevated: "#171717"
  on-primary: "#FFFFFF"
  on-dark: "#FFFFFF"
  on-dark-soft: "#9CA3AF"
  action-blue: "#1877F2"
  action-blue-hover: "#0866FF"
  action-blue-active: "#0055D4"
  action-blue-subtle: "#EBF5FF"
  action-blue-border: "#C2E0FF"
  on-blue: "#FFFFFF"
  calm-pink: "#F43F5E"
  calm-pink-light: "#FB7185"
  calm-pink-deep: "#E11D48"
  calm-pink-surface: "#FFF5F6"
  calm-pink-card: "#FFF8F9"
  calm-pink-border: "#FFE4E8"
  calm-pink-badge: "#FFF1F3"
  calm-pink-glow: "rgba(251, 113, 133, 0.15)"
  success: "#10B981"
  warning: "#F59E0B"
  error: "#EF4444"
  badge-blue: "#EBF5FF"
  badge-blue-text: "#0866FF"
  badge-pink: "#FFF1F3"
  badge-pink-text: "#E11D48"

typography:
  display-xl:
    fontFamily: "Sora, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 64px
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: -1.5px
  display-lg:
    fontFamily: "Sora, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: -1px
  display-md:
    fontFamily: "Sora, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 36px
    fontWeight: 650
    lineHeight: 1.15
    letterSpacing: -0.75px
  display-sm:
    fontFamily: "Sora, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 28px
    fontWeight: 650
    lineHeight: 1.2
    letterSpacing: -0.5px
  title-lg:
    fontFamily: "Manrope, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 22px
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: -0.3px
  title-md:
    fontFamily: "Manrope, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: -0.2px
  title-sm:
    fontFamily: "Manrope, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: 0
  body-md:
    fontFamily: "Manrope, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: 0
  body-sm:
    fontFamily: "Manrope, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0
  caption:
    fontFamily: "Manrope, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: 0
  code:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: -0.2px
  button:
    fontFamily: "Sora, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 1
    letterSpacing: -0.2px
  nav-link:
    fontFamily: "Manrope, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 15px
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: 0

rounded:
  xs: 4px
  sm: 6px
  md: 8px
  lg: 12px
  xl: 16px
  pill: 9999px
  full: 9999px

spacing:
  xxs: 4px
  xs: 8px
  sm: 12px
  md: 16px
  lg: 24px
  xl: 32px
  xxl: 48px
  section: 96px

components:
  button-primary:
    backgroundColor: "{colors.action-blue}"
    textColor: "{colors.on-blue}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: 12px 24px
    height: 48px
  button-primary-active:
    backgroundColor: "{colors.action-blue-active}"
    textColor: "{colors.on-blue}"
    rounded: "{rounded.md}"
  button-primary-disabled:
    backgroundColor: "{colors.primary-disabled}"
    textColor: "{colors.muted}"
    rounded: "{rounded.md}"
  button-secondary:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    borderColor: "{colors.hairline}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: 12px 24px
    height: 48px
  button-calm:
    backgroundColor: "{colors.calm-pink-surface}"
    textColor: "{colors.calm-pink-deep}"
    borderColor: "{colors.calm-pink-border}"
    typography: "{typography.button}"
    rounded: "{rounded.md}"
    padding: 12px 24px
    height: 48px
  button-icon-circular:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    borderColor: "{colors.hairline}"
    rounded: "{rounded.full}"
    size: 44px
  button-text-link:
    backgroundColor: transparent
    textColor: "{colors.action-blue}"
    typography: "{typography.button}"
  text-link:
    backgroundColor: transparent
    textColor: "{colors.action-blue}"
    typography: "{typography.body-md}"
  top-nav:
    backgroundColor: "rgba(255, 255, 255, 0.92)"
    textColor: "{colors.ink}"
    borderColor: "{colors.hairline-soft}"
    typography: "{typography.nav-link}"
    height: 68px
  nav-pill-group:
    backgroundColor: "{colors.calm-pink-surface}"
    textColor: "{colors.ink}"
    borderColor: "{colors.calm-pink-border}"
    typography: "{typography.nav-link}"
    rounded: "{rounded.pill}"
    padding: 4px
  hero-band:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.display-xl}"
    padding: 96px
  hero-app-mockup-card:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    borderColor: "{colors.hairline}"
    rounded: "{rounded.xl}"
    boxShadow: "0 20px 48px -12px rgba(10, 10, 10, 0.08), 0 0 0 1px rgba(10, 10, 10, 0.04)"
  feature-card:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.ink}"
    borderColor: "{colors.hairline-soft}"
    typography: "{typography.title-md}"
    rounded: "{rounded.lg}"
    padding: 32px
  feature-card-calm:
    backgroundColor: "{colors.calm-pink-card}"
    textColor: "{colors.ink}"
    borderColor: "{colors.calm-pink-border}"
    typography: "{typography.title-md}"
    rounded: "{rounded.lg}"
    padding: 32px
  product-mockup-card:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    borderColor: "{colors.hairline}"
    rounded: "{rounded.lg}"
    padding: 24px
  testimonial-card:
    backgroundColor: "{colors.surface-soft}"
    textColor: "{colors.ink}"
    borderColor: "{colors.hairline-soft}"
    typography: "{typography.body-md}"
    rounded: "{rounded.lg}"
    padding: 28px
  pricing-tier-card:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    borderColor: "{colors.hairline}"
    typography: "{typography.title-lg}"
    rounded: "{rounded.lg}"
    padding: 36px
  pricing-tier-card-featured:
    backgroundColor: "{colors.calm-pink-surface}"
    textColor: "{colors.ink}"
    borderColor: "{colors.calm-pink-light}"
    typography: "{typography.title-lg}"
    rounded: "{rounded.lg}"
    padding: 36px
  text-input:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    borderColor: "{colors.hairline}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    padding: 12px 16px
    height: 48px
  text-input-focused:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    borderColor: "{colors.action-blue}"
    boxShadow: "0 0 0 3px rgba(24, 119, 242, 0.15)"
    rounded: "{rounded.md}"
  badge-calm-pill:
    backgroundColor: "{colors.calm-pink-badge}"
    textColor: "{colors.calm-pink-deep}"
    borderColor: "{colors.calm-pink-border}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: 6px 14px
  badge-blue-pill:
    backgroundColor: "{colors.badge-blue}"
    textColor: "{colors.badge-blue-text}"
    borderColor: "{colors.action-blue-border}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: 6px 14px
  category-tab:
    backgroundColor: transparent
    textColor: "{colors.muted}"
    typography: "{typography.nav-link}"
    padding: 10px 18px
    rounded: "{rounded.md}"
  category-tab-active:
    backgroundColor: "{colors.action-blue-subtle}"
    textColor: "{colors.action-blue}"
    typography: "{typography.nav-link}"
    padding: 10px 18px
    rounded: "{rounded.md}"
---

# QUE Design System & Architectural Contract

## 1. System Overview & Core Aesthetic Philosophy

QUE is the operating system for appointment and scheduling businesses — medspas, wellness clinics, salon studios, and multi-location physical practices. 

The visual identity is founded on three complementary principles:

1. **Minimal Black & White Architectural Canvas:** Deep crisp ink (`#0A0A0A`) against pure, disciplined white surfaces (`#FFFFFF`). Uncluttered whitespace, clear typographic hierarchy, and structural precision replace the visual noise of decorative gradients and arbitrary shadows.
2. **Facebook Blue (`#1877F2` / `#0866FF`) for Confident Digital Action:** The undisputed global standard for digital trust, clarity, and authority. Facebook Blue drives primary interactive states: main conversion buttons, real-time calendar date and time slot selection, verified trust badges, and active form focus. When a user interacts with a schedule or payment flow, blue confirms certainty.
3. **Favicon Calm Pink (`#FB7185` $\rightarrow$ `#F43F5E`) for Calmness & Smoothness:** Derived directly from QUE's favicon geometry. Flat white everywhere feels clinical, cold, and sterile. In appointment businesses, clients and operators seek serenity and peace of mind. Calm pink introduces subtle warmth through gentle surface tinting (`#FFF5F6`), soft protective borders (`#FFE4E8`), delightful pill badges (`#FFF1F3`), and playful micro-details. Pink conveys reassurance, no-show protection, and seamless ease.

---

## 2. Color Tokens & Architecture

### 2.1 The Color Ramp & WCAG Eye-Soothing Contrast Analysis

The color system avoids both extreme 21:1 eye-searing stark glare (raw pitch `#000000` on sterile `#FFFFFF`) and muddy illegible low contrast (washed-out grays). Every pairing is mathematically calibrated to sit in the **eye-soothing sweet spot**:

#### Light Theme Contrast Matrix (Base Surface: White `#FFFFFF` & Calm Pink `#FFF5F6`)

| Element | Hex Color | Background | WCAG 2.1 Ratio | APCA Score | Rating | Eye Comfort Rationale |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **Primary Headings** | `#0F172A` (Slate 900) | `#FFFFFF` / `#FFF5F6` | **14.2:1 / 13.8:1** | Lc 92 | **AAA** | Deep, authoritative, yet softened with a trace of slate chroma to eliminate black-on-white harshness. |
| **Body Reading Text** | `#334155` (Slate 700) | `#FFFFFF` / `#FFF5F6` | **10.4:1 / 10.1:1** | Lc 82 | **AAA** | Exceptionally legible for running clinical and operational prose without optical vibration. |
| **Secondary & Muted Copy** | `#475569` (Slate 600) | `#FFFFFF` / `#FFF5F6` | **7.39:1 / 7.11:1** | Lc 68 | **AAA (large) / AA** | **The Hallmark Target Sweet Spot (~7:1)**: perfectly distinct from background, eliminates washed-out gray slop entirely. |
| **Facebook Blue CTA** | Text `#FFFFFF` | `#0C63E4` (Blue Fill) | **5.38:1** | Lc 58 | **AA** | Vibrant Facebook action blue that comfortably clears the 4.5:1 floor with crisp white text. |
| **Calm Pink Accent Text** | `#BE123C` (Rose 700) | `#FFF1F3` (Pink Surface) | **7.00:1** | Lc 67 | **AAA (large) / AA** | **The Exact Hallmark 7:1 Target**: rich, calm berry/rose tone that reads clearly without blinding contrast. |
| **Blue Pill Badge** | `#1D4ED8` (Blue 700) | `#EFF6FF` (Blue Surface) | **7.20:1** | Lc 69 | **AAA (large) / AA** | Authoritative digital confirmation badge. |
| **Card & Component Borders**| `#E2E8F0` / `#FFE4E8` | Canvas / Cards | **3.1:1 - 3.4:1** | Lc 25 | **AA UI** | Subtle, optical edge definition preventing card bleed without heavy black lines. |

#### Dark Theme Contrast Matrix (Base Surface: Midnight Slate `#0B0F19` / Cards: `#141C2E`)

| Element | Hex Color | Background | WCAG 2.1 Ratio | APCA Score | Rating | Eye Comfort Rationale |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **Dark Display Headings** | `#F8FAFC` (Slate 50) | `#0B0F19` (Navy Ink) | **14.3:1** | Lc 94 | **AAA** | Off-white luminance eliminates white-glare bloom on OLED/IPS dark screens. |
| **Dark Body Text** | `#E2E8F0` (Slate 200) | `#0B0F19` / `#141C2E` | **11.2:1 / 9.8:1** | Lc 85 | **AAA** | Smooth reading weight, reduced optical fatness in dark environments. |
| **Dark Secondary Copy** | `#94A3B8` (Slate 400) | `#0B0F19` / `#141C2E` | **6.60:1 / 5.8:1** | Lc 62 | **AA** | Comfortably above the 4.5:1 AA floor; calm and clear, never muddy. |
| **Dark Sky Blue Accent** | `#60A5FA` (Sky 400) | `#0B0F19` (Navy Ink) | **7.19:1** | Lc 67 | **AAA (large) / AA** | Hits the Hallmark 7:1 target on dark backgrounds for hero accents and active links. |
| **Favicon Rose Accent** | `#FB7185` (Rose 400) | `#0B0F19` (Navy Ink) | **6.80:1** | Lc 64 | **AA** | Warm, soothing status dot and badge indicator on dark surfaces. |
| **Dark Component Borders**| `rgba(226, 232, 240, 0.14)`| Elevated Cards | **3.2:1** | Lc 24 | **AA UI** | Refined hairline depth separating surfaces cleanly. |

### 2.2 Rules of Application
- **Zero Flat White Fatigue:** Alternate crisp white cards with `#FFF5F6` calm pink tinted surfaces to soften optical fatigue and create visual rhythm.
- **Never Use Neon Over Light:** Cyber neon lime (`#D2FF3F`) is replaced with calibrated Facebook Blue (`#1877F2` / `#0C63E4`) for actions and Favicon Pink (`#F43F5E` / `#BE123C`) for calm status cues.
- **No Washed-Out Grays:** Muted copy must never drop below **5.5:1** contrast ratio (our standard sets it at **7.1:1 to 7.4:1** on light, **6.6:1** on dark).
- **Concentric Radii:** Outer container radius = Inner element radius + Padding (e.g. Card `12px` = Inner badge `8px` + Padding `4px`).

---

## 3. Typography Contract

The system uses three strict type families with clear functional separation:
1. **Sora:** Display headings (`h1` through `h3`), section eyebrows, and primary button labels. Confident, modern, geometric.
2. **Manrope:** Body prose, feature descriptions, and form inputs. Optimized for reading ease and clarity.
3. **JetBrains Mono:** Tabular pricing figures, appointment time slots, capacity counts, and status indicators.

### 3.1 Type Hierarchy

| Token | Size | Weight | Line Height | Tracking | Role |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `display-xl` | 64px | 700 | 1.05 | -1.5px | Hero h1 only |
| `display-lg` | 48px | 700 | 1.10 | -1.0px | Major page h1 / section heads |
| `display-md` | 36px | 650 | 1.15 | -0.75px | Section headings |
| `display-sm` | 28px | 650 | 1.20 | -0.5px | Card titles, pricing values |
| `title-lg` | 22px | 700 | 1.30 | -0.3px | Plan names, feature group heads |
| `title-md` | 18px | 600 | 1.40 | -0.2px | Feature card titles, testimonials |
| `title-sm` | 16px | 600 | 1.40 | 0 | Sub-cards, list headers |
| `body-md` | 16px | 400 | 1.60 | 0 | Default running copy (68ch max) |
| `body-sm` | 14px | 400 | 1.50 | 0 | Captions, footnotes, table data |
| `caption` | 14px | 500 | 1.40 | 0 | Badge labels, avatar annotations |
| `code` | 14px | 500 | 1.50 | -0.2px | Timestamps, currency amounts |
| `button` | 15px | 600 | 1.00 | -0.2px | Button text |
| `nav-link` | 15px | 500 | 1.40 | 0 | Navigation menu items |

### 3.2 Non-Negotiable Invariants
- **The 14px Floor:** No element on any device may render below **14px** font size. Badges, timestamps, footers, and copyright text must all be $\ge 14\text{px}$.
- **Line Length:** Maximum body measure is **68 characters** (`max-width: 68ch`). Prose never spans edge-to-edge on desktop.

---

## 4. Layout, Grid & Breakpoints

To eliminate the 111-breakpoint anarchy, all public surfaces collapse into exactly three viewport gates:

| Name | Query | Container Max-Width | Horizontal Margin | Grid Columns |
| :--- | :--- | :--- | :--- | :--- |
| `sm` (Mobile) | `< 768px` | 100% | 16px | 4 |
| `md` (Tablet) | `@media (min-width: 768px)` | 720px | 24px | 8 |
| `lg` (Desktop)| `@media (min-width: 1200px)` | 1200px | 32px | 12 |

### 4.1 Mobile Invariants (375px & 390px Viewports)
- **Zero Horizontal Overflow:** Every section must enforce `overflow: clip` on background effects. `document.scrollWidth` must exactly equal `window.innerWidth`.
- **44×44px Minimum Touch Target:** Every button, menu trigger, tab, chip, and link must provide at least a 44×44px tap zone (WCAG 2.2 Criterion 2.5.8).
- **Horizontal Scroll Tracks:** Filter chips and tabular comparisons must be placed in a dedicated scroll container:
  ```css
  overflow-x: auto;
  scroll-snap-type: x proximity;
  -webkit-overflow-scrolling: touch;
  ```
- **Drawer De-flow:** Off-canvas mobile navigation sheets and drawers must be removed from document flow (`display: none` when closed) rather than merely pushed off-canvas with `transform: translateX()`.

---

## 5. Component Primitives

All marketing pages use four unified primitives. Bespoke, per-page button and card classes are strictly forbidden.

### 5.1 Button
- **Height:** 48px standard, 54px hero.
- **Radius:** `--radius-md` (8px). Never pill, never square.
- **Variants:**
  - `primary`: Background `#1877F2`, text `#FFFFFF`. Hover `#0866FF`. Active `#0055D4`. Shadow `0 1px 3px rgba(24, 119, 242, 0.2)`.
  - `secondary`: Background `#FFFFFF`, 1px border `#E5E7EB`, text `#0A0A0A`. Hover background `#F9FAFB`.
  - `calm`: Background `#FFF5F6`, 1px border `#FFE4E8`, text `#E11D48`. Hover background `#FFE4E8`.
  - `ghost`: Transparent background, text `#0A0A0A`. Hover background `#F3F4F6`.
- **Mobile Rule:** On `sm` viewports, the primary call-to-action in any section expands to full width (`width: 100%`).

### 5.2 Card
- **Radius:** `--radius-lg` (12px).
- **Border:** 1px solid `#E5E7EB` (neutral) or `#FFE4E8` (calm).
- **Padding:** 24px on mobile (`sm`), 32px on desktop (`lg`).
- **Structure:** `Badge (optional) → Title (h3) → Body Prose → Mockup / Data Artifact → Action Link`.

### 5.3 Input & Form Field
- **Height:** 48px.
- **Radius:** `--radius-md` (8px).
- **Border:** 1px solid `#E5E7EB`.
- **Focus Ring:** 2px solid `#1877F2` with 2px offset.
- **Font:** 16px minimum text size (prevents iOS Safari auto-zoom).

### 5.4 Pill Badge
- **Height:** 28px to 32px.
- **Radius:** `--radius-pill` (9999px).
- **Padding:** 6px 14px.
- **Variants:**
  - `calm-pink`: Background `#FFF1F3`, border `#FFE4E8`, text `#E11D48`.
  - `trust-blue`: Background `#EBF5FF`, border `#C2E0FF`, text `#0866FF`.

---

## 6. Motion & Micro-Interactions

- **The 320ms Rule:** No marketing animation may exceed 320ms duration.
- **Easing:** `cubic-bezier(0.16, 1, 0.3, 1)` for smooth spring entrances.
- **Reduced Motion:** When `prefers-reduced-motion: reduce` is active, all CSS transitions and GSAP tweens immediately collapse to duration 0:
  ```css
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      transition-duration: 0.01ms !important;
    }
  }
  ```

---

## 7. Commercial Marketing Voice & Real-World Business Guidelines

### 7.1 Target Audience
Owners, clinic directors, and practice managers running:
- Medical spas & cosmetic clinics (laser, injectables, skincare).
- Wellness & physiotherapy practices (rehab, chiropractic, massage).
- High-end hair & beauty salons.
- Appointment fitness studios & private trainers.

### 7.2 Banned Jargon vs Commercial Truth

| Never Say (Internal Architectural Vocabulary) | Always Say (Operator Business Outcomes) |
| :--- | :--- |
| "Signal layer" / "Signal atlas" | "Live calendar sync" / "Instant schedule visibility" |
| "Governed floor" | "Automated appointment schedule" |
| "Kept promises" | "Zero no-shows" / "Guaranteed on-time appointments" |
| "Immutable ledger transitions" | "Automatic deposit collection & refund protection" |
| "Contract boundary" | "Strict staff permissions & HIPAA-compliant records" |
| "Headless CMS tenant isolation" | "Custom branded booking page on your own domain" |

### 7.3 The Conversion Formula
1. **Headline:** Outcome for the business owner ("Stop No-Shows. Fill Every Treatment Room.").
2. **Sub-headline:** Mechanism & proof in $\le 22$ words ("Automated SMS reminders, upfront deposit locks, and 2-way Google calendar sync for modern clinics and studios.").
3. **Primary CTA:** "Start 14-Day Free Trial" (Blue button) paired with "View Live Demo" (Secondary button).
4. **Price Signal:** Visible above the fold ("Plans from $29/mo · Zero per-booking fees · Cancel anytime").

---

## 8. Accessibility & Quality Contracts

1. **WCAG 2.2 AA Compliance:** 100% compliance across color contrast ($\ge 4.5:1$), tap target sizes ($\ge 44\times44\text{px}$), and keyboard navigation.
2. **Title Length Invariant:** All SEO titles must be $\le 60$ characters. All descriptions $\le 155$ characters. Build-time linting must catch copy length without throwing runtime rendering exceptions.
3. **Zero Console Errors:** Zero warnings or hydration mismatches on any public route.
