#!/usr/bin/env bash
set -euo pipefail
: "${RUNNER_TEMP:?GitHub runner temporary directory required}"
jar="$RUNNER_TEMP/tla2tools-1.7.4.jar"
curl --fail --silent --show-error --location \
  https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar --output "$jar"
printf '%s  %s\n' 936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88 "$jar" |
  sha256sum --check -
printf 'TLA2TOOLS_JAR=%s\n' "$jar" >>"$GITHUB_ENV"
