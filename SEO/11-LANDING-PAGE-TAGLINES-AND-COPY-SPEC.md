# Landing Page Taglines & Copywriting Optimization Spec

**Target Surfaces:**
- `/` (`src/components/que-flagship-landing.tsx`)
- `/why-que` (`src/components/que-why-page.tsx`)
- `/features` (`src/routes/features.tsx`)
- `/solutions` (`src/routes/solutions.index.tsx` & `src/routes/solutions.$slug.tsx`)

**Methodology & Standards:**
- Anti-AI-Slop design guidelines from `hallmark` and `taste-skill`.
- Human conversational hooks distilled from high-performing Reddit communities (`r/medicine`, `r/esthetician`, `r/smallbusiness`, `r/productivity`).
- Koray Tuğberk Gübür Micro/Macro Contextual coherence: eliminating generic filler adjectives (*"seamless"*, *"intuitive"*, *"streamlined"*, *"game-changing"*).
- Contrast ratio floor ($\ge 4.5:1$ WCAG AA) with Sora (display), Manrope (body), and JetBrains Mono (data metrics).

---

## 1. Homepage (`/` — `QueFlagshipLanding`)

### Current Weakness / AI Tell
- Current H1: *"The booking engine that runs your entire floor."* is decent but slightly generic.
- Subtitle mentions: *"Stop losing revenue to missed appointments, double-booked rooms, and reception phone tag..."* which lists features rather than landing the sharp operational relief felt by practice managers.

### Optimized Copy Spec

#### Eyebrow Badge
- **Old:** `FOR APPOINTMENT & SERVICE BUSINESSES · ZERO NO-SHOWS`
- **New:** `SOVEREIGN APPOINTMENT OS · CLINICS, SALONS & TIME-BASED TEAMS`
- **Rationale:** Positions QUE above simple meeting schedulers into an operational Operating System while remaining grounded.

#### Headline (H1)
- **Line 1:** `The appointment assistant`
- **Line 2 (Accent):** `that actually coordinates your floor.`
- **Code Markup:**
  ```tsx
  <h1>
    <span data-que-hero-line className="que-flagship__hero-line">
      The appointment assistant
    </span>
    <span
      data-que-hero-line
      className="que-flagship__hero-line que-flagship__hero-accent"
    >
      that actually coordinates your floor.
    </span>
  </h1>
  ```

#### Hero Lede (Paragraph)
- **New Copy:**
  > "Most booking links only hold a time slot on a calendar. QUE coordinates the human, the room, the equipment, and the deposit before confirming. Stop untangling double-booked treatment rooms and chasing no-shows over WhatsApp."
- **Word Count:** 37 words. Fast, punches directly at the physical constraint problem.

#### Micro-Proofs (Below CTAs)
- **Old:** `Eliminates no-shows | Zero double-booked rooms | 2-way Google/Outlook sync`
- **New:**
  - `3-way constraint lock (Staff ∩ Room ∩ Machine)`
  - `Zero marketplace fees (Keep 100% of revenue)`
  - `Autonomous intake waivers & Stripe deposits`

---

## 2. Worldview Page (`/why-que` — `QueWhyPage`)

### Current Weakness / AI Tell
- Current H1: *"Booking software is only part of the problem."*
- Current Lede: *"A service business can run a calendar, a payment provider, a messaging tool..."* — accurate, but takes 80 words before explaining what happens when tools break.

### Optimized Copy Spec

#### Eyebrow Badge
- **New:** `WORLDVIEW · WHY CALENDARS FAIL SERVICE TEAMS`

#### Headline (H1)
- **Line 1:** `Your calendar knows the time.`
- **Line 2 (Accent):** `It knows nothing about your work.`
- **Code Markup:**
  ```tsx
  <h1 className="que-why-page__hero-headline">
    Your calendar knows the time.{" "}
    <span className="que-flagship__hero-accent">It knows nothing about your work.</span>
  </h1>
  ```

#### Hero Lede (Paragraph)
- **New Copy:**
  > "A booking isn't just a 30-minute block on a grid. It's a clinical protocol, an assigned practitioner, a sanitized treatment bed, an intake waiver, and a card authorization. When your software treats appointments as floating text boxes, your reception desk becomes the human patch cable holding the chaos together. QUE turns fragmented tools into one dependable record."
- **Rationale:** Perfectly resonates with clinical and salon receptionists who spend their mornings cross-referencing paper charts, WhatsApp messages, and Google Calendar.

---

## 3. Features Page (`/features`)

### Optimized Copy Spec

#### Eyebrow Badge
- **New:** `ATOMIC CONSTRAINT ARCHITECTURE · CAPABILITIES`

#### Headline (H1)
- **Line 1:** `Engineered for zero collisions.`
- **Line 2 (Accent):** `From booking to clean-down.`

#### Hero Lede
- **New Copy:**
  > "Explore the underlying constraint solver, role-governed staff portals, and carrier-direct SMS triggers that keep your floor running on time."

#### Persona Sub-Headings
1. **For Clinics & Doctors:** *"Medical intake waivers and laser consoles reserved before patients arrive."*
2. **For High-Volume Salons:** *"Stylist chairs and clean-down buffers locked without phone tag."*
3. **For Busy Solo Executives:** *"A personal scheduling gatekeeper that protects your deep work."*

---

## 4. Persona Tagline Arsenal (For Ad Copy, Social & Landing Variations)

| Target Audience | Reddit Query Pattern | Winning Headline / Tagline | Psychological Lever |
|---|---|---|---|
| **Medical / Dental / Medspa Clinics** | *"How to stop patients double booking consult rooms"* | **"Consult room, laser console, and doctor confirmed together. Zero hallway collisions."** | Fear of embarrassing waiting-room delays and malpractice intake gaps. |
| **Salons & Aesthetic Spas** | *"Tired of Fresha taking 20% on new clients"* | **"Your salon. Your clients. Zero marketplace commissions."** | Anger at aggregator middleman tax and competitor cross-promotion. |
| **Doctors & Concierge Physicians** | *"HIPAA compliant self-hosted booking system"* | **"Patient intake, card deposits, and zero third-party tracking."** | Compliance, patient confidentiality, sovereign infrastructure. |
| **Solo Founders & Busy Executives** | *"How to prevent clients from booking back-to-back"* | **"The booking gatekeeper that respects your deep work and energy buffers."** | Time sovereignty, mental fatigue relief. |
| **High-Volume Multi-Staff Practices** | *"Receptionist spending 3 hours a day rescheduling"* | **"Turn your reception desk from a human patch cable into a calm operation."** | Operational efficiency, staff burnout reduction. |

---

## 5. Implementation Instructions

1. **Safety Bound:** Preserve all existing DOM structure, GSAP animation selectors (`data-que-hero-line`, `data-que-reveal`, `que-pill-shimmer`), and responsive containers.
2. **Typography Check:** Ensure display headings maintain `font-style: normal` (roman) without italic emphasis words to respect `hallmark` Anti-AI standards.
3. **Tracking Events:** Retain exact analytics event handlers (`track("public_cta_clicked", ...)`) on all interactive buttons.
