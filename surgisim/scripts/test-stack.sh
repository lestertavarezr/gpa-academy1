#!/usr/bin/env bash
# Runs the account and storage tests against real Supabase services in Docker.
# Needs `npm run build` first. KEEP=1 leaves the services running.
set -euo pipefail
cd "$(dirname "$0")/.."

compose=(docker compose -p surgisim-test -f tests/stack/compose.yml)
"${compose[@]}" down -v >/dev/null 2>&1 || true
[[ -n "${KEEP:-}" ]] || trap '"${compose[@]}" down -v >/dev/null 2>&1' EXIT
"${compose[@]}" up -d --quiet-pull

token() {
  node -e '
    const { createHmac } = require("node:crypto");
    const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const body = part({ alg: "HS256", typ: "JWT" }) + "." + part({ role: process.argv[1], iss: "supabase", exp: 4102444800 });
    const key = "surgisim-test-secret-with-32-characters";
    console.log(body + "." + createHmac("sha256", key).update(body).digest("base64url"));' "$1"
}
export SUPABASE_URL=http://127.0.0.1:55421
SUPABASE_ANON_KEY="$(token anon)"
SUPABASE_SERVICE_ROLE_KEY="$(token service_role)"
export SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY
export DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55432/postgres MAIL_URL=http://127.0.0.1:55425
unset VERCEL

ready() {
  timeout 60 bash -c 'until curl -sf -o /dev/null -H "Authorization: Bearer $1" "$2"; do sleep 0.5; done' _ "$SUPABASE_SERVICE_ROLE_KEY" "$1" ||
    { "${compose[@]}" logs --tail 30; exit 1; }
}
ready "$SUPABASE_URL/auth/v1/health"
for file in supabase/migrations/*.sql; do
  "${compose[@]}" exec -T db psql -q -v ON_ERROR_STOP=1 -U postgres --single-transaction < "$file"
done
"${compose[@]}" exec -T db psql -q -U postgres -c "notify pgrst, 'reload schema'"
ready "$SUPABASE_URL/rest/v1/procedures?limit=1"

npx tsx scripts/publish-content.ts content/practice/*.json
npx playwright test -c tests/stack/playwright.config.ts --trace off "$@"
