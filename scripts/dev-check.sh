#!/usr/bin/env bash
set -euo pipefail

echo "=== Verificando entorno local de CondominioSystems ==="

if ! command -v docker >/dev/null 2>&1; then
  echo "❌ Docker no está instalado o no está en PATH."
  exit 1
fi

for container in postgres_db redis_cache; do
  if docker ps --format '{{.Names}}' | grep -qx "$container"; then
    echo "✅ Contenedor compartido '$container' está corriendo."
  else
    echo "❌ Contenedor '$container' NO está activo."
    echo "   Ejecuta: docker compose -f ~/Documentos/Desarrollo2026/Docker/docker-compose.yml up -d postgres redis"
    exit 1
  fi
done

if docker network ls --format '{{.Name}}' | grep -qx "local_dev_network"; then
  echo "✅ Red compartida 'local_dev_network' encontrada."
else
  echo "❌ Red 'local_dev_network' no existe."
  exit 1
fi

if docker exec postgres_db psql -U "${POSTGRES_USER:-postgres}" -tAc "SELECT 1 FROM pg_database WHERE datname='condominio_systems'" | grep -qx "1"; then
  echo "✅ Base de datos 'condominio_systems' existe en postgres_db."
else
  echo "⚠️  Base de datos 'condominio_systems' aún no existe."
  echo "   Ejecuta: docker exec -i postgres_db psql -U postgres -v app_password=\"'\$CONDO_DB_PASSWORD'\" < docker/postgres/init-condominio.sql"
  exit 1
fi

if docker exec redis_cache redis-cli ping | grep -qx "PONG"; then
  echo "✅ Redis (redis_cache) responde PONG."
else
  echo "❌ Redis (redis_cache) no responde."
  exit 1
fi

echo "=== Todo listo para desarrollar 🚀 ==="
