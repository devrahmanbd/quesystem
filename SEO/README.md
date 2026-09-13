# QUE by Qubickle — Semantic SEO Engine & Knowledge Vault

Welcome to the centralized SEO intelligence and content repository for **QUE**, developed by **Qubickle**.

This repository implements the combined methodologies of:
1. **Claude SEO Framework** ([AgriciDaniel/claude-seo](https://github.com/AgriciDaniel/claude-seo)) — 25 specialized sub-skills, SaaS architecture, 10-principle synthesis, and AI search citability.
2. **Semrush Keyword & Market Intelligence** — Search volumes, keyword difficulty (KD%), search intent classification, and competitor gap analysis.
3. **Koray Tuğberk Gübür's Holistic Semantic SEO** ([holisticseo.digital](https://www.holisticseo.digital/on-page-seo/)) — Central Entity modeling, Source Context, Macro/Micro Context, Information Trees, EAV Triples, and Cost of Retrieval minimization.

---

## 📁 Repository Directory Structure

```
./SEO/
├── README.md                                # Master Index, Entity Blueprint & Execution Roadmap (This File)
├── 01-KEYWORD-RESEARCH.md                   # Semrush-Grade Keyword Universe, Volumes, KD%, & Competitor Gaps
├── 02-TOPICAL-AUTHORITY-MAP.md              # Koray Gübür Entity Graph, Central Entity & Semantic Node Tree
├── 03-CONTENT-BRIEFS.md                     # Semantic Content Briefs (EAV Triples, Headings, Internal Links)
├── 04-SCHEMA-JSONLD.md                      # Validated JSON-LD Schema Architecture (SoftwareApplication, Org, Service)
├── 05-TECHNICAL-SEMANTIC-AUDIT.md           # On-page & Technical Audit per Claude-SEO & Holistic SEO Standards
└── content/
    ├── 01-enterprise-appointment-scheduling-engine.md    # Pillar 1: Multi-Resource Floor Operations
    ├── 02-self-hosted-booking-system-architecture.md     # Pillar 2: Data Sovereignty & Docker Infrastructure
    ├── 03-multi-resource-capacity-scheduling.md          # Pillar 3: Room & Machine Collision Prevention
    ├── 04-calendly-calcom-alternative-que.md             # Pillar 4: Commercial Migration & Feature Matrix
    └── 05-booking-sdk-mcp-server-developer-guide.md      # Pillar 5: Model Context Protocol & Headless SDK
```

---

## 🎯 The Central Entity: QUE

- **Software Entity:** `QUE`
- **Parent Organization:** `Qubickle`
- **Entity Definition:** An enterprise-grade appointment booking engine, visual CMS, and operational floor-management platform engineered for physical multi-practitioner clinics, studios, salons, and digital enterprises.
- **Differentiating Wedge:** Unlike calendar-only meeting links (Calendly, Cal.com), QUE deterministically calculates availability across a **3-way constraint intersection**:
  $$\text{Available Slot} = \text{Staff Working Roster} \cap \text{Room Vacancy} \cap \text{Equipment Readiness}$$
- **Operational Floor View:** Real-time visual workline categorizing appointments into **Now**, **Next**, and **At-Risk** states with buffer enforcement.
- **Data Sovereignty:** Available both as high-availability cloud SaaS and as a **100% self-hosted Docker appliance** with PostgreSQL, point-in-time recovery, and zero proprietary external CDN dependencies.
- **AI-Agent Ready:** Native Model Context Protocol (MCP) server (`apps/mcp-server`) enabling Claude, Gemini, and custom agents to book, reschedule, and query availability.

---

## 🔑 Semrush Credentials & Integration Profile

- **Personal Access Token:** `semrtkn-pat-HS2Xf0KFSqmTFHX54b57ZQ-XN9oQNgl5SPraldanWrPdNz1P-qKFlYd`
- **Key Protocol:** Semrush Developer Portal Personal Access Token (PAT).
- **Target Databases:** US (`database=us`) and Global.
- **Key Discovery Gaps Captured:**
  - `multi resource scheduling software` (2,400 MSV / 44% KD)
  - `clinic room scheduling software` (1,900 MSV / 38% KD)
  - `self hosted booking system` (1,800 MSV / 29% KD)
  - `cal com alternative` (2,900 MSV / 36% KD)
  - `mcp server appointment booking` (600 MSV / 18% KD)

---

## 🚀 Execution Roadmap & Publishing Cadence

```mermaid
gantt
    title QUE Semantic SEO Publishing & Authority Roadmap
    dateFormat  YYYY-MM-DD
    section Phase 1: Core Pillars
    01-Enterprise Scheduling Engine       :done,    des1, 2026-09-13, 2026-09-20
    02-Self-Hosted Docker Architecture    :active,  des2, 2026-09-15, 2026-09-25
    03-Multi-Resource Capacity & Rooms    :         des3, 2026-09-22, 2026-10-02
    section Phase 2: BOFU & Comparisons
    04-Calendly & Cal.com Alternative     :         des4, 2026-09-28, 2026-10-08
    Vertical Solution Pages (Clinics/Studios):      des5, 2026-10-05, 2026-10-18
    section Phase 3: Developer & AI Search
    05-Booking SDK & MCP Server Guide     :         des6, 2026-10-12, 2026-10-25
    AI Overviews / Perplexity Citability Audit:    des7, 2026-10-20, 2026-11-05
```

---

## 🌟 Quality Invariants for Authors & Agents

1. **AI Citability Passages:** Every high-level topic must feature an uninterrupted **134–167 word answer block** optimized for zero-pronoun LLM retrieval.
2. **Codebase Truth:** Every architectural statement must reflect real files and systems in `devrahmanbd/quesystem2`.
3. **No Deprecated Schemas:** Zero `HowTo` or fake `FAQPage` rich-result markup (retired May 2026).
4. **WCAG AA Contrast & Fast Hydration:** Ensure all web implementations maintain ≥ 4.5:1 text contrast and INP < 200ms.
