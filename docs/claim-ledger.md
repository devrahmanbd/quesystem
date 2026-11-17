# QUE Claim Ledger

Audited: August 2026; row 10 added 2026-11-17. This ledger is the source of truth for what the marketing site may claim
about QUE's product capability. Every marketing claim on public pages must trace to one of the
three statuses below. This document is also the place to log evidence when a claim graduates.

| # | Claim area | Previous claim | Status | Current published wording | Evidence required to upgrade |
|---|-----------|----------------|--------|---------------------------|------------------------------|
| 1 | WhatsApp messaging | "WhatsApp Cloud API for chat", "templated WhatsApp" reminders | **Softened** | SMS and email at owner-set intervals; messaging beyond SMS/email (e.g. WhatsApp) via API/webhooks with your own stack | Ship and verify a native WhatsApp channel or a managed integration |
| 2 | Regional data residency | "Regional data residency on enterprise", "EU, US, APAC on request" | **Marked roadmap** | Data-residency options are on the enterprise roadmap | Signed data-residency SLA in an enterprise contract, or a supported region selection at provisioning |
| 3 | HIPAA / BAA | "HIPAA-compliant", "We sign a BAA with US clinic customers" | **Softened** | "Do you support HIPAA workflows"; BAA conversations available for qualifying customers; controls commonly mapped to HIPAA technical safeguards | Executed BAA with a real customer and a compliance sign-off |
| 4 | Payroll computation | "Computes the payroll line items every pay cycle" | **Softened** | Records hours/classes/sessions per staff; exports pay data for your payroll workflow | Verified payroll line-item computation engine with rounding, caps and tax handling |
| 5 | Franchise economics | "Royalty calculation, brand fund collection, franchisee dashboards" | **Marked roadmap** | Location-level revenue reporting with ownership structures; royalty/brand-fund automation on the roadmap | Shipped royalty/brand-fund engine used by a live franchise customer |
| 6 | NPS reporting | "Roll up revenue, occupancy and NPS across regions" | **Softened** | Revenue, occupancy and booking trends across regions; NPS/CSAT feedable from customer data | Shipped NPS module or verified integration claim |
| 7 | SOC 2 Type II | "SOC 2 Type II in progress" | **Kept, factual** | SOC 2 Type II in progress | Status updates when the audit completes |
| 8 | GDPR alignment | "GDPR-ready" | **Softened** | "GDPR-aligned controls" | DPA template + customer data export/deletion verification |
| 9 | ISO 27001 | "ISO 27001 roadmap shared on request" | **Kept, factual** | ISO 27001 roadmap shared on request | Certification or formal audit engagement |
| 10 | MCP server (Model Context Protocol) | "Native MCP server", "QUE includes a native MCP server", hosted quick-start at `mcp.que.qubickle.com` | **Softened** | No MCP claim in public copy. The server implementation exists in-repo (`apps/mcp-server`, 19-tool registry) but is unverified and unhosted. | Server builds, its tests pass, handlers reach API v1, and a hosted endpoint serves traffic; then the ledger is updated first |

## Rules

No marketing page may publish a claim in the "removed" column of a ledger row. If a row's status is
"roadmap", the page must say roadmap. If a row's status is "softened", only the softened wording
applies. A claim graduates only when the evidence column is satisfied and the ledger is updated
first — never the page alone.

## Where claims live

All solution and platform page copy is in `src/lib/marketing-content.ts` (plus `marketing-overviews.ts`
for the overview pages). The ledger is referenced by reviewers before any copy change ships.
