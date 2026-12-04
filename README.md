# CondominioSystems v0.1 (Alfa)

Sistema integral multi-condominio para la gestión, control financiero y CRM de edificios residenciales, torres de oficinas y conjuntos mixtos.

## Stack Tecnológico

- **Frontend (`apps/web`)**: Nuxt 4 + Vue 3 + Tailwind CSS (Design System *Torre Negrín — Sky Blue Light & Dark*, Google Stitch `11646709293265112663`).
- **Backend (`apps/api`)**: FeathersJS v5 (Koa + Socket.io) + Knex + TypeBox.
- **Worker (`apps/worker`)**: BullMQ sobre Redis (ingesta IMAP de facturas Excel/PDF, parseo, reportes PDF/Excel, correo SMTP).
- **Datos y Caché**: PostgreSQL 16 (contenedor compartido `postgres_db`, BD `condominio_systems`) y Redis 7 (contenedor compartido `redis_cache`, DB lógica 3).
- **Almacenamiento y Correo Dev**: MinIO (`9100/9101`) y Mailpit (`8025/1025`).

## Documentación

- [1-PRD.md](docs/1-PRD.md) — Product Requirement Document
- [2-TRD.md](docs/2-TRD.md) — Technical Requirement Document
- [3-UI-UX-Design-Brief.md](docs/3-UI-UX-Design-Brief.md) — Diseño UI/UX y tokens Stitch
- [4-App-Flow.md](docs/4-App-Flow.md) — Flujos de aplicación y RBAC
- [5-Backend-Schema-Architecture.md](docs/5-Backend-Schema-Architecture.md) — Esquema de base de datos
- [6-Implementation-Plan.md](docs/6-Implementation-Plan.md) — Plan de implementación y Git Flow

## Arranque Rápido (Desarrollo Local)

1. **Asegurar el stack centralizado de PostgreSQL y Redis**:
   ```bash
   docker compose -f ~/Documentos/Desarrollo2026/Docker/docker-compose.yml up -d postgres redis
   ```
2. **Copiar variables de entorno**:
   ```bash
   cp .env.example .env
   ```
3. **Crear la base de datos `condominio_systems` y el rol `condo_app`** (una sola vez):
   ```bash
   docker exec -i postgres_db psql -U postgres -v app_password="'change_me_db_password'" < docker/postgres/init-condominio.sql
   ```
4. **Verificar infraestructura y levantar MinIO + Mailpit**:
   ```bash
   pnpm dev:check
   pnpm docker:infra
   ```
5. **Instalar dependencias, migrar y arrancar**:
   ```bash
   pnpm install
   pnpm db:migrate
   pnpm dev
   ```

## Control de Versiones (Git Flow)

- `main`: código estable y releases etiquetados (`v0.1.0-alpha`, `v0.5.0-beta`, `v1.0.0`).
- `develop`: integración continua de funcionalidades.
- `feature/*` y `fix/*`: ramas de trabajo que salen de `develop`.
