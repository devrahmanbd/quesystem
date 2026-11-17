# Booking admission, model-checked (TLA+ / PlusCal)

`BookingAdmission.tla` models the concurrency protocol of
`create_public_booking_serialized` (migration `20260825190000`): two
`pg_advisory_xact_lock`s taken in a fixed order (quota, then slot), an
availability re-check inside the locks, a single `INSERT`, and lock release
at `COMMIT`. TLC checks every interleaving of 3 concurrent clients over 2
slots (578 states) for:

- `NoDoubleBooking` — no slot ever holds two bookings.
- `TypeOK` — bookings reference real slots/clients, locks have legal holders.
- Deadlock freedom (TLC's default check) — the fixed lock order cannot
  deadlock.

## What this proves, and what it does not

The spec proves the *protocol design*: lock + re-check + insert cannot
double-book, for any interleaving. It does not prove the SQL: the RPC
bodies were read in TODO 1.1, and the live 20-way race + version/conflict
probes in TODO 1.2 prove the deployed code behaves this way. The spec and
the probes are complementary evidence for the same invariant, at different
levels. If the RPC's lock order or re-check changes, this spec must change
with it — that is the maintenance contract.

## Negative control

`BookingAdmissionNaive.tla` is the same flow with the locks removed and an
explicit gap between check and insert. TLC **must** report a
`NoDoubleBooking` violation. If it ever passes, the model has lost its
discriminating power and the main spec's green result means nothing.
`check.sh` asserts both directions.

## Running

```sh
bash specs/booking-admission/check.sh
```

Needs a Java 21+ runtime and `tla2tools.jar` (v1.7.4 verified):

```sh
JAVA=/path/to/java TLA2TOOLS_JAR=/path/to/tla2tools.jar bash specs/booking-admission/check.sh
```

Defaults: `java` on `PATH`, `~/.cache/tla2tools/tla2tools.jar`. When the
toolchain is absent the script exits `2` (skip), which the launch gate
records as skipped — never as a pass. TLC runs in a temp dir; the specs
are committed *with* their PlusCal translation, so checking never mutates
the tree. To re-translate after editing the algorithm comment:

```sh
java -cp "$TLA2TOOLS_JAR" pcal.trans BookingAdmission.tla
```

## Bounds

3 clients x 2 slots keeps the state space small (578 states, seconds).
The race is per-slot, so more slots add no new interleaving shapes; more
clients add symmetric copies of the same race. Raise the bounds in the
`.cfg` files only if a new protocol feature (e.g. a third lock) needs it.
