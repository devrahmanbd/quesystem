# Phase 1.1 recovery-plan notes

Source: `/home/ubuntu/upload/QUE_—_Product_Experience_Recovery_Plan.pdf`, pages 1–5 viewed 2026-08-16.

The plan's purpose is to replace fragmented dashboard-only work with one integrated, fast, distinctive, trustworthy product. The public landing, canonical brand assets, `/dashboard` subscriber operations, staff and dual-persona behavior, authenticated customer handoff, performance, accessibility, real backend contracts, and visual QA are all in scope across the full recovery plan.

The product thesis is that QUE is a high-velocity operating system for service teams working in time slots with customers, staff, availability, payments, and follow-up. The signature operational model is the Workline: `Now` (what is happening right now), `Next` (the next time-bound commitment), and `At risk` (what requires a human decision before the day slips). The dashboard is a decision surface, not a collection of neutral reporting cards.

The current repository already has important foundations to preserve: separate `/root`, subscriber `/dashboard`, and customer `(/account)` authority boundaries; owner/staff role-aware data; authorized server functions; customer-context separation; booking/inbox/services/staff/availability workspaces; security remediation; self-hosted deployment; error boundaries; and private authenticated-route metadata.

The primary problems called out are competing public/workspace identities, equal-card/KPI layouts that make real work feel generic and low-priority, incoherent switching between contexts, an anonymous-looking dashboard, non-governed logos and text, and inability to prove production quality visually because live self-hosted Supabase data is not available for authenticated visual QA.

Non-negotiable constraints include authority isolation (`/root` must not render subscriber workspace components; `/dashboard` must not merge customer records or privileged management screens; `/account` remains a customer destination), explicit owner/staff role clarity, backend truth for every action/status/revenue/customer figure, no exposure of closed-source credentials or server-only infrastructure in client bundles, self-hostable Supabase/Redis/Prometheus/Grafana/Sentry/Loki/Promtail/Alertmanager/OpenResty/TLS, accessible performance and non-JavaScript failure paths, and no fake product proof or fabricated fixtures presented as live product behavior.

Phase 1.1 is described as the chosen design direction: **Prism Control**. QUE should feel like velocity with control: expressive but serious, with Workline as the persistent operational thread. The public site is a product proof surface, not a generic SaaS landing page. Color and attention must be used responsibly: salience is scarce, color semantics are stable, spatial grouping reduces rescanning, emotion supports cognition rather than manipulation, and speed builds trust.

The brand contract shown in the plan is: deep mineral ink `#07111F`, quiet working canvas `#F7F9FC`, content panel `#FFFFFF`, action blue `#2F6BFF`, restrained violet `#7C4DFF`, coral `#FF4F78`, live aqua `#00BFC6`, amber `#F5A524`, completion green `#16A36A`, and failure red `#E5484D`. Action is reserved for commit/creation/navigation/focus; energy for aura and selected-state emphasis; coral for human attention; live for synchronization/capacity, never a primary button; amber for time risk; green only for completion; red for destructive/failure states.

The brand-emotion map states: opening dashboard should communicate “I know what matters” through one dominant Workline action cluster; completing a booking should communicate “That is handled” through immediate settled state, brief tactile feedback, and updated timeline; exceptions should communicate “I know what to fix” through coral/amber signal plus a direct path; persona switching should communicate “I am in the right role” through named destination, identity cue, clear transition, and blended authority; public-site visits should communicate “This will remove friction from my day” through product evidence, real workflows, direct copy, and a confident but non-aggressive call to action.

The plan explicitly says to lock one versioned QUE Brand Source of Truth before opening more visual work. `/root` must remain visually separate but use canonical assets. Apple material guidance is a transferable hierarchy principle only: distinct navigation/control layers, legible content, and restrained translucency; QUE must not copy Apple/Facebook/other identities.

Next action after these notes: inspect pages 6–19 for the exact Phase 1.1 implementation checklist, then audit the existing `/dashboard` architecture, brand contract, and shared shell before coding.

## Additional extraction from pages 6–10

Pages 6–7 continue Phase 2 with explicit typography, logo, favicon, and icon-system work. They specify Sora/Manrope/JetBrains Mono, self-hosted webfont subsets, tabular numerals, canonical `public/que-logo.svg` and `public/favicon.svg`, one reusable logo wrapper/component, asset contrast checks, automated checks against new hardcoded logo paths or text-only substitutions, and a single SVG icon family via Hugeicons React with one typed adapter.

Pages 8–10 define Phase 3 and the beginning of Phase 4. Phase 3 is public-site recovery: rewrite the public narrative around product-proof, replace fake screenshots with real evidence, establish a five-part landing architecture (hero, workline proof, capability story, control/ownership, conversion), and preserve SSR/performance/SEO constraints.

The first clearly code-implementation-heavy shell phase shown is **4.1 Build the Prism Control shell**. Its checklist requires: preserving the dedicated `TeamShell` and never sharing `RootShell`; rebuilding the shell around a compact SVG icon rail that can expand by explicit preference, keyboard focus, or mobile sheet interaction; keeping company identity, active role, profile/account control, and contextual live signal in a purposeful header cluster; using a material-like rail/top bar only as separation (content stays mineral panels, not glass cards); keeping role-filtered navigation with `preload="intent"` and ordering links around daily work (`Today`, `Calendar`, `Bookings`, `Inbox`, `Meetings`, then business/growth/system groups); keeping mobile navigation focus-trapped with focus return, route announcements, and body-scroll prevention without layout shift; and standardizing spacing with an explicit desktop grid and mobile collapse behavior.

Phase 4.2 then starts the Workline implementation directly under the shell header, driven only by authorized real data, with exactly `Now`, `Next`, and `At risk`.

This means the user request "Build Phase 1.1" is ambiguous against the document: section **1.1** is a design-direction statement (Prism Control), while section **4.1** is the first shell implementation phase that uses the same Prism Control naming.
