# Account security transaction boundaries

## Decision

GoTrue owns identities, credentials and sessions. QUE derives the subject and
current session from verified claims. Session management uses GoTrue session
records and checks the current session on the account security surface. The
legacy application session ledger and step-up rows convey no authority.

The account security route uses fresh, operation-scoped credential proof.
Password proof is obtained from GoTrue in an isolated client and the proof
session is immediately signed out. TOTP activation and disabling use a
monotonic time step checked at the transaction boundary. Failed proof,
unavailable rate storage and missing encryption configuration deny the affected
action. Sensitive inputs and credentials stay out of logs and persisted
client state.

Only the server role reads or writes custom MFA material. New TOTP secrets use
authenticated encryption and an explicit server-only key. Enrollment replaces
an inactive enrollment and its recovery hashes atomically. Activation, TOTP
replay rejection, recovery consumption and factor deletion serialize on the
same user lock. Existing legacy plaintext rows require a separately reviewed
re-encryption plan before production use.

Invitation acceptance resolves the verified identity and stored invitation,
locks the single-use row, checks the issuer and role, and creates membership
and consumes the invitation in one database transaction. Any insert failure
rolls the transaction back. The legacy invite helper remains disconnected from
a production invitation entry point pending an approved delivery flow.

## Verification and rollout

Verify PostgreSQL permissions, conditional writes, concurrency and rollback on a
disposable instance. Exercise the app adapters, provider error handling and the
build independently. Provider-backed session refresh invalidation and blanket
JWT rejection on every existing route require GoTrue integration and ingress
review. Public GoTrue endpoints depend on provider-side enumeration, rate,
secure password-change and assurance settings. No live changes are part of this
branch. Review the migration and configure an independently generated
`ACCOUNT_MFA_KEY` before applying it to any environment.

## Future payments

QUE will own canonical payment and booking state. Provider behavior belongs
behind adapters. Verify event signatures, reject replays, and process events
idempotently. Encrypt provider credentials and isolate them by tenant. QUE will
never store card numbers or CVV. Adding or replacing a provider must preserve
booking lifecycle rules. Provider selection and checkout require separate
product requirements.
