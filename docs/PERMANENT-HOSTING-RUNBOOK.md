# QUE permanent hosting runbook

**Product:** QUE, a QUBICKLE product  
**Production domain:** `https://que.qubickle.com`  
**Application model:** Node.js service behind the existing reverse proxy, with self-hosted Supabase and Redis retained as independent services.

## Purpose

This runbook turns the existing QUE application into a **durable service** on the current production server. It does not replace the full-stack application with a separate static website, and it does not require changing the public domain. The permanent process is managed by `systemd`, which starts QUE after a reboot and restarts it when the Node process exits unexpectedly.

> Use the service template and deployment helper in this repository rather than a `nohup` process. A `nohup` process survives a terminal disconnect but is not a dependable production supervisor.

## Deployment model

| Concern | Permanent configuration |
|---|---|
| Public URL | Existing `https://que.qubickle.com` DNS and Nginx virtual host |
| Application process | `systemd` unit named `que.service` |
| Internal bind address | `127.0.0.1:4321`; Nginx remains the public TLS entry point |
| Runtime configuration | Root-owned `/etc/que/que.env`, never committed to Git |
| Deployment | Fast-forward pull, locked pnpm dependency install, clean Node build, SSR-cycle verification, service restart |
| Recovery | `systemctl restart que`, journal inspection, then Git rollback only if required |
| Server-local time | `Europe/Berlin` (Germany); use for systemd, Docker, Nginx, and host incident timing |
| Operator/log-review time | `Asia/Dhaka` (Bangladesh); use for human incident summaries and business coordination |

## One-time permanent-service setup

Run these commands on the production server as an administrator. Replace `/opt/quesystem2` only if QUE is installed elsewhere.

```bash
# 1. Create the least-privileged service identity and log location.
sudo useradd --system --home /opt/quesystem2 --shell /usr/sbin/nologin que 2>/dev/null || true
sudo install -d -o que -g que -m 0750 /var/log/que
sudo install -d -o root -g que -m 0750 /etc/que

# 2. Move runtime secrets to a root-owned environment file.
sudo install -m 0640 -o root -g que /dev/null /etc/que/que.env
sudoedit /etc/que/que.env

# 3. Install the unit supplied by this repository.
sudo cp /opt/quesystem2/deploy/que.service.example /etc/systemd/system/que.service
sudo systemctl daemon-reload
sudo systemctl enable que.service
```

The supplied unit resolves `node` through `/usr/local/bin:/usr/bin:/bin`, which supports the usual package-manager and Node-version-manager placements. QUE runs a pinned **Node 22 + pnpm 9** production chain; Bun is not a supported production build or runtime dependency. Confirm the production service account can resolve the expected Node 22 executable before the first start:

```bash
sudo -u que env PATH=/usr/local/bin:/usr/bin:/bin node --version
```

The environment file must contain the application’s existing production values, with one `KEY=value` entry per line. At minimum, preserve the application’s `SUPABASE_URL`, `SUPABASE_PROJECT_ID`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`, `PUBLIC_SITE_URL=https://que.qubickle.com`, and the Redis connection variables already used by production. Do not put credentials in the systemd unit, Git repository, shell history, or deployment logs.

Before starting the unit, make the checkout readable by the service account:

```bash
sudo chown -R que:que /opt/quesystem2
sudo chmod +x /opt/quesystem2/scripts/deploy-production.sh
sudo systemctl start que.service
sudo systemctl status que.service --no-pager
```

## Verify Nginx before switching traffic

QUE should bind only to loopback. Keep the existing Nginx TLS configuration and verify that the QUE virtual host proxies to the loopback service.

```nginx
location / {
    proxy_pass http://127.0.0.1:4321;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Validate the configuration before any reload, then reload only when validation succeeds:

```bash
sudo nginx -t && sudo systemctl reload nginx
```

## Deploy a new GitHub revision

After the one-time setup, deploy the latest queued fixes permanently with:

```bash
cd /opt/quesystem2
sudo APP_DIR=/opt/quesystem2 SERVICE_NAME=que ./scripts/deploy-production.sh
```

The helper refuses a dirty checkout, uses `git pull --ff-only`, installs the lockfile exactly, performs a clean Node build, conditionally repairs any vulnerable Rolldown SSR cycle, verifies that no cycle remains in generated chunks, and refuses to report success unless the `que` systemd service is active.

### Timezone convention

The server is in Germany and the operating team is in Bangladesh. Keep the **host** timezone at `Europe/Berlin`; do not change it to match an operator’s local time. Systemd, Docker, Nginx, TLS, database jobs, and host-level observability should use the server’s local time or, preferably, UTC. Write incident notes and release summaries with ISO 8601 timestamps and numeric offsets. For example, `2026-08-21T16:36:57+06:00` (Dhaka) and `2026-08-21T12:36:57+02:00` (Berlin) describe the same instant.

The deployment helper emits Berlin timestamps. Operators may translate a log range for Bangladesh review with:

```bash
TZ=Asia/Dhaka journalctl -u que.service --since '2026-08-21 16:00:00' --until '2026-08-21 17:00:00'
```

For the current dashboard fixes, the deployed revision must include commit **`13c2733` or later**. This includes the hydration correction, sidebar resilience work, fresh-user owner bootstrap fix, and analytics track-schema correction.

## Health, persistence, and recovery checks

Confirm both the process and its public endpoint after every deployment and after the server is rebooted:

```bash
sudo systemctl is-enabled que.service
sudo systemctl is-active que.service
sudo journalctl -u que.service -n 100 --no-pager
curl -fsS http://127.0.0.1:4321/api/public/healthz
curl -fsS https://que.qubickle.com/api/public/healthz
```

To prove reboot persistence during a maintenance window, reboot the host, wait for it to return, then repeat the commands above. `systemd` will start QUE automatically because the unit is enabled.

If a deployment needs to be rolled back, stop the service, check out the last known-good commit, rebuild using the same script, and start the service again. Do not remove the environment file or change Nginx while investigating an application-level regression.

```bash
cd /opt/quesystem2
sudo systemctl stop que
git log --oneline -10
git checkout <known-good-commit>
sudo APP_DIR=/opt/quesystem2 SERVICE_NAME=que ./scripts/deploy-production.sh
```

## Required security action before public launch

Apply `supabase/migrations/20260819000012_security_superadmin_fix.sql` against the live self-hosted Supabase database before treating the deployment as release-ready. This migration enforces the super-admin whitelist and prevents unprivileged role writes.

## Operational checklist

| Check | Expected result |
|---|---|
| `systemctl is-enabled que` | `enabled` |
| `systemctl is-active que` | `active` |
| `curl https://que.qubickle.com/api/public/healthz` | Successful health response |
| Production dashboard | No React #418 hydration error; complete, responsive sidebar rail |
| Browser console | No repeated `/api/public/track` validation failures |
| Supabase migration | `20260819000012_security_superadmin_fix.sql` applied |
| Nginx | `nginx -t` succeeds and all existing services remain available |
