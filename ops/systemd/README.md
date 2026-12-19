# QUE host schedulers (systemd timers)

The cron routes under `src/routes/api/public/cron.*.ts` do nothing
unless something calls them. This directory is the in-repo record of
what calls them in production, so the schedule is not tribal
knowledge (2026-12-19 audit: "confirm-release crons have no in-repo
scheduler caller — host timers must be verified").

Verified on the production host 2026-12-19 (`systemctl list-timers`,
`crontab -l`, unit journals):

| Route | Scheduler | Cadence | Status |
|---|---|---|---|
| `POST /api/public/cron/confirm-release` | `que-confirm-release-prod.timer` (units in this directory, verbatim copies of `/etc/systemd/system/que-confirm-release-prod.*`) | every 5 min (`OnCalendar=*:0/5`, Persistent) | **Live.** Last runs succeed (`Result=success`, sweep JSON in journal). This is the MVP lifecycle loop: release overdue unconfirmed bookings, expire stale waitlist offers, offer freed slots, dispatch due reminders. Bearer secret: `NOTIFICATIONS_CRON_SECRET` in `/etc/que.env` (mode 600). |
| `cron.domain-recheck`, `cron.tenant-domain-verify` | none | — | **Not scheduled, and cannot run:** both require `CRON_SECRET`, which is not set in `/etc/que.env` (fail-closed). Custom-domain re-verification/revocation therefore does not happen automatically. To enable: generate `CRON_SECRET` server-side into `/etc/que.env`, restart `que.service`, install a timer pair modelled on the confirm-release units (15 min), verify journal + a revoked-domain test. |
| `cron.domain-verify` | none | — | Not scheduled. Auth is the publishable/anon key (ships in the client bundle — not a secret); prefer `cron.tenant-domain-verify` + `CRON_SECRET` when enabling domain sweeps. |
| `cron.workflows` | none | — | **Deliberately not scheduled.** The route header/audit record double-send and send-for-cancelled-booking defects; enabling it before those are fixed would send wrong messages. The workflows UI must not promise sends until this is scheduled. |
| `cron.reminders`, `cron.webhooks` | none | — | Retired/fail-closed boundaries; reminders are dispatched by the confirm-release sweep. Do not schedule. |

Other QUE host timers (not cron routes, recorded for completeness):
`que-backup-prod.timer` (daily 03:30), `que-wal-prune.timer` (daily
04:00), `que-cpu-guard.timer` (every ~15 min). Their unit files live
only on the host; copy them here when next touched.

## Install / update the confirm-release timer

```bash
install -m 644 ops/systemd/que-confirm-release-prod.timer /etc/systemd/system/
install -m 644 ops/systemd/que-confirm-release-prod.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now que-confirm-release-prod.timer
systemctl list-timers que-confirm-release-prod.timer
journalctl -u que-confirm-release-prod.service -n 5 --no-pager
```

Rollback: `systemctl disable --now que-confirm-release-prod.timer`
(the sweep stops; bookings still confirm/release on user action, but
overdue releases and waitlist re-offers stop — treat as an incident,
not a steady state).
