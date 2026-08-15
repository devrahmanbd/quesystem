#!/usr/bin/env bash
# Static review aid for server functions that accept a client-supplied companyId.
# This does not replace RLS or code review. It identifies candidates that need
# requireCompanyAccess() or an explicitly documented alternate authorization path.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"

printf 'Authorization-adoption candidates\n'
printf '%-58s %s\n' 'File' 'Classification'
printf '%-58s %s\n' '----' '--------------'

for file in src/lib/*.functions.ts; do
  grep -qE 'companyId[^A-Za-z_]|company_id' "$file" || continue
  if grep -qE 'requireCompanyAccess|resolveCallerCompanyId' "$file"; then
    printf '%-58s %s\n' "$file" 'central-guard-present'
  elif grep -qE 'myCompanyId\(|owner_id.*userId|owner_id.*context.userId' "$file"; then
    printf '%-58s %s\n' "$file" 'owner-resolved-review-staff-support'
  elif grep -qE 'createPublicBooking|public' "$file"; then
    printf '%-58s %s\n' "$file" 'public-path-review-rpc-or-rls'
  else
    printf '%-58s %s\n' "$file" 'manual-review-required'
  fi
done
