#!/usr/bin/env bash
# scripts/deploy/migrate.sh — Host-side migration hook called by update.sh.
# Lovable Cloud/Supabase manages schema migrations via the dashboard; this
# script exists so update.sh can stay portable on self-hosted Supabase where
# operators may want to run psql -f migrations/*.sql here.
#
# Default behaviour: no-op success.
set -Eeuo pipefail
echo "migrate.sh: no host-side migrations to apply"
exit 0
