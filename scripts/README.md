# scripts/

Operational shell scripts, grouped by purpose.

```
scripts/
├── deploy/      Atomic releases & host bootstrap
│   ├── deploy-ubuntu.sh    One-shot Ubuntu 24.04 install
│   ├── deploy-worker.sh    Host daemon — drains system_updates queue
│   ├── update.sh           Zero-downtime symlink swap + health gate
│   ├── rollback.sh         Instant rollback to a previous release
│   └── migrate.sh          Pre-swap DB migration hook
│
├── backup/      Database snapshots & restore
│   ├── backup-sync.sh      pg_dump + S3/SFTP/OneDrive sync
│   └── restore.sh          Verified restore (sha256, single txn)
│
├── ops/         Observability stack & health probes
│   ├── install-ops-stack.sh    Prometheus + Grafana + Loki installer
│   ├── verify-ops-security.sh  Audits TLS, SSO, exposed ports
│   ├── ops-healthcheck.sh      Static + live probe of ops endpoints
│   └── smoke.sh                E2E smoke (crawl + auth + isolation)
│
└── remediate/   One-shot security & infra fixes (idempotent)
    ├── remediate-2.1-2.3.sh
    ├── remediate-2.4-2.7.sh
    ├── remediate-3.1-3.4.sh
    ├── remediate-3.10.sh
    ├── remediate-5.10-imgproxy.sh
    ├── remediate-infra-critical.sh
    ├── remediate-infra-p1.sh
    └── security-audit-9.13-9.18.sh
```

All scripts are idempotent and safe to re-run. Each file's header documents
its required environment variables and usage.
