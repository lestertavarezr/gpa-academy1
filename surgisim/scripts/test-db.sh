#!/usr/bin/env bash
# Runs the RLS tests against DATABASE_URL, or against a throwaway local cluster.
# The database must be empty: the tests create the schema.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -z "${DATABASE_URL:-}" ]]; then
  bin="$(pg_config --bindir 2>/dev/null || ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"
  dir="$(mktemp -d)"
  as_pg=()
  if [[ $EUID -eq 0 ]]; then
    chown postgres "$dir"
    as_pg=(runuser -u postgres --)
  fi
  trap '"${as_pg[@]}" "$bin/pg_ctl" -D "$dir/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
  "${as_pg[@]}" "$bin/initdb" -D "$dir/data" -U postgres --auth=trust >/dev/null
  "${as_pg[@]}" "$bin/pg_ctl" -D "$dir/data" -l "$dir/log" -w -o "-k $dir -c listen_addresses=''" start >/dev/null
  export DATABASE_URL="postgresql://postgres@localhost/postgres?host=$dir"
fi

npx vitest run tests/db
