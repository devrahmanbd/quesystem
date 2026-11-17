#!/bin/bash
# Model-check the booking-admission TLA+ specs with TLC.
#
# Exit 0: the real protocol is clean AND the naive variant violates
#         (the negative control proves the model can find the bug).
# Exit 2: toolchain absent (no Java, or no tla2tools.jar). The launch
#         gate treats this as "skipped", never as a pass.
# Exit 1: any unexpected result.
#
# Toolchain: a Java 21+ runtime plus tla2tools.jar (v1.7.4 verified).
#   JAVA=/path/to/java TLA2TOOLS_JAR=/path/to/tla2tools.jar bash check.sh
# Defaults: `java` on PATH, ~/.cache/tla2tools/tla2tools.jar.
# TLC runs in a temp dir so the repo tree is never dirtied.
set -uo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
JAVA="${JAVA:-java}"
JAR="${TLA2TOOLS_JAR:-$HOME/.cache/tla2tools/tla2tools.jar}"

command -v "$JAVA" >/dev/null 2>&1 || { echo "SPEC-SKIP: no java runtime (set JAVA)"; exit 2; }
[ -f "$JAR" ] || { echo "SPEC-SKIP: tla2tools.jar not found at $JAR (set TLA2TOOLS_JAR)"; exit 2; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
cp "$DIR"/BookingAdmission.tla "$DIR"/BookingAdmission.cfg \
   "$DIR"/BookingAdmissionNaive.tla "$DIR"/BookingAdmissionNaive.cfg "$WORK"/
cd "$WORK" || exit 1

MAIN_OUT="$("$JAVA" -cp "$JAR" tlc2.TLC -config BookingAdmission.cfg BookingAdmission 2>&1)"
MAIN_EXIT=$?
echo "$MAIN_OUT" | grep -q "Model checking completed. No error has been found." || {
  echo "SPEC-FAIL: BookingAdmission did not complete clean (exit $MAIN_EXIT)"
  echo "$MAIN_OUT" | tail -8
  exit 1
}
[ "$MAIN_EXIT" = "0" ] || { echo "SPEC-FAIL: BookingAdmission exit=$MAIN_EXIT"; exit 1; }
echo "SPEC-OK: BookingAdmission clean ($(echo "$MAIN_OUT" | grep -o '[0-9]* states generated' | head -1))"

NAIVE_OUT="$("$JAVA" -cp "$JAR" tlc2.TLC -config BookingAdmissionNaive.cfg BookingAdmissionNaive 2>&1)"
NAIVE_EXIT=$?
echo "$NAIVE_OUT" | grep -q "Invariant NoDoubleBooking is violated" || {
  echo "SPEC-FAIL: BookingAdmissionNaive did not violate (the model lost its teeth)"
  exit 1
}
[ "$NAIVE_EXIT" != "0" ] || { echo "SPEC-FAIL: BookingAdmissionNaive exited 0"; exit 1; }
echo "SPEC-OK: BookingAdmissionNaive violates as expected (negative control)"
