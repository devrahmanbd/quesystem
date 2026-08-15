# Closed-Source Self-Host Production Profile

This directory defines the **canonical application edge profile** for a self-hosted QUE deployment. It is intentionally separate from local development Compose files. The profile exposes exactly two host ports: **80** and **443** on the OpenResty edge container. The application, Redis, Supabase, Grafana, Prometheus, and Sentry must never publish their own public ports.

> **Security boundary:** OpenResty is the only internet-facing process. All other services are either on the `que-private-services` Docker network or bound to `127.0.0.1` on the host and reached through an authenticated reverse-proxy route.

## Host prerequisites

Use a dedicated Ubuntu 24.04 host or VM with Docker Engine and the Compose plugin. Assign a stable public IPv4/IPv6 address. Create the following DNS records before production issuance: the root application host, `*.example.com` for tenant subdomains, and named hosts for Supabase, Grafana, Prometheus, and Sentry as required by the operations installer.

| Service | Network exposure | Entry point |
|---|---|---|
| OpenResty + `lua-resty-acme` | Public `80` / `443` only | Direct internet ingress and tenant custom-domain TLS |
| QUE application | Private Docker network | `edge → app:3000` |
| Redis | Private Docker network | Application and OpenResty ACME storage only |
| Supabase | Loopback or private network | App/server functions and authenticated edge routes only |
| Grafana | Loopback or private network | Identity-protected OpenResty route only |
| Prometheus | Loopback or private network | Identity-protected OpenResty route only |
| Sentry | Loopback or private network | Identity-protected OpenResty route only |

## Installation order

First provision the operations stack with the existing installer. It provisions self-hosted Supabase, Prometheus, Grafana, and Sentry with loopback/proxy hardening. Then deploy the edge profile from this directory.

```bash
sudo DOMAIN=example.com EMAIL=ops@example.com \
  PROXY=nginx bash scripts/ops/install-ops-stack.sh

sudo install -d -m 0750 -o root -g root /opt/que
sudo install -m 0600 -o root -g root ops/selfhost/.env.selfhost.example /opt/que/.env.selfhost
sudoedit /opt/que/.env.selfhost

sudo docker compose \
  --env-file /opt/que/.env.selfhost \
  -f ops/selfhost/docker-compose.production.yml \
  up -d --build
```

The operations installer currently supports nginx/openlitespeed for its host routes. For the requested canonical edge, keep operational service routes loopback-only and place OpenResty in front of the public application. Migrate each monitoring route to an authenticated OpenResty location before exposing it publicly. Do not run two public reverse proxies on ports 80/443 simultaneously.

## TLS and custom-domain control

The `ops/edge` image uses [`fffonion/lua-resty-acme`](https://github.com/fffonion/lua-resty-acme) with Redis-backed certificate state. The application’s domain-verification workflow must add only verified hostnames to `tls:allowed_domains`; the OpenResty allow-list callback blocks all other certificate issuance. Start with `ACME_STAGING=1`, verify a test tenant host, then set it to `0` before production issuance.

## Firewall and secrets

Allow only `22/tcp` from administrative IPs and `80/tcp`, `443/tcp` from the public internet. Block direct ingress to `3000`, `5432`, `6543`, `8000`, `8443`, `3001`, `9090`, and all Redis ports. Keep `/opt/que/.env.selfhost` owned by root with `0600` permissions. Use Docker secrets or an external secret manager when the deployment environment supports them; no service-role key, payment key, or Redis password may be built into a container image.

## Operations checks

Use the platform owner console at `/root` for platform-level health and backup status. The host should independently alert on failed backups, certificate-renewal errors, non-2xx health checks, disk pressure, and unavailable Prometheus scrapes. Run recovery exercises in a staging environment before treating the stack as production-ready.
