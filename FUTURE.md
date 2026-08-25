# Future product roadmap

This document records deliberately staged product directions. A roadmap item is not authorization to expose a feature, make a product claim, or bypass the evidence gates in `ROADMAP.md`, `TODO.md`, and the governing security records.

## QBX appointment-recovery MVP

**Product promise:** QUE keeps booked appointments moving forward by detecting risk, asking the right question through QBX, offering only valid outcomes, and giving a human an obvious takeover path.

The MVP is a closed recovery loop, not a general automation builder, agent marketplace, or public developer platform. Its first priority is appointment confirmation, then controlled recovery; it must retain the authoritative availability decision and a durable human-readable activity record.

| Stage | Product scope | Explicitly excluded | Required evidence before advancing |
| --- | --- | --- | --- |
| **0 — Manual recovery experience** | Recovery queue, appointment detail timeline, human confirmation/change recording, agent-policy preview, and accessible exception states. | External calling, autonomous booking change, SDK, webhooks, and public automation claims. | Deployed P3 availability proof; responsive, keyboard, and screen-reader evidence for booking and recovery flows. |
| **1 — QBX confirmation pilot** | One owner-configured confirmation policy, verified internal test call, daily cap, approved contact window, retry ceiling, human handoff, immutable activity history, and owner kill switch. | Autonomous cancellation, payment, capacity override, public agent SDK, MCP, customer webhooks, or broad dialing. | Tenant authority; explicit consent/disclosure and opt-out contract; isolated pilot evidence; rollback and pause verification. |
| **2 — Controlled appointment recovery** | Authoritative alternative slots, customer change-request capture, role-governed human resolution, and staff recovery queue. | Unreviewed P2 mutations, arbitrary workflow execution, refunds, calendar overrides, or autonomous cancellation. | Deliberate P2 server actions, idempotency, audit records, notification/calendar compensation, lifecycle rules, and abuse evidence. |
| **3 — Developer extension** | Typed internal agent-policy schema and versioned integration contract. | Public SDK, MCP tools, customer webhooks, standalone embeds, marketplace, or arbitrary third-party execution. | Dedicated integration authority; hardened egress; scope and tool allowlists; lifecycle, accessibility, and exact-candidate evidence. |

### Experience contract

The workspace should keep five durable areas: **Today**, **Appointments**, **Recovery**, **Agent**, and **Activity**. Every surface should prioritize a clear outcome over AI terminology. Owners configure bounded policies; staff work a single recovery queue; customers receive a clear confirmation, an authoritative rescheduling route, or a human handoff.

The first automation recipes are deliberately simple:

1. **Confirm upcoming appointment** when an eligible booking remains unconfirmed.
2. **Recover requested change** by presenting only authoritative available slots or handing off to staff.
3. **Follow up after unreachable** within a bounded retry and contact policy.

Each policy must disclose what it may do, expose a test mode and activity history, support immediate pause, and leave a durable record of why an appointment changed. Raw prompt editing, unrestricted tool calls, imported contact campaigns, and unbounded automation remain out of scope.

### Immediate build order

Build the Stage 0 **Recovery queue** and appointment-detail timeline first, using manual actions against the authoritative availability path. Follow with an owner-visible agent-policy preview and simulated internal test call. Only after those flows demonstrate accessible, understandable recovery behavior should QBX place a tightly capped confirmation call.

## References

- `docs/QBX-VOICE-AGENT-MVP-EXPERIENCE-BLUEPRINT-2026-08-26.md`
- `ROADMAP.md`
- `TODO.md`
- `docs/GATED-CAPABILITY-RELEASE-MATRIX-2026-08-26.md`
