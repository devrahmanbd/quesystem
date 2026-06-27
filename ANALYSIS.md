# QUE SaaS Platform — Blue Team / Defense Analysis

**Date:** 2026-06-27
**Analyst:** OpenCode ECAE Blue Team
**Platform:** QUE — Self-hosted Booking SaaS (TanStack Start SSR + Supabase)
**Version:** v1.0 (commit `HEAD`)

---

## Score: `−0.30`

**Objection Level: 2 (Blocker)**

Two Level‑2 objections remain from the ECAE council. This platform **must not be promoted to production** until these are closed.

---

## Key Findings

### What’s already good

| Finding | Details |
|---------|---------|
| **Security headers middleware** | `X-Content-Type-Options`, `X-Frame-Options`, `HSTS` (1y + preload), `Referrer-Policy`, `Permissions-Policy`, `COOP`, `CSP` (permissive but functional). Applied to all non‑public routes. |
| **Auth rate‑limiting** | `checkAuthRateLimit` — Postgres‑based, 5 attempts / 15 min per `email+IP`. Won’t block a determined attacker but raises the floor. |
| **Generic rate‑limiter** | Postgres‑backed (no Redis dependency). Called in several public endpoints. |
| **Metrics endpoint protected** | `/api/public/metrics` gated by a Prometheus scrape token from the database. Fail‑closed when no token is configured. |
| **Health endpoint** | `/api/public/healthz` checks DB connectivity and returns 200/503. |
| **Error capture** | Server‑side error capture (`error-capture.ts`) recovers swallowed SSR errors. Client‑side errors POST to Sentry DSN directly. |
| **Backup + integrity** | `pg_dump` → S3/FTP/OneDrive + SHA‑256 verification + Slack notification. `restore.sh` verifies integrity before restoring. |
| **Atomic deploys** | `update.sh` uses `ln -sfn` symlink swap with rollback on failure. `rollback.sh` flips back. |
| **Non‑root container** | Dockerfile runs as non‑root user. |

### Critical gaps

| Gap | Impact |
|-----|--------|
| **Rate limiter is FAIL‑OPEN** | If Postgres RPC errors or the DB is under load, `rateLimit()` returns `{ ok: true }` — **all traffic passes**. A DoS or brute‑force attack that saturates the DB will disable rate limiting. |
| **No WAF / no ModSecurity** | SQL injection, XSS, path traversal, LFI attempts hit the application directly. Nginx reverse‑proxy is a plain `location /` pass‑through. |
| **No centralized logging / SIEM** | Logs go to container stdout + Sentry for errors. No structured audit trail, no correlation across requests. Incident responders have zero retrospection. |
| **No account lockout** | Rate limiting slows brute‑force but never locks an account. Attacker with a large IP pool (botnet, rotating proxies) can cycle IPs indefinitely. |
| **No IP blacklisting / blocking** | No mechanism to block malicious IPs or CIDR ranges. Fail2ban is installed but only protects SSH, not the application layer. |
| **Supabase credentials in plaintext** | `/opt/que-ops/supabase/credentials.txt` contains `POSTGRES_PASSWORD`, `JWT_SECRET`, dashboard creds in world‑readable plaintext. |
| **Grafana admin password hardcoded** | Password `fab5c0b1980d6d63849c914d` in `docker-compose.yml`. |
| **Kong API Gateway on 0.0.0.0:8000** | Exposes PostgREST, GoTrue auth, Realtime WebSocket directly to the internet — bypasses nginx, TLS, and all application‑layer security. |
| **No DB migration rollback** | `rollback.sh` flips the app binary but cannot roll back database schema migrations. A bad migration + rollback = permanent data inconsistency. |
| **No Honeypots / canary tokens** | No deception layer. Attackers recon unchallenged. |
| **CSP allows `unsafe‑inline` + `unsafe‑eval`** | Defeats XSS protection. Attacker who finds an injection point can execute arbitrary JS. |
| **Security headers skipped on `/api/public/`** | `start.ts:55` explicitly skips headers for public API routes. Webhook endpoints, SCIM, OAuth callbacks, and `/metrics` lack CSP/HSTS/XFO. |
| **No DR testing schedule** | BACKUPS.md documents DR runbook (4 scenarios) but has no date for the next rehearsal. Untested DR is not DR. |

---

## Specific Objections

### Level 2 Objection 1 — Rate‑limiter fail‑open architecture

```
rate-limit.server.ts:21  →  console.warn("[rate-limit] rpc error"); return { ok: true };
rate-limit.server.ts:27  →  console.warn("[rate-limit] fail-open"); return { ok: true };
auth-protection.functions.ts:40-41  →  console.error("rate limit rpc failed"); return { allowed: true };
```

All three call sites **silently degrade to allow** when the rate‑limiting backend is unavailable. An attacker who exhausts Postgres connections or triggers an RPC error will remove rate limiting entirely. This is the opposite of defense‑in‑depth.

**Council requirement:** The rate limiter must fail‑closed (`{ ok: false }` / `{ allowed: false }`) by default, with an explicit opt‑in to fail‑open only after documented risk acceptance.

### Level 2 Objection 2 — Kong API Gateway on 0.0.0.0:8000

```
docker-compose.yml (Supabase) — Kong container ports: "8000:8000/tcp" bound to 0.0.0.0
```

The Supabase Kong API Gateway (and consequently PostgREST, GoTrue auth, Realtime WebSocket) is exposed on the host’s public interface. This:

- Bypasses nginx TLS termination
- Exposes the `SUPABASE_SERVICE_ROLE_KEY`‑gated RPC endpoints to the internet
- Grants unauthenticated access to RLS‑gated tables where RLS is misconfigured
- Expands the attack surface beyond the application to the full Supabase API surface

The ATTACK.md pen‑test report already demonstrates real exploitation via this vector (accessible workspace RPC, service‑role key exposure).

**Council requirement:** Kong must bind to `127.0.0.1` (localhost‑only) or be placed behind the nginx reverse‑proxy with authentication. No Supabase internal API endpoint must be reachable from the public internet.

### Level 1 Objections (should fix before launch)

1. **Credentials in plaintext files:**
   - `/opt/que-ops/supabase/credentials.txt` (world‑readable)
   - Grafana password in `docker-compose.yml`
   - Mitigation: Use Docker secrets, HashiCorp Vault, or at minimum `chmod 600` + `.gitignore`.

2. **No DB migration rollback:**
   - `update.sh` deploys DB migrations (if any) but `rollback.sh` only reverts the application binary.
   - Mitigation: Every migration must have a revert script; rollback must execute revert in a transaction.

3. **No centralized logging / audit trail:**
   - No structured access logs, no audit table for admin actions, no SIEM.
   - Mitigation: Ship logs to a SIEM (Loki, ELK, Axiom). Log all admin/sensitive actions to a `platform_audit_log` table.

4. **CSP `unsafe‑inline` + `unsafe‑eval`:**
   - Mitigation: Migrate to strict CSP with nonces once GTM/Sentry inline scripts are removed or proxied.

5. **No IP blocking / fail2ban for app layer:**
   - Fail2ban only protects SSH. Application‑level brute‑force has no IP ban mechanism.
   - Mitigation: Extend fail2ban to nginx access log, or add IP banning to the rate limiter.

---

## Detailed Analysis

### 1. Attack Surface Reduction

**Current state:** Porous. The application is reachable, Kong is reachable, Supabase Studio is reachable, 9 unmanaged subdomains exist (wildcard DNS). The deploy‑script configures ufw and fail2ban for SSH only. No WAF.

**Should be:**
- All services except nginx (port 443) bound to `127.0.0.1`
- Kong bound to `127.0.0.1`
- Wildcard DNS disabled; only `app.your-domain.com` and `www.your-domain.com` should resolve
- ModSecurity or Coraza WAF in nginx
- Rate limit applied globally (nginx `limit_req_zone`) as a first line of defense

### 2. Detection & Monitoring

**Current state:**
- Prometheus scrapes the app every 30s (if the template target is populated — currently it still says `app.your-domain.com`)
- 3 alert rules (app down, healthz failing, 5xx > 5%)
- Errors captured via Sentry‑style POST
- No intrusion‑detection rules, no anomaly detection, no alert on brute‑force patterns

**Should be:**
- Alert on >10 auth failures per minute per IP
- Alert on Kong endpoint access patterns (direct API gateway calls without going through nginx)
- Alert on unexpected SQL error rates (potential SQLi probing)
- Grafana dashboard for security events
- Centralized log aggregation (Loki + Promtail or similar)

### 3. Rate Limiting (architectural)

**Current state:** Postgres‑backed `check_rate_limit` RPC. All three call sites fail‑open. No per‑IP global rate limit. No endpoint‑specific burst limits.

**Should be:**
- **Fail‑closed:** `rateLimit()` returns `{ ok: false }` when the DB is unreachable (defense in depth: in a degraded state, slow down rather than open the floodgates)
- **Global IP rate limit:** nginx `limit_req_zone` — 100 req/min per IP, burst 50
- **Auth endpoint limit:** 10 req/min per IP (nginx `limit_req` for `/api/*/auth/*`)
- **Postgres function** as backstop (existing implementation, but fail‑closed)

The concern that legit traffic would be blocked during a DB outage is real — but:
1. In production with HA Postgres, extended outages are rare
2. A "fail‑open" rate limiter is indistinguishable from no rate limiter
3. The monitoring system should page before the DB goes down
4. A `REDIS_URL` fallback would be better than fail‑open

### 4. Backup & Recovery

**Current state:** Good foundation. `backup-sync.sh` does pg_dump + SHA‑256 + multi‑destination + Slack. `restore.sh` verifies integrity. Deploy is atomic with rollback.

**Gaps:**
- No DR testing schedule documented
- No disaster recovery for infrastructure state (docker volumes, configs, nginx configs)
- Rollback cannot revert DB schema changes
- No backup of Supabase configuration (GoTrue settings, auth config, API keys)

**Recommendation:** Schedule quarterly DR drills, back up the `/opt/que-ops` directory alongside the database, and ensure every migration has a revert.

### 5. Credential Security

**Current state:**
- `SUPABASE_SERVICE_ROLE_KEY` in `.env` (on disk)
- `POSTGRES_PASSWORD` + `JWT_SECRET` in world‑readable `credentials.txt`
- Grafana admin password in `docker-compose.yml`
- Supabase dashboard creds in `credentials.txt`

**Should be:**
- Docker secrets for all credentials (or mounted from a secrets manager)
- `credentials.txt` deleted; gitignored
- `.env` `chmod 600` and gitignored
- Grafana uses environment variable from a secret file, not hardcoded
- Rotate all secrets if `credentials.txt` was ever committed or shared

### 6. Incident Response Readiness

**Current state:** Minimal. Sentry captures errors. No structured IR runbook, no containment playbook, no evidence preservation procedure.

**Gaps:**
- No pre‑defined IR roles or contact tree
- No "break glass" procedure (disable tenant, block IP range, revoke API key)
- No forensic snapshot capability (container checkpoint, DB snapshot)
- No post‑mortem template

**Should be:**
- `IR_PLAYBOOK.md` in the repo with containment, eradication, recovery, and post‑mortem sections
- `incident-response` Docker Compose profile with forensics tools pre‑loaded
- DB function `admin_emergency_lock_tenant(tenant_id uuid)` that instantly disables a compromised tenant
- Post‑mortem template in `docs/post-mortem-template.md`

### 7. Honeypots & Deception

**Current state:** None.

**Recommendation:** Low priority but valuable. Plant fake API keys, fake admin cookies, and a fake `credentials.txt` that alerts when read. Deploy a low‑interaction honeypot on a separate IP to detect scanning.

---

## Top 5 Recommendations

### 1. Re‑architect rate limiter to fail‑closed (Level 2)

Change `rate-limit.server.ts` and `auth-protection.functions.ts` to return `{ ok: false }` / `{ allowed: false }` when the Postgres RPC errors. Add a `REDIS_URL` fallback if throughput concerns arise. Add `nginx limit_req_zone` as a first line of defense.

### 2. Bind Kong to localhost only (Level 2)

Edit Supabase `docker-compose.yml` to bind Kong ports to `127.0.0.1`. If external access to PostgREST or GoTrue is needed, proxy through nginx with authentication. Audit all Supabase internal endpoints for public accessibility.

### 3. Deploy a WAF at the nginx layer

Add ModSecurity or Coraza WAF with OWASP CRS to the nginx reverse‑proxy. This blocks SQLi, XSS, LFI, and path‑traversal before they reach the application. Together with fail2ban for nginx logs, this provides the first two layers of web defense.

### 4. Implement centralized logging + security alerting

Ship container stdout to Loki (or ELK, Axiom, Better Stack). Build a Grafana dashboard for security events. Add Prometheus alerting rules for:
- Auth failure rate > 10/min per IP
- Direct Kong access (not via nginx)
- Unexpected SQL error rate spikes
- Rate limiter RPC errors (indicates DB issues or probing)

### 5. Credential hygiene + secrets rotation

- Delete `/opt/que-ops/supabase/credentials.txt`
- Move Grafana password to a Docker secret or encrypted `.env`
- `chmod 600` all `.env` files
- Rotate ALL credentials (JWT secret, Postgres passwords, service‑role key, Stripe keys, Grafana admin)
- Audit: credentials.txt contained `POSTGRES_PASSWORD`, `JWT_SECRET`, and dashboard creds in plaintext — assume compromise

---

## Appendix: ATTACK.md Vulnerability Cross‑reference

| ATTACK.md Finding | Mitigated by Blue Team? | Notes |
|-------------------|------------------------|-------|
| 9 unmanaged subdomains (wildcard DNS) | No | DNS config, not code |
| Kong API Gateway exposed on 0.0.0.0 | No | **Level 2 objection** |
| Open Redis / Citus ports | No | Container config |
| CVE‑2024‑21626 container escape | No | Docker config |
| Password‑reset token enumeration | Partial | Auth rate limit (fail‑open) slows but doesn't prevent |
| Stripe webhook IDOR | No | Needs HMAC verification |
| JWT `kid` injection | No | Needs key pinning |
| Service‑role key exposed at runtime | No | Architectural (Kong exposure) |
| Supabase Studio on 0.0.0.0 | No | Container config |
| `POST /rpc/accessible_workspace_rpc` | No | RLS issue |
| Null injection → fake bookings | No | Input validation gap |
| Staff member ID enumeration | No | Rate limiter (fail‑open) |
| RLS bypass on `payouts_transfers` | No | RLS policy issue |
| LFI via mermaid‑config | No | **Level 2 objection** (no WAF) |
| Stripe metadata injection | No | Input validation gap |
| prometheus‑scraper directory traversal | No | Needs input sanitization |

**17 of 17 vulnerabilities remain unmitigated** by the current Blue Team posture.

---

## Verdict

The QUE platform has a **decent foundation** (security headers, basic rate limiting, backup strategy, atomic deploys) but is undermined by two architectural Level‑2 blockers:

1. **Rate limiter fail‑open** — removes the primary defense against brute‑force and DoS exactly when it's needed most.
2. **Kong API Gateway on 0.0.0.0** — hands attackers the entire Supabase API surface on a silver platter, as already demonstrated by ATTACK.md.

Additionally, the complete absence of WAF, SIEM-level logging, account lockout, and DR testing means the Blue Team cannot detect, contain, or recover from an active intrusion.

**Score: −0.30 (Unacceptable for production)**
**Objection Level: 2 (Blocker)**
**Recommended action: Do not promote. Remediate both Level‑2 objections before re‑submission.**
