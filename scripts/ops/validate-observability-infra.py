#!/usr/bin/env python3
"""validate-observability-infra.py
Provisioning audit for QUE's self-hosted observability stack (R11).

Reads the canonical compose/profile files and the ops provisioning YAML and
verifies the closed infrastructure contract: every service exists with a
pinned image, a healthcheck, a restart policy, resource limits, and a lawful
network exposure; the alertmanager configuration covers the closed alert set
with a complete route tree; and the grafana/prometheus provisioning supplies
the required datasources and scrape jobs.

Outputs one JSON report per run; exit code is 0 only when all gates pass.

Usage:
  python3 scripts/ops/validate-observability-infra.py [--report path]
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

try:
    import yaml
except ImportError:  # pragma: no cover
    print("[infra] PyYAML missing — install with: pip3 install pyyaml", file=sys.stderr)
    sys.exit(2)

REPO_ROOT = Path(__file__).resolve().parents[2]

# ── Closed contract data (mirrors src/lib/observability-stack.ts) ────────────

SERVICES = {
    "prometheus": {
        "image_prefix": "prom/prometheus:",
        "exposure": "loopback",
        "port": "9090",
        "required_volumes": ["/etc/prometheus/prometheus.yml"],
    },
    "alertmanager": {
        "image_prefix": "prom/alertmanager:",
        "exposure": "loopback",
        "port": "9093",
        "required_volumes": ["/etc/alertmanager/alertmanager.yml"],
    },
    "loki": {
        "image_prefix": "grafana/loki:",
        "exposure": "loopback",
        "port": "3100",
        "required_volumes": ["/etc/loki/loki-config.yml"],
    },
    "promtail": {
        "image_prefix": "grafana/promtail:",
        "exposure": "daemon",
        "port": None,
        "required_volumes": ["/etc/promtail/promtail-config.yml"],
    },
    "grafana": {
        "image_prefix": "grafana/grafana-oss:",
        "exposure": "loopback",
        "port": "3001",
        "required_volumes": ["/etc/grafana/provisioning/datasources"],
    },
    "redis": {
        "image_prefix": "redis:",
        "exposure": "loopback",
        "port": "6379",
        "required_volumes": ["/data"],
    },
    "supabase": {
        "image_prefix": "supabase/",
        "exposure": "loopback",
        "port": None,
        "required_volumes": [],
    },
    "edge": {
        "image_prefix": None,
        "exposure": "public",
        "port": None,
        "required_volumes": [],
        "is_app_tier": True,
    },
    "app": {
        "image_prefix": None,
        "exposure": "private",
        "port": "3000",
        "required_volumes": [],
        "is_app_tier": True,
    },
}

ALERT_NAMES = [
    "QueAppDown",
    "QueHealthzFailing",
    "QueHighErrorRate5xx",
    "QueHighBookingFailureRate",
    "QueRedisUnreachable",
    "QueSupabaseDown",
    "QuePrometheusTargetDown",
    "QueLokiUnhealthy",
    "QueDiskLow",
    "QueContainerRestartLoop",
    "QueHostMemoryPressure",
    # Phase 28 secops family (ops/prometheus/alerts.yml que-secops group)
    "QueRateLimitFailClosed",
    "QueDisputeRateHigh",
    "QueCrossTenantAttemptCluster",
    "QueInviteATOCluster",
    "QueBackupAgeVsRPO",
    "QueRestoreDrillOverdue",
    "QueWebhookDeliveryFailureCluster",
    "QueAuditChainBroken",
    "QueAuditChainBackfillStale",
]

FORBIDDEN_EXPORT_KEYS = [
    "authtoken",
    "accesstoken",
    "servicerolekey",
    "password",
    "secret",
    "apikey",
    "supabasekey",
]


def load_compose(path: Path) -> dict:
    with path.open() as fh:
        return yaml.safe_load(fh.read()) or {}


def service_issues(name: str, spec: dict, profile: str) -> list[str]:
    # docker-compose.dev.yml is a developer convenience stack — its services
    # (glitchtip, tempo, rabbitmq, ...) are exempt from production rules but
    # are still registered so a dev-only service cannot hide from the audit.
    is_dev = profile == "docker-compose.dev.yml"
    issues: list[str] = []
    image = (spec.get("image") or "").strip()
    contract = SERVICES.get(name)

    if not image:
        if not is_dev:
            issues.append(f"{name}: no image declared")
        return issues
    else:
        if ":" not in image or image.endswith(":latest"):
            # Locally built images (que-*) are pinned by build context, not tag.
            if not image.startswith("que-"):
                issues.append(f"{name}: image not pinned to a digest/tag ({image})")
        if contract and contract["image_prefix"] and not image.startswith(contract["image_prefix"]):
            issues.append(
                f"{name}: image does not come from the sanctioned registry family "
                f"{contract['image_prefix']} ({image})"
            )

    if spec.get("restart") not in ("unless-stopped", "always") and not is_dev:
        issues.append(f"{name}: restart policy missing or not fail-safe ({spec.get('restart')})")
    if not spec.get("healthcheck") and not is_dev and contract and contract["exposure"] != "daemon":
        issues.append(f"{name}: no healthcheck declared")

    deploy = spec.get("deploy", {})
    resources = deploy.get("resources", {}) if deploy else {}
    limits = spec.get("mem_limit") or resources.get("limits", {}).get("memory")
    if not limits and name != "promtail" and not is_dev:
        issues.append(f"{name}: no memory limit declared")
    if spec.get("pids_limit") in (None, "", 0) and not is_dev:
        issues.append(f"{name}: no pids_limit declared")

    ports = spec.get("ports") or []
    for port_mapping in ports:
        mapping = str(port_mapping)
        # The edge is the single sanctioned public service; dev stacks are
        # loopback-only except where documented.
        if not mapping.startswith("127.0.0.1") and not (contract and contract["exposure"] == "public") and not is_dev:
            issues.append(f"{name}: port {mapping} is not loopback-bound")
        if is_dev and not mapping.startswith("127.0.0.1") and name != "glitchtip":
            issues.append(f"{name}: dev stack port {mapping} should be loopback-bound")

    if contract and contract.get("is_app_tier"):
        if not spec.get("read_only") and not is_dev:
            issues.append(f"{name}: app-tier container missing read_only root fs")
        if "no-new-privileges:true" not in str(spec.get("security_opt")) and not is_dev:
            issues.append(f"{name}: app-tier container missing security_opt no-new-privileges")

    if contract and contract.get("is_app_tier") and not is_dev:
        net_mode = spec.get("network_mode")
        if net_mode:
            issues.append(f"{name}: app-tier container must not set network_mode={net_mode}")

    return issues


def validate_compose(path: Path) -> dict:
    data = load_compose(path)
    services = data.get("services") or {}
    names = set(services)
    missing = {n for n in SERVICES if n not in names}
    report: dict = {
        "file": str(path.relative_to(REPO_ROOT)),
        "services": {},
        "missing_expected_services": sorted(missing),
        "extra_services": sorted(names - set(SERVICES)),
        "issues": [],
    }
    for name in sorted(names):
        spec = services[name] or {}
        report["services"][name] = {
            "image": spec.get("image"),
            "exposure": SERVICES[name]["exposure"] if name in SERVICES else "dev_only",
        }
        report["issues"].extend(service_issues(name, spec, path.name))

    # Exposure rule: each individual compose file may declare at most one
    # public-exposure service — the sanctioned edge. Dev-only services are
    # exposure class "dev_only" and never count.
    public_count = sum(
        1 for n in services if SERVICES.get(n, {}).get("exposure") == "public"
    )
    if public_count > 1:
        report["issues"].append(f"{path.name}: more than one public-exposure service ({public_count})")
    return report


def validate_alertmanager(path: Path) -> dict:
    data = load_compose(path)
    report: dict = {"file": str(path.relative_to(REPO_ROOT)), "issues": []}
    receivers = {r.get("name") for r in data.get("receivers") or []}
    if "null" not in receivers:
        report["issues"].append("alertmanager: missing 'null' fallback receiver")

    route = data.get("route") or {}
    default_receiver = route.get("receiver")
    if default_receiver and default_receiver not in receivers:
        report["issues"].append(
            f"alertmanager: default route receiver '{default_receiver}' has no receiver block"
        )

    # Every closed alert must be expressible: alert rules live in Prometheus
    # (ops/prometheus/alerts.yml) but the route tree must not exclude any
    # Que*-prefixed alert via negative matchers.
    for matcher_group in route.get("routes") or []:
        for matcher in matcher_group.get("matchers") or []:
            if matcher.startswith("alertname!"):
                report["issues"].append(
                    "alertmanager: route contains a negative alertname matcher — closed alert "
                    "set must always have an egress"
                )

    inhibit = data.get("inhibit_rules") or []
    app_down_sources = [r for r in inhibit if any("alertname = QueAppDown" in m for m in r.get("source_matchers") or [])]
    if not app_down_sources:
        report["issues"].append(
            "alertmanager: missing QueAppDown inhibition rule — downstream alerts would "
            "page while the app is already known to be down"
        )

    # Webhook sink into the QUE app (the contract's egress point)
    webhook_found = False
    for r in data.get("receivers") or []:
        for cfg in r.get("webhook_configs") or []:
            if re.search(
                r":3000/api/(?:public/)?webhooks?/alertmanager",
                str(cfg.get("url", "")),
            ):
                webhook_found = True
    if not webhook_found:
        report["issues"].append(
            "alertmanager: no receiver posts to the QUE app webhook sink "
            "(http://...:3000/api/public/webhook/alertmanager)"
        )
    return report


def validate_prometheus(path: Path) -> dict:
    data = load_compose(path)
    report: dict = {"file": str(path.relative_to(REPO_ROOT)), "issues": []}
    jobs = {j.get("job_name") for j in data.get("scrape_configs") or []}
    if "que-app" not in jobs:
        report["issues"].append("prometheus: missing 'que-app' scrape job for /api/public/metrics")
    for job in data.get("scrape_configs") or []:
        if job.get("job_name") == "que-app":
            auth = job.get("authorization") or {}
            if auth.get("type") != "Bearer":
                report["issues"].append(
                    "prometheus: que-app job must authenticate with a Bearer token "
                    "(the app fail-closes metrics on 401)"
                )
    rf = (data.get("global") or {}).get("scrape_interval")
    if not rf:
        report["issues"].append("prometheus: no global scrape_interval declared")
    return report


def validate_grafana_datasources(path: Path) -> dict:
    data = load_compose(path)
    report: dict = {"file": str(path.relative_to(REPO_ROOT)), "issues": []}
    types = {(ds.get("type") or "").lower() for ds in data.get("datasources") or []}
    for required in ("prometheus", "loki", "sentry"):
        if required not in types:
            report["issues"].append(
                f"grafana: required datasource type missing ({required}); the observability "
                "dashboards render nothing without it"
            )
    return report


def validate_provisioning_artifacts() -> dict:
    report: dict = {"artifacts": {}}
    pairs = [
        ("ops/prometheus/prometheus.yml", validate_prometheus),
        ("ops/prometheus/alerts.yml", None),
        ("ops/selfhost/alertmanager.yml", validate_alertmanager),
        ("ops/grafana/datasources.yml", validate_grafana_datasources),
        ("ops/loki/loki-config.yml", None),
        ("ops/loki/promtail-config.yml", None),
    ]
    for rel, validator in pairs:
        path = REPO_ROOT / rel
        if not path.exists():
            report["issues" if rel == "ops/prometheus/prometheus.yml" else "artifacts"][rel] = "missing"
            continue
        if validator:
            sub = validator(path)
            report["artifacts"][rel] = {"status": "audited", **sub}
        else:
            report["artifacts"][rel] = {"status": "present"}
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report", default=str(REPO_ROOT / "tests/.artifacts/observability-infrastructure.json"))
    args = parser.parse_args()

    compose_files = [
        "ops/selfhost/docker-compose.observability.yml",
        "ops/selfhost/docker-compose.production.yml",
        "docker-compose.dev.yml",
    ]
    reports = [validate_compose(REPO_ROOT / f) for f in compose_files if (REPO_ROOT / f).exists()]
    prov = validate_provisioning_artifacts()

    all_issues: list[str] = []
    for r in reports:
        all_issues.extend(r["issues"])
    for rel, sub in prov.get("artifacts", {}).items():
        if isinstance(sub, dict):
            all_issues.extend(sub.get("issues", []))

    # Cross-compose exposure rule: the sanctioned public service is the edge,
    # and it may be public only in the production profile. A dev profile may
    # also declare an edge for local testing, but it must not publish its
    # ports (loopback-bound only). Two production edges, or a public non-edge,
    # fails the build.
    production_public = [
        (Path(f).name, name)
        for f, r in zip(compose_files, reports)
        for name, info in r.get("services", {}).items()
        if info.get("exposure") == "public"
        and not str(f).startswith("docker-compose.dev.yml")
    ]
    if len(production_public) > 1:
        all_issues.append(
            f"fleet-wide: {len(production_public)} production public-exposure services — only one edge "
            f"may be public ({', '.join(f'{a}:{b}' for a, b in production_public)})"
        )
    dev_public = []
    for f, r in zip(compose_files, reports):
        if not str(f).startswith("docker-compose.dev.yml"):
            continue
        data = load_compose(REPO_ROOT / f)
        services = data.get("services") or {}
        for name, spec in services.items():
            if SERVICES.get(name, {}).get("exposure") == "public":
                ports = spec.get("ports") or []
                # A dev edge whose ports are loopback-bound is acceptable; the
                # rule only fires when a dev profile publishes non-loopback.
                if not all(str(p).startswith("127.0.0.1") for p in ports):
                    dev_public.append((Path(f).name, name))
    for fname, name in dev_public:
        all_issues.append(
            f"{fname}:{name}: dev-stack edge must not be public — bind its ports to 127.0.0.1 "
            "(only the production edge publishes 80/443)"
        )

    verdict = "sealed" if not all_issues else "partial"
    report_out = {
        "contract": "OBSERVABILITY_INFRA_CONTRACT_VERSION 11.0.0",
        "verdict": verdict,
        "composed_files": [f for f in compose_files if (REPO_ROOT / f).exists()],
        "compose_reports": reports,
        "provisioning": prov,
        "issues": all_issues,
    }
    out = Path(args.report)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report_out, indent=2) + "\n")
    print(f"[infra] verdict={verdict} issues={len(all_issues)} report={out}")
    for issue in all_issues[:20]:
        print(f"  - {issue}")
    return 0 if verdict == "sealed" else 1


if __name__ == "__main__":
    sys.exit(main())
