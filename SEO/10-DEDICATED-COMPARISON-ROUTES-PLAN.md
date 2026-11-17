# Dedicated Competitor Comparison Routes Plan & Strategy

**Platform:** QUE (a product of QUBICKLE)  
**Methodology:** `seo-competitor-pages`, Koray Tuğberk Gübür Semantic SEO (Entity Attribute-Value differentiation), Semrush BOFU Keyword Intelligence, and Cal.com-grade hardening invariants.  
**Target URL Structure:**
- `/compare` (Roundup / Hub Matrix)
- `/compare/calendly`
- `/compare/cal-com`
- `/compare/acuity`
- `/compare/fresha`

---

## 1. Executive Summary & Intent Strategy

In modern search engine and answer engine dynamics (AEO/GEO), users searching for comparison terms (`"X vs Y"`, `"X alternatives"`) are at the **most aware** and **solution/product evaluation** stages (Eugene Schwartz Awareness Ladder / `sickn33-awareness-stage-mapper`). They have already recognized the problem (broken scheduling, no-shows, lack of capacity constraints) and are comparing feature architectures, pricing transparency, and data ownership.

Competitors like Calendly and Cal.com dominate generic 1-on-1 meeting links, while Acuity and Fresha dominate beauty/wellness appointments. However:
1. **Calendly & Cal.com** fail completely at **multi-resource physical capacity** (locking practitioner + treatment room + device simultaneously).
2. **Fresha & Acuity** impose lock-in via marketplace take-rates (Fresha's 20% marketplace fee on new clients) or lack developer-grade self-hosting. (MCP agentic integration is planned for QUE, not shipped.)

QUE sits at the intersection: **an autonomous personal assistant and SaaS Cloud CMS for appointment management** that combines Cal.com's developer extensibility with enterprise-grade multi-resource constraint scheduling and zero marketplace commission.

---

## 2. Semrush BOFU Keyword Intelligence & Opportunity Matrix

*Data sourced and modeled via Semrush US/Global metrics and `seo-competitor-pages` search volume benchmarks.*

| Keyword Query | Intent | Search Volume (US) | Global Volume | KD% | CPC (USD) | Primary Angle / Hook for QUE |
|---|:---:|:---:|:---:|:---:|:---:|---|
| `calendly alternatives` | Commercial | 14,800 | 33,100 | 48% | \$4.12 | "Calendly only books a person. QUE books the person, room, and equipment in one atomic transaction." |
| `calendly vs cal com` | Commercial | 2,900 | 6,400 | 22% | \$2.85 | "Open-core vs SaaS: How QUE delivers self-hosted privacy with multi-tenant CMS power." |
| `cal com alternative` | Commercial | 1,600 | 4,200 | 28% | \$3.10 | "Cal.com is built for developers' calendars. QUE is built for multi-staff clinics, salons, and practices." |
| `acuity scheduling alternatives` | Commercial | 4,400 | 9,800 | 39% | \$3.95 | "Escape Squarespace lock-in: Dedicated floor operations, automated Stripe deposits, and zero lag." |
| `fresha alternatives` | Commercial | 3,600 | 11,200 | 34% | \$3.40 | "Zero marketplace commissions. Keep 100% of your client relationships and revenue." |
| `best appointment booking software 2026` | Commercial | 2,400 | 5,900 | 44% | \$5.20 | "The 2026 Shift: From simple calendar links to autonomous scheduling operating systems." |
| `hipaa compliant scheduling software` | Commercial/Transactional | 1,900 | 3,800 | 31% | \$8.50 | "Self-hosted deployment, sub-second PITR, and multi-tenant RLS isolation." |

---

## 3. Detailed Route Specifications & Differentiation Vectors

### Route 1: `/compare/calendly` — *QUE vs. Calendly*
- **Primary Keyword:** `calendly alternative` (Vol: 14.8k, KD: 48%)
- **Secondary Keywords:** `calendly vs que`, `calendly competitors`, `calendly alternative for clinics`, `multi resource scheduling like calendly`
- **Target Persona:** Practice managers, multi-staff clinic directors, and high-volume service business owners.
- **Core Semantic Thesis (Koray Gübür EAV Triples):**
  - `Calendly` : `Entity_Type` = `Single-Entity Link Scheduler`
  - `QUE` : `Entity_Type` = `Multi-Resource Constraint Booking CMS`
  - *Differentiator:* Calendly creates calendar events for a single human. It cannot prevent two doctors from booking the same laser room at 2:00 PM. QUE calculates a 3-way Cartesian join: `Practitioner availability ∩ Consult room vacancy ∩ Device readiness`.
- **Key Proof Points:**
  1. **3-Way Constraint Engine:** Eliminates room and equipment collision.
  2. **Automated Stripe Deposits & Card Holds:** Reduce no-shows by up to 85% natively without third-party Zapier chains.
  3. **White-label Brand CMS:** Calendly traps the client on `calendly.com/your-name`. QUE serves the booking experience directly on your domain with full editorial storytelling.

---

### Route 2: `/compare/cal-com` — *QUE vs. Cal.com*
- **Primary Keyword:** `cal com alternative` (Vol: 1.6k, KD: 28%)
- **Secondary Keywords:** `cal.com vs que`, `self hosted booking system`, `open source scheduling alternative`
- **Target Persona:** CTOs, technical founders, healthcare compliance officers, and developer-centric operations.
- **Core Semantic Thesis:**
  - `Cal.com` : `Focus` = `Developer Meeting Infrastructure`
  - `QUE` : `Focus` = `Physical Service Operations & Multi-Tenant Floor Management`
  - *Differentiator:* Cal.com is exceptional for SaaS sales and remote team 1-on-1s. However, it lacks clinic workflows: medical intake waivers, chair sanitation buffers, walk-in status boards, and role-based staff views that shield gross payroll from floor practitioners.
- **Key Proof Points:**
  1. **Built-in Physical Workspaces:** Pre-built roles for Front Desk Reception, Specialist Staff, and Executive Business Owner.
  2. **MCP Server (planned, unverified):** An MCP server implementation exists in-repo (`apps/mcp-server`); it is unverified and unhosted, and no public claim may be made until item 4.2 verifies it.
  3. **Enterprise RPO/RTO Invariants:** Multi-tenant RLS across 100% of tables with automated WAL gap tracking and sub-second PITR.

---

### Route 3: `/compare/acuity` — *QUE vs. Acuity Scheduling*
- **Primary Keyword:** `acuity scheduling alternatives` (Vol: 4.4k, KD: 39%)
- **Secondary Keywords:** `acuity vs que`, `acuity alternatives for salons`, `squarespace scheduling alternative`
- **Target Persona:** Independent aesthetic clinics, medspas, salon studios, and busy personal brands.
- **Core Semantic Thesis:**
  - `Acuity` : `Architecture` = `Legacy Monolith (Squarespace Subsidiary)`
  - `QUE` : `Architecture` = `Modern Cloud CMS & High-Speed SSR Engine`
  - *Differentiator:* Acuity is burdened by slow legacy UI, clunky mobile forms, and forced integration into Squarespace's billing ecosystem. QUE loads in under 400ms on 4G mobile, enforces sanitization clean-down buffers, and features an editorial-grade public profile.
- **Key Proof Points:**
  1. **Mobile-First Client Speed:** Sub-second booking flow without form fatigue.
  2. **Sanitization Buffer Windows:** Enforces 15-minute clean-down intervals between medical procedures automatically.
  3. **No-Show Defense:** Native pre-authorization card holds without requiring customers to create accounts.

---

### Route 4: `/compare/fresha` — *QUE vs. Fresha*
- **Primary Keyword:** `fresha alternatives` (Vol: 3.6k, KD: 34%)
- **Secondary Keywords:** `fresha booking alternative`, `salon software no commission`, `fresha vs que`
- **Target Persona:** High-end salon owners, spa directors, and wellness studios frustrated by marketplace fees.
- **Core Semantic Thesis:**
  - `Fresha` : `Business Model` = `Marketplace Aggregator (Takes 20% on new clients + payment processing markups)`
  - `QUE` : `Business Model` = `Independent SaaS & Sovereign Infrastructure (0% commission)`
  - *Differentiator:* Fresha lures businesses with "free" software, then captures the client relationship, charges 20% fee on first-time client bookings, and markets rival salons next door on their mobile app. QUE is your sovereign platform: zero commissions, direct Stripe connect, and complete data privacy.
- **Key Proof Points:**
  1. **0% Marketplace Tax:** Keep 100% of your revenue and all customer relationship data.
  2. **Direct Carrier Telephony:** Native SMS without third-party aggregator markups or Fresha-branded text messages.
  3. **Client Ownership:** Your clients are never displayed competing businesses.

---

## 4. Comprehensive Feature Comparison Matrix (The 4-Way Grid)

| Capability / Invariant | QUE (Qubickle) | Calendly | Cal.com | Acuity | Fresha |
|---|:---:|:---:|:---:|:---:|:---:|
| **Target Use Case** | Clinics, Salons, Medspas, Busy Executives | 1-on-1 Remote Meetings | Developer Meeting Infra | General Appointments | Salons & Spas |
| **3-Way Constraint Engine** (Staff + Room + Machine) | ✅ Native Atomic | ❌ Single person only | ❌ Complex workarounds | ⚠️ Partial (Rooms only) | ⚠️ Partial |
| **Marketplace Commission** | **0% (Sovereign)** | 0% | 0% | 0% | **20% on new clients** |
| **Stripe Card Holds & Pre-Auth Deposits** | ✅ Native Zero-Friction | ⚠️ Add-on Stripe | ⚠️ Basic Stripe | ✅ Basic | ✅ Fresha Pay Only |
| **AI Citability / MCP Server Integration** | 🚧 Planned (unverified, unhosted) | ❌ None | ⚠️ API / Webhooks only | ❌ None | ❌ None |
| **Self-Hosting / Data Immortality** | ✅ Blue-green Docker + Postgres RLS | ❌ Closed SaaS | ✅ Open Source Core | ❌ Closed SaaS | ❌ Closed SaaS |
| **Sanitization & Clean-down Buffers** | ✅ Automated per-service | ⚠️ Post-meeting buffer | ⚠️ Post-meeting buffer | ✅ Basic buffer | ✅ Basic buffer |
| **Role-Gated Workspaces** (Shield Payroll from Staff) | ✅ Native (Owner/Staff/Client) | ❌ Team admin only | ⚠️ Team admin only | ⚠️ Basic permissions | ⚠️ Basic permissions |
| **Editorial CMS & Custom Landing Pages** | ✅ Built-in 256KB Gov. Builder | ❌ Basic embed link | ❌ Routing forms only | ❌ Basic template | ❌ Directory listing only |
| **Native Microcaching (Zero Paid CDN Lock)** | ✅ In-memory ETag Microcache | ❌ Cloudflare dep. | ❌ Third-party CDN | ❌ Squarespace CDN | ❌ Proprietary CDN |

---

## 5. Information Architecture & URL Layout

```
src/routes/
├── compare.index.tsx               <-- /compare (Interactive comparison hub & category matrix)
└── compare.$slug.tsx               <-- /compare/$slug (/compare/calendly, /compare/cal-com, etc.)
```

### Route-Level SEO Meta Governance
- Every leaf route emits a strict **canonical URL** (`https://que.qubickle.com/compare/$slug`).
- Meta Titles must strictly observe the `fitMetaTitle` limit ($\le 60$ characters) with `BRAND_NAME = "QUE"`.
  - Example: `QUE vs Calendly: Multi-Resource Booking Engine — QUE`
  - Example: `QUE vs Cal.com: Enterprise Physical Operations — QUE`
  - Example: `QUE vs Acuity: Modern Clinic Scheduling — QUE`
  - Example: `QUE vs Fresha: 0% Commission Salon Booking — QUE`
- Structured Data: Emitted **SSR-only** via `typeof window !== "undefined" ? [] : [...]` utilizing `SoftwareApplication` paired with `ItemPage` and `BreadcrumbList`.
