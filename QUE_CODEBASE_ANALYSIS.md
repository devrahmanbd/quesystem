# QUE Codebase Analysis Report

**Date:** 2026-10-31 (Current)
**Subject:** Analysis of QUE Booking + CMS Software Documentation

This document synthesizes the architectural, product, design, and security state of the QUE platform based on the provided markdown documentation (`README.md`, `DESIGN.md`, `PLAN.md`, `DESIGN_ARCHITECTURE.md`, `ROADMAP.md`, `SECURITY.md`, `ANALYSIS.md`, and `MARKDOWN_ANALYSIS.md`).

---

## 1. Product Overview & Vision
QUE is a multi-tenant SaaS platform combining booking operations, CMS, and a visual page-builder. The platform is aimed at subscription-based service businesses (clinics, studios) providing an operational workspace rather than a generic dashboard.

**Expanded MVP Scope (WordPress-class content platform):**
- Elementor-class visual page builder (`/dashboard/pages`).
- WordPress Classic Editor-class post experience (`/dashboard/cms`).
- Extended SEO suite (Rank Math/Yoast style).
- Media library, taxonomies, menus, themes & brand management.

## 2. Architecture & Deployment
- **Stack:** TanStack Start (React 19, Vite 7), Tailwind v4, Supabase (Postgres, Auth, Storage, Realtime).
- **Runtime Targets:** Cloudflare Workers (production/Lovable Cloud) and Node/Docker (self-hosted).
- **Deployment Mechanics:** The platform supports atomic symlink-based deploys with rollback via `scripts/deploy/deploy-worker.sh` listening to a `system_updates` queue.
- **Scalability Principle:** Establish strict transactional correctness (atomic bookings, idempotent webhooks) under contention before investing in caching or replicated app tiers.

## 3. Design System & Interface Architecture
The product features a rigid separation of interface shells based on authority:
1. **Platform Operations (`/root/*`):** Control room for super-admins. Focus on system health, multi-tenant governance, revenue, and infrastructure. Features an "operations pulse strip".
2. **Subscriber Team Management (`/dashboard/*`):** Workbench for business operators. Features a persistent "today rail" and a time-aware "Workline".
3. **Customer Account (`/account/*`):** Personal appointment wallet.
4. **Public Booking (`/u/:slug/*`):** Tenant public site.

**Visual Identity ("Prism Control" / Operational Canvas):**
- Adopts a "Velocity with Control" emotional balance (decisive blue action language, mineral/porcelain canvas).
- Replaces generic dashboard greens with a semantic palette where colors indicate specific required actions (e.g., Coral for human attention, Aqua for live system sync, Amber for risk).
- Emphasizes high data legibility, low visual-search cost, and responsive integrity.

## 4. Security Posture & Vulnerabilities
The current security posture has a score of `-0.30` with two critical **Level-2 blockers** preventing production launch, alongside several Level-1 gaps:

**Critical Blockers:**
1. **Kong API Gateway Exposed:** Kong binds to `0.0.0.0:8000`, exposing Supabase APIs (PostgREST, GoTrue, Realtime) directly to the internet, bypassing the Nginx reverse-proxy and application-level security. Needs to be bound to `127.0.0.1`.
2. **Fail-Open Rate Limiter:** The Postgres-backed `check_rate_limit` RPC fails open under DB load, bypassing DoS and brute-force protections entirely. Must be re-architected to fail-closed and supplemented with Nginx `limit_req_zone`.

**Level-1 Findings:**
- **Plaintext Credentials:** Supabase keys, JWT secrets, and Grafana passwords exist in plaintext (e.g., `/opt/que-ops/supabase/credentials.txt`, `docker-compose.yml`).
- **Web App Firewalls & CSP:** Lack of ModSecurity WAF. CSP allows `unsafe-inline` and `unsafe-eval`.
- **Audit & Recovery:** No centralized logging (SIEM) or structured audit trail for admin actions. Rollback scripts revert app binaries but not database migrations.

## 5. Roadmap & Execution Priorities
The platform operates on an "evidence before expansion" principle. A capability is not considered complete until routes, visual UI, server authority, permission tests, and published SHA are verifiable.

**Immediate Priorities:**
1. **Security Remediation:** Fix Kong exposure and rate limiter logic. Rotate all exposed credentials and implement secrets management.
2. **Transactional Integrity:** Fix quota concurrency and payment/webhook idempotency issues in `BUGS.md`.
3. **Evidence Reconciliation:** Convert broad QA checklists into automated test suites. Define an explicit deployment matrix separating Lovable/Managed versus Self-Hosted environments.