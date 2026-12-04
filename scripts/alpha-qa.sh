#!/usr/bin/env bash
set -euo pipefail

echo "=== 1/5 Verificando infraestructura compartida (postgres_db + redis_cache) ==="
bash scripts/dev-check.sh

echo "=== 2/5 Typecheck del monorepo ==="
pnpm typecheck

echo "=== 3/5 Pruebas unitarias (shared, api, worker, web) ==="
pnpm test

echo "=== 4/5 Build de producción ==="
pnpm build

echo "=== 5/5 Auditoría de vulnerabilidades (high/critical) ==="
pnpm audit --audit-level=high

echo "=== ✅ QA Alfa completado con éxito ==="
