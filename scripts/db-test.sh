#!/usr/bin/env bash
# Applies every migration to a fresh PostgreSQL database (with a Supabase
# stand-in) and runs the RLS / security test suite.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres scripts/db-test.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=lifekey_test
psql -v ON_ERROR_STOP=1 -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
psql -v ON_ERROR_STOP=1 -q -d $DB -f supabase/tests/00_supabase_stub.sql
for f in supabase/migrations/*.sql; do
  echo "applying $f"
  psql -v ON_ERROR_STOP=1 -q -d $DB -f "$f" 2>&1 | grep -v NOTICE || true
done
psql -v ON_ERROR_STOP=1 -d $DB -f supabase/tests/rls_test.sql 2>&1 | sed -n 's/^psql.*NOTICE:  //p; /PASSED/p; /ERROR/p'
psql -q -d postgres -c "drop database $DB"
