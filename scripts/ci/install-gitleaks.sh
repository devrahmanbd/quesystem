#!/usr/bin/env bash
set -euo pipefail
: "${RUNNER_TEMP:?GitHub runner temporary directory required}"
version=8.24.2
asset="gitleaks_${version}_linux_x64.tar.gz"
directory="$RUNNER_TEMP/que-tools"
mkdir -p "$directory"
cd "$directory"
curl --fail --silent --show-error --location \
  "https://github.com/gitleaks/gitleaks/releases/download/v$version/$asset" --output "$asset"
printf '%s  %s\n' fa0500f6b7e41d28791ebc680f5dd9899cd42b58629218a5f041efa899151a8e "$asset" |
  sha256sum --check -
tar -xzf "$asset" gitleaks
printf '%s\n' "$directory" >>"$GITHUB_PATH"
