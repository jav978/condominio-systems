#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SHARED_DOCKER_COMPOSE="${HOME}/Documentos/Desarrollo2026/Docker/docker-compose.yml"
DEV_PORTS=(4000 3040 3002)

print_header() {
  echo ""
  echo "============================================================"
  echo "  CondominioSystems — Gestor de Instancias y Puertos Dev"
  echo "============================================================"
}

check_ports() {
  echo "Estado actual de puertos de desarrollo (${DEV_PORTS[*]}):"
  for port in "${DEV_PORTS[@]}"; do
    local pids=""
    if command -v lsof >/dev/null 2>&1; then
      pids=$(lsof -ti :"$port" 2>/dev/null || true)
    elif command -v fuser >/dev/null 2>&1; then
      pids=$(fuser "$port/tcp" 2>/dev/null || true)
    fi

    if [ -n "$pids" ]; then
      echo "  🔴 Puerto $port OCUPADO (PIDs: $(echo "$pids" | tr '\n' ' '))"
      for p in $pids; do
        ps -p "$p" -o pid=,comm=,args= 2>/dev/null | sed 's/^/     -> /' || true
      done
    else
      echo "  🟢 Puerto $port libre"
    fi
  done
}

free_ports() {
  pkill -f "condominio-systems.*nuxt" 2>/dev/null || true
  echo "Liberando puertos de desarrollo (${DEV_PORTS[*]})..."
  for port in "${DEV_PORTS[@]}"; do
    local pids=""
    if command -v lsof >/dev/null 2>&1; then
      pids=$(lsof -ti :"$port" 2>/dev/null || true)
    elif command -v fuser >/dev/null 2>&1; then
      pids=$(fuser "$port/tcp" 2>/dev/null || true)
    fi

    if [ -n "$pids" ]; then
      echo "  ⏹️  Deteniendo procesos en puerto $port: $(echo "$pids" | tr '\n' ' ')"
      kill -TERM $pids 2>/dev/null || true
      sleep 1
      # Forzar solo si sigue vivo
      for p in $pids; do
        if kill -0 "$p" 2>/dev/null; then
          kill -KILL "$p" 2>/dev/null || true
        fi
      done
      echo "  ✅ Puerto $port liberado."
    else
      echo "  ✅ Puerto $port ya estaba libre."
    fi
  done
}

ensure_shared_infra() {
  if [ -f "$SHARED_DOCKER_COMPOSE" ]; then
    echo "Levantando contenedores compartidos (postgres_db, redis_cache)..."
    docker compose -f "$SHARED_DOCKER_COMPOSE" up -d postgres redis
  else
    echo "⚠️  No se encontró $SHARED_DOCKER_COMPOSE; asegúrate de que postgres_db y redis_cache estén activos."
  fi
}

stop_project_containers() {
  echo "Deteniendo contenedores propios de CondominioSystems..."
  (cd "$ROOT_DIR" && docker compose down)
}

start_full() {
  free_ports
  ensure_shared_infra
  (cd "$ROOT_DIR" && docker compose up -d minio mailpit)
  echo "🚀 Iniciando CondominioSystems completo (Web :4000 · API :3040 · Worker BullMQ)..."
  (cd "$ROOT_DIR" && pnpm dev)
}

start_lite() {
  free_ports
  ensure_shared_infra
  echo "🚀 Iniciando CondominioSystems ligero (Web :4000 · API :3040)..."
  (cd "$ROOT_DIR" && pnpm --parallel --filter @condo/api --filter @condo/web dev)
}

start_infra_only() {
  ensure_shared_infra
  (cd "$ROOT_DIR" && docker compose up -d minio mailpit)
  echo "✅ Infraestructura lista (PostgreSQL :5432, Redis :6379, MinIO :9100/9101, Mailpit :8025)."
}

# Modo directo por argumento CLI
case "${1:-}" in
  --free|free)
    free_ports
    exit 0
    ;;
  --status|status)
    check_ports
    exit 0
    ;;
  --full|full)
    start_full
    exit 0
    ;;
  --lite|lite)
    start_lite
    exit 0
    ;;
  --stop|stop)
    free_ports
    stop_project_containers
    exit 0
    ;;
esac

# Menú interactivo
print_header
check_ports
echo ""
echo "Elige qué instancia deseas levantar:"
echo "  1) CondominioSystems COMPLETO (Infra + API + Worker + Frontend)"
echo "  2) CondominioSystems LIGERO   (PG/Redis + API + Frontend)"
echo "  3) Solo Infraestructura Docker (PG, Redis, MinIO, Mailpit)"
echo "  4) Solo liberar puertos (4000, 3040) y detener contenedores"
echo "  5) Salir"
echo ""
read -rp "Opción [1-5]: " choice

case "$choice" in
  1) start_full ;;
  2) start_lite ;;
  3) start_infra_only ;;
  4) free_ports; stop_project_containers ;;
  5) echo "Saliendo."; exit 0 ;;
  *) echo "Opción inválida."; exit 1 ;;
esac
