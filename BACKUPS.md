# Backups & Disaster Recovery

## Automatic backups
Lovable Cloud takes a **daily snapshot** of the Postgres database. Snapshots are retained per the project's plan tier. No action required from us to enable.

To verify or restore:
1. Open the project's **Backend** view in Lovable.
2. Database → Backups → pick a point-in-time and click **Restore**.

## Manual export cadence (recommended)
| Asset | Frequency | How |
| --- | --- | --- |
| Critical tables (companies, bookings, wallet_ledger, payouts, subscriptions, profiles, user_roles) | Weekly | Backend → Database → Tables → select → **Export CSV** |
| Storage bucket `media` | Monthly | Use the Storage browser or the Admin API to download bucket contents |
| `platform_settings` (runtime env) | After any change | Backend → Database → Tables → `platform_settings` → Export CSV |
| Code | Continuous | Connect GitHub (Plus menu → GitHub → Connect project). Mirror to a backup org weekly. |

## Disaster recovery runbook
1. **Database corruption / accidental delete** → restore from latest daily snapshot.
2. **Region outage** → contact Lovable support; backups are cross-region replicated by the platform.
3. **Credential leak** (service role, Stripe, etc.) → rotate the secret in `/admin → Settings`, then revoke the leaked value at the upstream provider.
4. **Stripe webhook downtime** → Stripe retries for up to 3 days; replay missed events from the Stripe dashboard after restoring service.

## Health checks
- Liveness: `GET /api/public/healthz` (returns `200` JSON).
- Configure an external uptime monitor (UptimeRobot, Better Uptime, Pingdom) to hit it every 60s and alert on > 2 consecutive failures.

## Updating production safely
- Code changes flow via GitHub → Lovable preview → manual **Publish** from the editor. Frontend changes require an explicit publish click; backend (migrations, server fns) deploy on save.
- For risky migrations: take a manual CSV export of affected tables first, run the migration in a quiet window, monitor `/api/public/healthz` and the Errors panel in `/admin`.
- To roll back: use Lovable's per-message version history (chat sidebar → revert) or `git revert` if syncing via GitHub.
