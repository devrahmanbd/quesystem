# QUE by Qubickle — Semantic SEO Topical Authority & Entity Graph Map

**Document ID:** `QUE-SEO-TAM-02`  
**Framework:** Koray Tuğberk Gübür's Holistic Semantic SEO & Information Retrieval Theory  
**Central Entity:** `QUE` (Software Application / Platform)  
**Parent Entity / Creator:** `Qubickle` (Organization)  
**Source Context:** High-Performance, Multi-Tenant Booking Engine, Page Builder, and Operational Floor Orchestration System  
**Date:** September 2026  

---

## 1. Theoretical Foundations (Koray Tuğberk Gübür Methodology)

In modern Semantic Search (Google Hummingbird, RankBrain, MUM, Gemini, and knowledge-vault embeddings), ranking is determined by **Topical Authority**, **Contextual Relevance**, and **Cost of Retrieval**, rather than lexical repetition or simple keyword density.

### Key Axioms Applied to QUE:
1. **The Central Entity:** The focal point of the entire topical graph. All sub-entities, predicates, and attributes anchor back to `QUE` and its creator `Qubickle`.
2. **Source Context:** Defines the boundaries of what `QUE` represents. `QUE` is not a generic consumer calendar (like Google Calendar); it is an **operational appointment engine for physical multi-practitioner businesses and digital enterprises**.
3. **Macro Context vs. Micro Context:**
   - *Macro Context:* The global taxonomy, site architecture, and hub-and-spoke cluster hierarchy across URLs.
   - *Micro Context:* The predicate-argument structures, semantic triples, and sentence-level clarity within individual paragraphs.
4. **Information Tree & Information Gain:** Foundational principles must be established before specialized edge cases. Content must deliver first-party verified architectural facts (e.g. Supabase RLS, Docker Compose, 3-way constraints) that derivative AI spam cannot generate.
5. **Entity-Attribute-Value (EAV) Modeling:** Factual relationships are formatted to enable unambiguous extraction into knowledge graphs by search crawlers and AI reasoning models.
6. **Cost of Retrieval Minimization:** Direct-answer sentence structures, clean semantic HTML, unified schema, and zero fluff to reduce crawler compute cost and maximize topical confidence.

---

## 2. Central Entity & Knowledge Graph Specification

```mermaid
graph TD
    QB["Qubickle (Organization)"] -->|develops & maintains| QUE["QUE (SoftwareApplication / Central Entity)"]
    QUE -->|implements| CE["Core Scheduling Engine"]
    QUE -->|implements| CMS["Visual Page Builder & CMS"]
    QUE -->|implements| GOV["Operational Floor & Governance"]
    QUE -->|implements| DEV["Developer & Agent Ecosystem"]

    CE -->|calculates| C3["3-Way Availability Constraint (Staff ∩ Room ∩ Machine)"]
    CE -->|orchestrates| STRIPE["Stripe Deposit & Card Pre-auth"]
    CE -->|synchronizes| CAL["Bi-directional CalDAV / Google / MSFT Sync"]

    CMS -->|executes| RENDER["Zero-Runtime Public Renderer (src/cms/renderer-v2.tsx)"]
    CMS -->|enforces| CAP["256KB Payload Ceiling & DOMPurify SVG"]
    CMS -->|optimizes| SEO["SSR-Only JSON-LD & Leaf Canonicals"]

    GOV -->|isolates| RLS["100% Multi-Tenant Supabase RLS"]
    GOV -->|visualizes| WORK["Live Floor Workline (Now / Next / At-Risk)"]
    GOV -->|secures| DOM["C2 Lifecycle Custom Domains & HMAC Webhooks"]

    DEV -->|implements (unverified)| MCP["Model Context Protocol (apps/mcp-server, unverified)"]
    DEV -->|distributes| SDK["Self-Contained TypeScript SDK (packages/que-sdk)"]
    DEV -->|deploys| DOCKER["Docker Compose & Blue-Green Rollback Engine"]
```

---

## 3. Entity-Attribute-Value (EAV) Semantic Triples

Semantic search engines convert unstructured prose into structured EAV triples. The following triples are systematically embedded into QUE content:

| Entity (Subject) | Attribute (Predicate) | Value (Object) | Semantic Context / Disambiguation |
|---|---|---|---|
| `QUE` | `isTypeOf` | `SoftwareApplication` | Booking engine + CMS SaaS |
| `QUE` | `developer` | `Qubickle` | Software organization |
| `QUE` | `availabilityAlgorithm` | `Three-Way Relational Constraint` | Intersects practitioner, room, and equipment |
| `QUE` | `databaseArchitecture` | `PostgreSQL with Multi-Tenant RLS` | Multi-tenant isolation at row level |
| `QUE` | `deploymentTarget` | `Cloudflare Workers & Self-Hosted Docker` | Blue-green atomic deployment engine |
| `QUE` | `aiIntegrationProtocol` | `Model Context Protocol (MCP)` | Planned; implementation unverified and unhosted |
| `QUE` | `paymentGateway` | `Stripe & PayPal` | Upfront deposit holds and card captures |
| `QUE` | `floorManagementView` | `Live Operational Workline` | Categorized as Now, Next, and At-Risk |
| `QUE` | `builderPayloadCap` | `262,144 Bytes (256 KB)` | Zod validated payload boundary |
| `QUE` | `cachingStrategy` | `In-Memory NativeTagCache & SHA-1 ETag` | Zero external paid CDN microcaching |
| `QUE` | `notificationEngine` | `Direct Carrier Telephony & Signed Webhooks` | Zero third-party telephony aggregation |

---

## 4. Macro Context: Topical Hub-and-Spoke Architecture

Topical Authority is built by constructing mutually exclusive, collectively exhaustive (MECE) content clusters around the Central Entity.

```
/ (Root: Flagship Hub — Operational Booking, CMS & Scheduling)
│
├── /solutions/ (Hub: Industry & Vertical Solutions)
│   ├── /solutions/clinics             [Spoke 1.1: Medical, Aesthetics & Dental Practices]
│   ├── /solutions/studios             [Spoke 1.2: Wellness, Fitness & Photography Studios]
│   ├── /solutions/salons              [Spoke 1.3: Multi-Chair Salons & Booth Rental]
│   ├── /solutions/multi-location      [Spoke 1.4: Multi-Unit Franchise & Regional Chains]
│   └── /solutions/enterprise          [Spoke 1.5: High-Volume Corporate Floor Management]
│
├── /platform/ (Hub: Architectural Invariants & Engine Capabilities)
│   ├── /platform/scheduling-engine    [Spoke 2.1: 3-Way Capacity & Conflict Resolution]
│   ├── /platform/visual-builder       [Spoke 2.2: Zero-Jank CMS & Fast Public Rendering]
│   ├── /platform/self-host            [Spoke 2.3: Docker, Blue-Green & Data Sovereignty]
│   └── /platform/floor-workline       [Spoke 2.4: Real-time Front Desk Now/Next/At-Risk]
│
├── /compare/ (Hub: Competitive Contrast & Migration Vectors)
│   ├── /compare/calendly              [Spoke 3.1: Physical Floor vs Virtual Calendars]
│   ├── /compare/cal-com               [Spoke 3.2: Multi-Resource vs Simple Slot Booking]
│   ├── /compare/acuity                [Spoke 3.3: Modern React 19 vs Legacy Squarespace UI]
│   └── /compare/fresha                [Spoke 3.4: Data Ownership vs Marketplace Lock-in]
│
├── /developers/ (Hub: Programmable Scheduling & AI Tooling)
│   ├── /developers/mcp-server         [Spoke 4.1: Model Context Protocol Tool Specs]
│   ├── /developers/sdk-guide          [Spoke 4.2: Headless TypeScript SDK & React Hooks]
│   ├── /developers/webhooks           [Spoke 4.3: HMAC-SHA256 Signed Event Bus]
│   └── /developers/api-reference      [Spoke 4.4: REST API, Idempotency & Rate Limits]
│
└── /resources/ (Hub: Operational Playbooks & Information Gain)
    ├── /resources/no-show-reduction   [Spoke 5.1: Card Holds & Upfront Deposit Playbook]
    ├── /resources/hipaa-compliance    [Spoke 5.2: Self-Hosted Healthcare Data Architecture]
    └── /resources/capacity-audit      [Spoke 5.3: Clinic Chair & Laser Utilization Matrix]
```

---

## 5. Micro Context & Sentence-Level Predicate Rules

To minimize Google’s Cost of Retrieval and maximize knowledge extraction into AI snippets, every article must follow these 5 Micro-Context writing invariants:

### Rule 1: Subject-Predicate-Object Primacy
Open sections with definitive, active-voice statements specifying the entity, predicate, and attribute value.
- *Incorrect (Low Information Gain):* "There are many things to consider when you are looking for booking software for your clinic."
- *Correct (Semantic Precision):* "QUE calculates appointment availability by intersecting three simultaneous relational constraints: practitioner roster hours, treatment room occupancy, and specialized medical device readiness."

### Rule 2: The 134–167 Word AI Citability Block
Every high-level concept section must feature a self-contained, fact-dense passage between 134 and 167 words. This passage provides a complete, citable definition with zero pronoun ambiguity, directly primed for Google AI Overviews, Perplexity, and Claude retrieval.

### Rule 3: Contextual Lexical Bridges
When moving from one topic node to another, the transition sentence must include both the **Current Node Entity** and the **Target Node Entity** within the same clause.
- *Example (Connecting Engine to Payments):* "Because QUE’s **3-way constraint engine** reserves both the practitioner and the surgical laser upon slot selection, the platform immediately invokes **Stripe deposit pre-authorization** to lock the appointment against phantom reservations."

### Rule 4: Explicit Number Formatting & Empirical Benchmarks
Avoid vague adjectives like "fast", "scalable", or "secure". Use exact technical specifications:
- `256 KB document payload cap`
- `15-minute sanitization buffers`
- `HMAC-SHA256 timestamped signatures (t=, v1=)`
- `Sub-200ms INP and sub-2.5s LCP Core Web Vitals`
- `85% no-show reduction via card holds`

### Rule 5: Negative Scope Definition (Contrastive Pruning)
State clearly what the entity does *not* do to prevent topical cannibalization:
- "QUE is not a virtual meeting link generator for casual Zoom catch-ups. QUE is an operational floor management system designed for physical service environments where space, machinery, and licensed staff are strictly bounded physical assets."

---

## 6. Contextual Vector Anchor Text Distribution Matrix

To prevent keyword cannibalization and maximize internal PageRank distribution across topical hubs, internal links must follow this strict anchor text directory:

| Target Destination URL | Primary Anchor Text | Secondary Contextual Anchor | Forbidden Over-Optimized Anchors |
|---|---|---|---|
| `/solutions/clinics` | `clinic appointment scheduling engine` | `medical practice floor management` | `click here`, `booking app`, `clinics` |
| `/solutions/multi-location` | `multi-location resource scheduling` | `regional clinic franchise coordination` | `learn more`, `locations`, `system` |
| `/platform/self-host` | `self-hosted booking infrastructure` | `data-sovereign Docker deployment` | `download`, `self host`, `open source` |
| `/platform/scheduling-engine`| `3-way availability constraint engine`| `room and equipment conflict prevention` | `features`, `scheduling`, `booking` |
| `/developers/mcp-server` | `Model Context Protocol booking server` | `AI agent scheduling tools` | `tools`, `ai`, `mcp` |
| `/compare/calendly` | `Calendly alternative for physical clinics` | `multi-resource scheduling vs Calendly` | `best alternative`, `vs`, `compare` |
| `/compare/cal-com` | `Cal.com alternative with visual CMS` | `enterprise booking engine vs Cal.com` | `cal com`, `cal alternative` |
| `/security` | `multi-tenant Supabase RLS isolation` | `enterprise scheduling security architecture` | `security`, `safe booking` |

---

## 7. Information Gain Invariants for Search Quality Raters (E-E-A-T)

Google's September 2025 Search Quality Rater Guidelines prioritize **Demonstrated First-Hand Experience** and **Primary Technical Evidence**. QUE content demonstrates E-E-A-T through:

1. **Codebase-Backed Realism:** Architecture diagrams, schema tables, and code snippets reference actual production primitives from `quesystem2` (e.g., `packages/que-sdk`, `apps/mcp-server`, `src/cms/renderer-v2.tsx`, `scripts/deploy/deploy-worker.sh`).
2. **Operational Reality:** Case studies depict tangible physical workflows: 15-minute room turnover buffers, laser console cooling intervals, front desk reception check-in queues, and no-show deposit captures.
3. **Transparent Limitations:** Candid discussion of trade-offs (e.g. self-hosting requires Postgres management skills; CalDAV sync latency vs direct Webhook speed).
4. **Falsifiable Claims:** Every procedural assertion includes an empirical verification step (e.g. "Verify room lock concurrency by running `k6` load scripts against `/api/public/booking` with identical timestamps").
