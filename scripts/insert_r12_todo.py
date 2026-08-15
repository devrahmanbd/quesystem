#!/usr/bin/env python3
"""Phase 12 (R12): insert checklist paragraph after the (R11 checklist) in TODO.md
§9 and the R12 delivery row above the R11 row in the §10 delivery table."""
import re

PATH = "TODO.md"
src = open(PATH).read()

# ---------------------------------------------------------------- checklist
# The R11 checklist item ends with the line containing "(R11 — Self-hosted
# observability and infrastructure constitution". Find that line, then insert
# the R12 checklist item right before the --- that closes §9.
anchor = None
for line in src.splitlines():
    if "(R11 —" in line and "observability" in line and "infrastructure constitution" in line:
        anchor = line
        break
assert anchor, "R11 checklist item not found in TODO.md"

r12_check = (
    "- [x] Lock the operations contract: every runbook and rotation procedure is written "
    "down, tested, and wired into the fleet. (R12 — operations runbooks and secret rotation "
    "constitution `SYSTEM.md v12.0.0`: a fresh-fleet bring-up order derived from hard "
    "dependencies (Redis before the edge, app before Prometheus), a per-tier health "
    "verification table with the real loopback probes, TLS/domain onboarding gated by the "
    "Redis allow list before any ACME call, and recovery playbooks for every registered "
    "alert (`QueAppDown`, `QueRedisUnreachable`, `QueSupabaseDown`, "
    "`QuePrometheusTargetDown`, `QueDiskLow`, Sentry ingestion gaps); a 90-day secret "
    "rotation cadence table with exact ordering scopes for `REDIS_PASSWORD`, "
    "`METRICS_TOKEN`, `GRAFANA_ADMIN_PASSWORD`, `ALERTMANAGER_WEBHOOK_SECRET`, "
    "`SENTRY_AUTH_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, ACME state, and Stripe keys. "
    "The alertmanager webhook sink (`ALERTMANAGER_WEBHOOK_CONTRACT_VERSION 12.0.0`, "
    "`src/lib/alertmanager-webhook.ts` + `src/routes/api/public/webhook.alertmanager.ts`) "
    "is fail-closed without a configured `ALERTMANAGER_WEBHOOK_SECRET` (401), gates "
    "acceptance with a constant-time header comparison (403 on wrong/missing/malformed "
    "payloads), caps payloads at 200 alerts matching `alertmanager.yml`, classifies "
    "firing/resolved/unknown, redacts customer-data shapes through `redactCustomerValue`, "
    "and counts accepted and rejected payloads in the sanctioned metric set; the Grafana "
    "Sentry datasource is re-pointed at the fleet's own self-hosted Sentry — never "
    "sentry.io. Document coherence is enforced: written claims (bearer auth on the metrics "
    "endpoint, `VITE_SENTRY_DSN` for the client and a private `SENTRY_DSN` for the server, "
    "null default alert sinks, pinned redis tags per profile) were audited against the "
    "actual configs and corrected where the docs diverged from code.)"
)

# Insert after the R11 checklist line, before the --- separator.
lines = src.split("\n")
out = []
inserted = False
for i, line in enumerate(lines):
    out.append(line)
    if not inserted and "(R11 —" in line and "observability" in line and "infrastructure constitution" in line:
        out.append(r12_check)
        inserted = True
assert inserted, "R11 checklist line not found for insertion"
src = "\n".join(out)

# ------------------------------------------------------------------ delivery row
r12_row = (
    "| **R12 — Operations runbooks and secret rotation constitution** | "
    "Document the fleet as it actually runs: one `SYSTEM.md v12.0.0` carries the complete "
    "deployment runbooks (bring-up order, per-tier health probes on real loopback ports, "
    "TLS/domain onboarding behind the Redis allow-list gate, recovery playbooks for every "
    "registered alert) and the secret rotation procedures (90-day cadence table with exact "
    "update ordering for all nine credential scopes). The alertmanager webhook sink "
    "(`ALERTMANAGER_WEBHOOK_CONTRACT_VERSION 12.0.0`) closes the last documented-but-"
    "unimplemented gap — Alertmanager now has a real fail-closed receiver in the app with "
    "constant-time secret gating, payload caps, classification, redaction, and sanctioned "
    "metrics; the Grafana Sentry datasource is corrected to the self-hosted instance; and "
    "every stale SYSTEM.md claim (client DSN shape, metrics bearer auth, redis pins per "
    "profile, null alert sinks) is reconciled with the actual code and configs. | "
    "`SYSTEM.md`, `src/lib/alertmanager-webhook.ts`, "
    "`src/routes/api/public/webhook.alertmanager.ts`, `src/lib/observability-stack.ts`, "
    "`ops/grafana/datasources.yml`, `ops/selfhost/.env.selfhost.example`, "
    "`tests/unit/alertmanager-webhook.test.ts`. | 0 type errors, both builds green, the "
    "16-test webhook audit suite passes in full, the default suite grows to 1034 tests all "
    "green; the receiver refuses every unsigned request with 401/403, accepts and "
    "classifies a 200-alert payload, redacts email-shaped and secret-keyed annotations, "
    "and the infra + compose runners re-seal. |"
)

idx = src.find("| **R11 — Self-hosted observability and infrastructure constitution (TODO §11 proven, service by service)**")
assert idx != -1, "R11 delivery row not found"
src = src[:idx] + r12_row + "\n" + src[idx:]

open(PATH, "w").write(src)
print("R12 checklist inserted:", r12_check in src)
print("R12 delivery row inserted:", "R12 — Operations runbooks" in src)
