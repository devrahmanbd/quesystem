# Account security verification

Verified on 2026-12-04 against implementation `0e80cc93b6840e8642889874adbc2dafd3495213` on top of Muse PR #33.

| Check | Command or environment | Result |
| --- | --- | --- |
| Focused Vitest | `bunx vitest run tests/unit/account-credential.test.ts tests/unit/invite-hygiene.test.ts tests/unit/auth-security.test.ts tests/unit/dashboard-shell-containment-contract.test.ts` | 35 passed |
| Full Vitest | `bun run test --maxWorkers=2` with temporary GNU tar 1.35 on PATH | 3,974 passed, 9 skipped, exit 0 |
| TypeScript baseline | `bash scripts/check-tsc-baseline.sh` | 176 baseline and current diagnostics, zero added or removed, exit 0 |
| Build | `bun run build:production` with Node 22.23.5 and loopback Supabase client config | Passed including Nitro SSR verification |
| PostgreSQL authority | `psql -X -h /tmp -p 55441 -U postgres -d account_security_provider -v ON_ERROR_STOP=1 -f tests/security/account-security-transactions.local.sql` | Passed rollback, actor, expiration, privilege, session and failure-path assertions using the real local Auth schema |
| PostgreSQL concurrency | `SECURITY_TEST_TARGET=local python3 tests/security/account-security-concurrency.local.py` | Passed. Both recovery-code and invitation races had one committed winner. The second transaction waited and was denied. Exactly one membership persisted. |
| Scope | `SCOPE_DECLARATION=.scope/codex.json bun run check:scope` | Passed |

An uncapped run after the recovery-callback edit hit eight five-second timeouts under host load. The earlier uncapped run with GNU tar passed 3,974 tests. The first run with macOS tar hit the existing GNU-option incompatibility.

## Local HTTP and browser proof

Ran the built QUE preview against PostgreSQL 18.2, GoTrue 2.199.0 and PostgREST 16.6 on loopback. The temporary browser script was executed with `node /tmp/que-account-gotrue/browser-proof.mjs` and local environment values. Synthetic users and factors were created by the test.

- A wrong password and a real rate-limit table outage denied session revocation. A valid fresh password revoked the other GoTrue session. Its refresh call failed, its JWT failed the account-security liveness check, and the original current session remained live.
- Enrollment stored ciphertext. Direct authenticated reads of the custom factor table failed. A valid TOTP activated the factor. Reusing that time step could not disable it. A fresh step removed the factor and its recovery hashes.
- Ordinary authenticated navigation left the reset form closed. A provider-generated recovery link opened it, changed the password, invalidated earlier refresh tokens and returned the user to sign-in. GoTrue rejected reuse of the one-time link.
- Screenshots show the real local account screen and authenticator replay refusal. No production or staging account, database, or deployment was changed.

[Desktop account security](account-security-desktop.png) · [Mobile authenticator replay refusal](account-security-mobile.png)

The SQL session check establishes the account-security boundary. Global API coverage, provider settings outside the verified flows, and legacy row re-encryption remain open. See [Supabase session behavior](https://supabase.com/docs/guides/auth/sessions).
