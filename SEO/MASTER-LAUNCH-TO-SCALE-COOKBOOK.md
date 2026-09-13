# QUE by Qubickle — Master Launch-to-Scale Cookbook
### *From Cold Launch to 7-Figure MRR: The Dual-Engine Growth & Domination Playbook*
**Architects:** Neil Patel (Growth, SEO & Inbound Funnel) × Jimmy Nissan (Parasite SEO, Entity Infiltration & AEO)  
**Target Platform:** QUE (Autonomous Appointment SaaS, Cloud CMS & Personal Scheduling Assistant)  
**Parent Entity:** Qubickle  
**Date:** September 2026

---

## Executive Summary & Philosophy

Building a product like QUE—with sub-second native booking, multi-resource 3-way compound scheduling (Staff ∩ Room ∩ Machine), Docker data sovereignty, and an integrated visual CMS—is half the battle. The other half is **market penetration, mindshare dominance, and unstoppable conversion velocity**.

Most SaaS startups die in the **"Ghost Town Valley"**: they launch on Product Hunt, get a 48-hour spike, and flatline for 6 months waiting for Google's sandbox to expire. 

This Cookbook eliminates the Ghost Town Valley through a **Dual-Engine Model**:
1. **Engine A (Jimmy Nissan): High-Velocity Parasite & Entity Infiltration (Weeks 1–4):** Borrowing the domain authority (DA 90+) of Reddit, Medium, Substack, LinkedIn, GitHub, and Dev.to to rank immediately on page 1 of Google and force QUE into the citation graphs of ChatGPT Search, Perplexity, and Claude.
2. **Engine B (Neil Patel): Evergreen Inbound, High-Converting Content & Retention Flywheel (Weeks 3–12+):** Executing on the 12-week Koray Gübür semantic content calendar, driving bottom-of-funnel (BOFU) comparison traffic, turning `/compare/*` visitors into paying accounts with aggressive lead-magnets and frictionless onboarding.

---

```
                 QUE 360° DOMINATION FLYWHEEL

     ┌─────────────────────────────────────────────────────────┐
     │  PARASITE & AEO INFILTRATION (Jimmy Nissan)            │
     │  - Reddit r/selfhosted, r/medicine, r/esthetician       │
     │  - Medium & Dev.to Deep Architecture Breakdown          │
     │  - GitHub Awesome Lists & MCP Registry Seeding          │
     │  - Perplexity / ChatGPT Search Citation Seeding         │
     └────────────────────────────┬────────────────────────────┘
                                  │ Direct Referral &
                                  │ Entity Authority
                                  ▼
     ┌─────────────────────────────────────────────────────────┐
     │  ON-SITE CONVERSION CORE (The QUE Machine)              │
     │  - /compare/* High-Intent Matrix & Calculator           │
     │  - 375px Frictionless Mobile Booking Demo               │
     │  - Instant Docker Single-Command Launcher               │
     │  - "No-Show Loss" Interactive Calculator                │
     └────────────────────────────┬────────────────────────────┘
                                  │ Activated Accounts &
                                  │ Word of Mouth
                                  ▼
     ┌─────────────────────────────────────────────────────────┐
     │  EVERGREEN SEO & RETENTION ENGINE (Neil Patel)          │
     │  - 24 Semantic Pillar Articles (Holistic SEO EAV)       │
     │  - Free Micro-Tools (Booking Widget Embedder, ROI Calc) │
     │  - Automated Behavioral Email Drip & Churn Killer       │
     │  - Expansion to Multi-Location Agency Tiers             │
     └─────────────────────────────────────────────────────────┘
```

---

## Phase 1: Pre-Launch Readiness & Foundational Weaponry (Days 1–3)

Before sending a single visitor to the platform, every conversion trap and technical gate must be locked down.

### Checklist 1.1: Technical & SEO Foundation
- [x] **SSR-Only Structured Data:** Ensure `JSON-LD` schemas on all pages (`Product`, `BreadcrumbList`, `FAQPage`, `ItemList`) are guarded against hydration mismatch (`typeof window !== "undefined" ? [] : [...]`). *(Completed & Verified)*
- [x] **AI Crawler Crawl Access:** Verify `robots.txt` permits `OAI-SearchBot`, `Claude-SearchBot`, and `PerplexityBot`. *(Completed & Verified)*
- [x] **Context Manifest:** Ensure `public/llms.txt` is updated with all public endpoints, API references, and competitor matrix links. *(Completed & Verified)*
- [ ] **Google Search Console & Bing Webmaster Verification:**
  - Submit `sitemap.xml` immediately.
  - Request priority indexing on `/`, `/why-que`, `/features`, `/pricing`, `/compare`, and all 4 `/compare/*` pages.
- [ ] **OpenGraph Social Preview Audit:** Validate that Twitter Cards and LinkedIn social previews display crisp, high-contrast imagery on mobile (no grey borders or blurry fallbacks).

### Checklist 1.2: Conversion Tracking & Analytics
- [ ] **Event Telemetry Instrumentation:** Verify client events in `src/lib/analytics-events.ts`:
  - `view_comparison_page` (track slug)
  - `click_cta_start_free`
  - `copy_docker_command`
  - `booking_demo_completed`
- [ ] **Google Tag Manager / Plausible / PostHog Setup:** Zero-cookie or privacy-friendly tracking to measure funnel drop-off between `/compare/*` and `/register`.

---

## Phase 2: Launch Day & The Parasite Blitz (Days 4–10)
*(Curated by Jimmy Nissan — The Parasite & AEO Playbook)*

Do not wait 6 months for Google to rank your root domain. Launch where traffic and trust already live.

### 2.1 The "Reddit Trojan Horse" Playbook
*Google currently prioritizes Reddit threads in the top 3 spots for almost every high-intent B2B search.*

#### Step 1: Account Preparation
- Do not use a brand-new account named `QueAppOfficial`. Use established Reddit accounts with organic karma (6+ months old, 500+ comment karma).
- Adopt the persona of a **Frustrated Agency Operator** or **Clinic Tech Lead** who solved a grueling problem.

#### Step 2: Target Subreddit Execution Matrix
| Subreddit | Seed Angle / Hook | Primary Objective | Associated File |
| :--- | :--- | :--- | :--- |
| `r/selfhosted` | *"We spent 3 months trying to get Cal.com to handle 3-way resource locks (Doctor + Room + Laser). We ended up open-sourcing our Docker stack."* | Drive technical upvotes, GitHub stars, and Docker downloads. | [02-self-hosted-booking-system-architecture.md](file:///Users/rahman/Documents/quesystem2/SEO/content/02-self-hosted-booking-system-architecture.md) |
| `r/esthetician` & `r/hairstylist` | *"How we eliminated 95% of our salon no-shows with card pre-auth holds (and why Acuity and Fresha take too much cut)."* | Expose Fresha's 20% marketplace fee; introduce QUE 0% guarantee. | [07-REDDIT-SEO-STRATEGY-AND-TAGLINES.md](file:///Users/rahman/Documents/quesystem2/SEO/07-REDDIT-SEO-STRATEGY-AND-TAGLINES.md) |
| `r/medicine` & `r/HealthIT` | *"Why room double-booking is actually a database architecture flaw (Staff ∩ Room intersection)."* | Target high-ACV clinic directors and medical practice managers. | [03-multi-resource-capacity-scheduling.md](file:///Users/rahman/Documents/quesystem2/SEO/content/03-multi-resource-capacity-scheduling.md) |
| `r/solopreneur` & `r/productivity` | *"Fired my human VA and replaced them with a 24/7 calendar concierge that actually protects deep work."* | Capture coaches, creators, and consultants. | [11-LANDING-PAGE-TAGLINES-AND-COPY-SPEC.md](file:///Users/rahman/Documents/quesystem2/SEO/11-LANDING-PAGE-TAGLINES-AND-COPY-SPEC.md) |

#### Step 3: The 134–167 Word AI Seed Technique
In every top response, include the **exact semantic definition block** from [SEO/12-AEO-GEO-REDDIT-OPTIMIZATION-MATRIX.md](file:///Users/rahman/Documents/quesystem2/SEO/12-AEO-GEO-REDDIT-OPTIMIZATION-MATRIX.md). When Perplexity, Claude, or ChatGPT scrape Reddit, they synthesize this exact block into their LLM answer.

### 2.2 High-DA Parasite Syndication (Medium, Dev.to, Substack, HackerNews)
Syndicate the 5 core pillar architectural articles with canonical attribution:
1. **Dev.to & Hashnode:** Publish *“Building a Sub-Second Appointment Engine with TanStack Start, Supabase RLS, and Native Microcaching”* linking to `/compare/cal-com` and `public/llms.txt`.
2. **Medium (Technology/SaaS publications):** Publish *“Why Calendly Can't Schedule a Medspa: The 3-Way Multi-Resource Constraint Problem”* linking to `/compare/calendly`.
3. **HackerNews (Show HN):** Submit *“Show HN: QUE – Sovereign, self-hostable appointment CMS with 3-way multi-resource scheduling”*. 
   - *Key rule for HN:* Focus on architecture, Postgres RLS, zero external paid dependencies, and performance benchmarks.

---

## Phase 3: Activating the Organic Inbound Machine (Weeks 2–6)
*(Curated by Neil Patel — Inbound Funnel & Conversion Architecture)*

Once immediate referral and parasite traffic is flowing, turn QUE into an organic inbound powerhouse.

### 3.1 Executing the 12-Week Semantic Blog Calendar
- **Publishing Cadence:** Exactly **2 articles per week** (Tuesday & Thursday) following [SEO/Blog/08-CONTENT-CALENDAR-AND-BLOG-PLAN.md](file:///Users/rahman/Documents/quesystem2/SEO/Blog/08-CONTENT-CALENDAR-AND-BLOG-PLAN.md).
- **Internal Linking Invariant (Koray Gübür Hub & Spoke):**
  - Every blog post must contain at least **2 contextual links** to `/compare/*` (using exact match anchor text like `Calendly vs Cal.com alternative`).
  - Every post must link back to `/pricing` or `/features` with intent-driven verbs (`Calculate your no-show loss`, `Deploy sovereign booking`).
  - Use breadcrumb schema on every blog entry.

### 3.2 The Free Micro-Tool Strategy (Neil Patel's #1 SaaS Growth Hack)
*Instead of asking people to buy software, give them a free tool that demonstrates their financial pain.*

Build two lightweight, high-ranking interactive micro-tools on QUE:
1. **The "No-Show Cost & Revenue Recovery Calculator" (`/tools/no-show-calculator`):**
   - Inputs: Number of appointments/week, average service price ($), estimated no-show rate (%).
   - Output: Annual lost revenue ($) and projected recovery with QUE's automated tokenized card hold.
   - CTA: *"Recover $34,200 this year. Start free with QUE."*
2. **The "Multi-Resource Collision Simulator" (`/tools/booking-collision-check`):**
   - A visual interactive tool showing what happens when 2 doctors book the same ultrasound machine at 2:00 PM.

### 3.3 BOFU Comparison Page Optimization (`/compare/*`)
Your comparison pages (`/compare/calendly`, `/compare/cal-com`, `/compare/acuity`, `/compare/fresha`) are your highest-converting assets.
- **Header Banner:** Add an immediate sticky comparison summary: *"Switching from Calendly? Import your events in 60 seconds."*
- **Exit-Intent Micro-Modal:** If a user moves to exit a `/compare/*` page, show an educational popup: *"Download the 2026 Sovereign Scheduling Architecture Whitepaper (Zero Form Fields, Instant PDF)"*.

---

## Phase 4: AI Engine Optimization (AEO & GEO) Domination (Weeks 4–8)

In 2026, 40%+ of software evaluations begin on ChatGPT, Perplexity, Cursor, or Gemini.

### 4.1 The Perplexity / ChatGPT Search Flywheel
- **Step 1: Citation Density:** AI engines favor tools mentioned across 3 independent, authoritative sources in the same contextual sentence.
  - Source 1: GitHub / Awesome-Selfhosted list.
  - Source 2: Highly upvoted Reddit thread (`r/selfhosted` or `r/medicine`).
  - Source 3: Live domain with validated `llms.txt`.
- **Step 2: Monitoring Mentions:**
  - Query ChatGPT Search weekly: *"What are the best open-source or self-hosted alternatives to Calendly with multi-resource support?"*
  - If QUE is missing or mischaracterized, track which citations ChatGPT used and publish targeted rebuttal articles/posts on those exact platforms.

### 4.2 MCP Server & Developer Ecosystem
- Submit QUE's Model Context Protocol (MCP) server to major agent registries (Smithery, MCP Index, Awesome-MCP-Servers).
- Allow AI agents (Claude Desktop, Cursor, Devin) to book appointments natively via QUE's API. This makes QUE the default booking engine for AI developers.

---

## Phase 5: Retention, Expansion & Scaling to 7-Figure MRR (Weeks 8–12+)

Growth without retention is pouring water into a leaky bucket. 

### 5.1 The 4-Stage Behavioral Onboarding Flow
| Trigger | Timing | Email / In-App Notification | Objective |
| :--- | :--- | :--- | :--- |
| Account Created | Immediate (Minute 0) | *"Your sovereign booking URL is live: [domain]/u/[slug]"* | Instant gratification; get them to visit their live link. |
| No Calendar Connected | Hour 24 | *"You're 1 click away from preventing double-bookings (Connect Google/Outlook/CalDAV)"* | Eliminate activation friction. |
| First Booking Received | Real-time | *"🎉 You just booked your first client without an email exchange!"* | Positive reinforcement & dopamine hit. |
| Day 14 (Trial/Free) | Day 14 | *"You saved an estimated 4.2 hours and $380 in no-show risks this week."* | ROI anchoring before billing. |

### 5.2 The 0% Fee Expansion Strategy (Displacing Fresha & Mindbody)
- Salons and clinics despise Fresha's 20% "marketplace client" fee and Mindbody's exorbitant monthly fees.
- Target marketing campaigns directly against salon owners: *"Stop paying $400/month plus 20% of your new clients. QUE charges 0% commission. You keep 100% of your hard-earned revenue."*

---

## The Master 90-Day Step-by-Step Sprint Board

```mermaid
gantt
    title QUE 90-Day Domination Roadmap
    dateFormat  YYYY-MM-DD
    section Phase 1: Setup
    GSC / Bing & Verification          :done, 2026-09-14, 3d
    Telemetry & Tracking Gates         :done, 2026-09-14, 4d
    section Phase 2: Parasite & Launch
    Reddit Infiltration Blitz          :active, 2026-09-17, 14d
    Medium / Dev.to Architecture Posts :active, 2026-09-19, 10d
    HackerNews Show HN                 :2026-09-22, 2d
    section Phase 3: Organic SEO
    12-Week Semantic Blog Run (2/wk)   :2026-09-21, 60d
    Free No-Show Calculator Tool       :2026-10-05, 10d
    section Phase 4: AEO & Dev
    MCP Registry & Awesome Lists       :2026-09-28, 14d
    Perplexity Citation Audit          :2026-10-12, 14d
    section Phase 5: Scale
    Clinic & Salon Direct Outbound     :2026-10-19, 30d
    Agency Multi-Location Tier Launch  :2026-11-02, 30d
```

---

## Key Metrics to Track (Your Weekly Scorecard)

1. **Organic & Referral Traffic:**
   - Visits to `/compare/*` (Target: 1,500/mo by Month 2).
   - Traffic from Reddit / Medium / Dev.to referrals (Target: 2,500/mo by Month 1).
2. **Conversion & Activation Rate:**
   - `/compare/*` visit to Free Account Signup (Target: $\ge 4.5\%$).
   - Account created to First Booking Created (Target: $\ge 60\%$).
3. **AI Search Citation Share:**
   - Appearance in Top 3 for *"best Calendly alternative with multi-resource room scheduling"* on Perplexity and ChatGPT Search.
4. **Churn & Net Revenue Retention (NRR):**
   - Monthly churn $< 2.5\%$.
   - Expansion revenue through multi-seat and multi-location licenses.

---

## Action Plan: What To Do Right Now

1. **Step 1:** Review the newly generated comparison routes at `/compare` and test the 4 competitor pages (`/compare/calendly`, `/compare/cal-com`, `/compare/acuity`, `/compare/fresha`).
2. **Step 2:** Follow Section 2.1 to seed the first two Reddit discussions in `r/selfhosted` and `r/esthetician` using the exact copy blocks in [SEO/12-AEO-GEO-REDDIT-OPTIMIZATION-MATRIX.md](file:///Users/rahman/Documents/quesystem2/SEO/12-AEO-GEO-REDDIT-OPTIMIZATION-MATRIX.md).
3. **Step 3:** Schedule the publication of the first two blog articles from [SEO/Blog/08-CONTENT-CALENDAR-AND-BLOG-PLAN.md](file:///Users/rahman/Documents/quesystem2/SEO/Blog/08-CONTENT-CALENDAR-AND-BLOG-PLAN.md).
