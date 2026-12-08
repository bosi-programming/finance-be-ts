#!/usr/bin/env bash
set -euo pipefail

engine="${CONTAINER_ENGINE:-docker}"
containerfile="${1:-Containerfile}"
postgres_image="docker.io/library/postgres:17-alpine"
run_id="finance-image-check-$$"
tag="localhost/${run_id}:latest"
net="${run_id}-net"
db="${run_id}-db"
app="${run_id}-app"

cleanup() {
  "$engine" rm -f "$app" "$db" >/dev/null 2>&1 || true
  "$engine" network rm "$net" >/dev/null 2>&1 || true
  "$engine" rmi -f "$tag" >/dev/null 2>&1 || true
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  "$engine" logs "$app" 2>&1 | tail -n 40 >&2 || true
  exit 1
}

pass() {
  echo "PASS: $*"
}

"$engine" build -f "$containerfile" -t "$tag" .

uid="$("$engine" run --rm --entrypoint id "$tag" -u)"
[ "$uid" != "0" ] || fail "container runs as root"
pass "container runs as uid $uid"

"$engine" run --rm --entrypoint test "$tag" -x node_modules/.bin/prisma \
  || fail "node_modules/.bin/prisma missing from the image"
pass "node_modules/.bin/prisma present"

"$engine" network create "$net" >/dev/null
"$engine" run -d --name "$db" --network "$net" \
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=finance \
  "$postgres_image" >/dev/null

for _ in $(seq 1 60); do
  if "$engine" exec "$db" pg_isready -h 127.0.0.1 -U postgres -d finance >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
"$engine" exec "$db" pg_isready -h 127.0.0.1 -U postgres -d finance >/dev/null \
  || fail "postgres did not become ready"

"$engine" run -d --name "$app" --network "$net" \
  -e DATABASE_URL="postgresql://postgres:postgres@${db}:5432/finance" \
  -e PUBLIC_URL=http://localhost:3000 \
  -e CORS_ORIGIN=http://localhost:5173 \
  -e SMTP_HOST=localhost -e SMTP_PORT=1025 -e SMTP_SECURITY=none \
  -e SMTP_FROM=finance@localhost \
  "$tag" >/dev/null

status=""
for _ in $(seq 1 90); do
  if [ "$("$engine" inspect -f '{{.State.Running}}' "$app")" != "true" ]; then
    fail "container exited before /health answered"
  fi
  status="$("$engine" exec "$app" node -e \
    "fetch('http://127.0.0.1:3000/health').then(r => console.log(r.status)).catch(() => console.log(0))" \
    2>/dev/null || true)"
  [ "$status" = "200" ] && break
  sleep 1
done
[ "$status" = "200" ] || fail "/health answered ${status:-nothing}, want 200"
pass "/health answered 200"

expected="$(find prisma/migrations -mindepth 2 -maxdepth 2 -name migration.sql | wc -l | tr -d ' ')"
applied="$("$engine" exec "$db" psql -U postgres -d finance -tAc \
  "select count(*) from _prisma_migrations where finished_at is not null and rolled_back_at is null" \
  2>/dev/null || true)"
[ "$applied" = "$expected" ] \
  || fail "applied ${applied:-no} migrations, want $expected"
pass "applied $applied of $expected migrations"
