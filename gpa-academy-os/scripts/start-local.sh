#!/usr/bin/env bash
# Levanta GPA ACADEMY OS con un solo comando: dependencias, PostgreSQL, migraciones, seed, API y web.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"

say() { printf '\033[36m▸\033[0m %s\n' "$*"; }
die() { printf '\033[31m✖\033[0m %s\n' "$*" >&2; exit 1; }

if [ -f .env ]; then set -a; . ./.env; set +a; fi
export DATABASE_URL="${DATABASE_URL:-postgres://gpa:gpa_local_dev@127.0.0.1:54329/gpa_academy}"
export API_PORT="${API_PORT:-43124}" WEB_PORT="${WEB_PORT:-43123}"
# La API solo escucha en 127.0.0.1 y la alcanza el proxy de Vite: se puede confiar en X-Forwarded-For.
export TRUST_PROXY="${TRUST_PROXY:-1}"

# --- Node ---
command -v node >/dev/null || die "Falta Node.js 22 o superior."
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || die "Se necesita Node.js 22 o superior (tienes $(node -v))."

# --- Dependencias ---
if [ ! -d node_modules ]; then say "Instalando dependencias (npm install)…"; npm install --no-audit --no-fund; fi

# --- PostgreSQL ---
db_ready() { node -e "
const pg=require('pg');const c=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:1500});
c.connect().then(()=>c.end()).then(()=>process.exit(0)).catch(()=>process.exit(1));" 2>/dev/null; }

PORT_DB="$(node -p 'new URL(process.env.DATABASE_URL).port || 5432')"
HOST_DB="$(node -p 'new URL(process.env.DATABASE_URL).hostname')"

docker_up() { docker info >/dev/null 2>&1; }

start_with_docker() {
  command -v docker >/dev/null || return 1
  if ! docker_up; then
    # Docker está instalado pero apagado. En macOS se intenta abrir Docker Desktop y se espera a que responda.
    if [ "$(uname)" = "Darwin" ] && [ -d "/Applications/Docker.app" ]; then
      say "Docker está instalado pero apagado: abriendo Docker Desktop (puede tardar hasta 2 minutos)…"
      open -a Docker >/dev/null 2>&1 || true
      for _ in $(seq 1 60); do docker_up && break; sleep 2; done
    fi
    if ! docker_up; then
      printf '\033[33m!\033[0m %s\n' "Docker está instalado pero no responde. Abre Docker Desktop, espera a que diga que está activo y vuelve a correr: npm run start:local" >&2
      return 1
    fi
  fi
  say "Levantando PostgreSQL 16 con Docker Compose…"
  docker compose up -d db >/dev/null 2>&1 || docker-compose up -d db >/dev/null 2>&1 || return 1
  for _ in $(seq 1 60); do db_ready && return 0; sleep 1; done
  return 1
}

start_with_local_postgres() {
  local bin=""
  for d in /usr/lib/postgresql/*/bin /opt/homebrew/opt/postgresql@16/bin /usr/local/opt/postgresql@16/bin; do [ -x "$d/initdb" ] && bin="$d"; done
  [ -z "$bin" ] && command -v initdb >/dev/null && bin="$(dirname "$(command -v initdb)")"
  [ -z "$bin" ] && return 1
  local data run_as=""
  if [ "$(id -u)" -eq 0 ]; then
    id postgres >/dev/null 2>&1 || return 1
    data="/var/tmp/gpa-academy-os-pg"; run_as="su postgres -s /bin/bash -c"
  else
    data="$ROOT/.data/pg"
  fi
  say "Usando PostgreSQL local ($bin) en $data, puerto $PORT_DB…"
  runpg() { if [ -n "$run_as" ]; then $run_as "$*"; else bash -c "$*"; fi; }
  if [ ! -d "$data/base" ]; then
    mkdir -p "$data"; [ -n "$run_as" ] && chown postgres "$data"
    runpg "'$bin/initdb' -D '$data' -E UTF8 --auth-local=trust --auth-host=scram-sha-256 >/dev/null"
  fi
  runpg "'$bin/pg_ctl' -D '$data' -l '$data/server.log' -o \"-p $PORT_DB -k $data -c listen_addresses=127.0.0.1\" -w start" >/dev/null || { tail -5 "$data/server.log" >&2; return 1; }
  local psql="$bin/psql -h $data -p $PORT_DB -d postgres -v ON_ERROR_STOP=1 -q"
  local su_user; su_user="$([ -n "$run_as" ] && echo postgres || id -un)"
  runpg "$psql -U $su_user -c \"DO \\\$\\\$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='gpa') THEN CREATE ROLE gpa LOGIN PASSWORD 'gpa_local_dev'; END IF; END \\\$\\\$;\"" >/dev/null
  runpg "$psql -U $su_user -tc \"SELECT 1 FROM pg_database WHERE datname='gpa_academy'\" | grep -q 1 || $psql -U $su_user -c 'CREATE DATABASE gpa_academy OWNER gpa'" >/dev/null
  db_ready
}

if db_ready; then
  say "PostgreSQL ya responde en $HOST_DB:$PORT_DB."
else
  start_with_docker || start_with_local_postgres || die "No pude levantar PostgreSQL. Opciones: abre Docker Desktop y reintenta; o instala PostgreSQL 16 (en macOS: brew install postgresql@16); o apunta DATABASE_URL a una base existente (ver .env.example)."
fi

# Los puertos de la API y la web deben estar libres (Vite usa strictPort y fallaría con un mensaje poco claro).
port_busy() { node -e "const n=require('net');const s=n.createServer();s.once('error',()=>process.exit(0));s.once('listening',()=>s.close(()=>process.exit(1)));s.listen(+process.argv[1],'127.0.0.1')" "$1"; }
for p in "$API_PORT" "$WEB_PORT"; do
  if port_busy "$p"; then die "El puerto $p ya está en uso. Cierra el programa que lo usa (¿otra copia de la app?) o cambia API_PORT/WEB_PORT en .env."; fi
done

say "Aplicando migraciones…"; npm run --silent db:migrate
say "Cargando datos de ejemplo…"; npm run --silent db:seed

say "Arrancando API (:$API_PORT) y web (:$WEB_PORT)…"
printf '\n  \033[1mGPA ACADEMY OS\033[0m  →  http://127.0.0.1:%s\n  Cuentas de ejemplo en el README (contraseña de desarrollo).\n\n' "$WEB_PORT"
exec npm run --silent dev
