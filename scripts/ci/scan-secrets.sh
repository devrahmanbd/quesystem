#!/usr/bin/env bash
set -euo pipefail
umask 077
directory=tests/.artifacts
mkdir -p "$directory"
report="$(mktemp)"
trap 'rm -f "$report"' EXIT

scan_exit=0
gitleaks git --redact=100 --no-banner --report-format json --report-path "$report" || scan_exit=$?
if [[ -s "$report" ]]; then
  jq '[.[] | {RuleID, File, Commit, StartLine, Fingerprint}]' "$report" \
    >"$directory/gitleaks-fingerprints.json"
fi
exit "$scan_exit"
