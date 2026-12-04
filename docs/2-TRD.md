# 2. Technical Requirement Document (TRD)
## CondominioSystems v0.1 (Alfa)
### Especificación Técnica de Arquitectura, Stack, Infraestructura Docker y Servicios

---

## 1. Arquitectura General del Sistema

**CondominioSystems** usa un **monorepo pnpm workspaces + Turborepo** con separación por capas (Clean Architecture ligera): la lógica de negocio vive en servicios y casos de uso de dominio, y la API Feathers es solo el transporte. Los procesos pesados (correo, parseo, PDF, Excel y envíos masivos) corren en un **worker** independiente comunicado por colas en Redis.

```
+-----------------------------------------------------------------------------------+
|                                  CLIENT LAYER                                     |
|   Nuxt 4 (Vue 3 + <script setup>)  ·  Tailwind CSS  ·  Pinia  ·  VueUse           |
|   Pantallas diseñadas en Google Stitch (Proyecto 11646709293265112663)            |
|   Feathers Client tipado (REST + Socket.io)                                       |
+----------------------------------------||-----------------------------------------+
                                         ||  HTTPS REST / WSS (JSON)
+----------------------------------------vv-----------------------------------------+
|                               API LAYER (apps/api)                                |
|   Feathers v5 (Dove) sobre Koa  ·  TypeBox schemas  ·  Hooks de autorización      |
|   +---------------------------------------------------------------------------+   |
|   | Transporte: REST + Socket.io channels (aislados por condominio)          |   |
|   | Hooks: authenticate → tenantScope → authorize (RBAC) → validate → audit   |   |
|   | Servicios de dominio: Billing, Payments, Ingestion, Reports, CRM          |   |
|   | Adaptador de datos: @feathersjs/knex (PostgreSQL) + migraciones Knex      |   |
|   +---------------------------------------------------------------------------+   |
+---------------||--------------------------||----------------------||-------------+
                ||                          ||                      ||
+---------------vv-----------+   +----------vv---------+   +--------vv-------------+
|  PostgreSQL 16 (COMPART.) |   |  Redis 7 (COMPART.) |   |  Object Storage       |
|  Contenedor postgres_db   |   |  redis_cache · DB 3 |   |  MinIO (S3) en dev    |
|  BD: condominio_systems    |   |  rate limit · colas |   |  Adjuntos, PDFs, XLSX |
+----------------------------+   |  BullMQ · pub/sub   |   +-----------------------+
                                 +----------||---------+
                                            ||
+-------------------------------------------vv--------------------------------------+
|                            WORKER LAYER (apps/worker)                             |
|  BullMQ processors: mail-poll · mail-parse · document-parse · av-scan             |
|                     report-pdf · report-xlsx · mail-send · billing-generate       |
|  IMAP (imapflow) ──► mailparser ──► exceljs / pdf-parse ──► Bandeja de revisión   |
+-----------------------------------------------------------------------------------+
```

---

## 2. Stack Tecnológico

### A. Frontend (`apps/web`)
- **Framework**: **Nuxt 4** (Vue 3, Composition API, `<script setup lang="ts">`), carpeta `app/`. SSR solo para login y páginas públicas; el panel autenticado funciona como SPA (`routeRules: { '/app/**': { ssr: false } }`).
- **Estilos**: **Tailwind CSS** (`@nuxtjs/tailwindcss`) con los tokens del design system *Torre Negrín — Sky Blue* (ver doc. 3) y modo oscuro por clase (`@nuxtjs/color-mode`).
- **UI**: componentes propios en `app/components/ui` tomados de las pantallas de Stitch; iconos con `@nuxt/icon` (Material Symbols); gráficos con `vue-echarts`.
- **Estado**: Pinia (`auth`, `tenant`, `ui`) y caché de datos remotos con composables (`useFeathersFind`).
- **Cliente API**: cliente Feathers tipado (generado desde `apps/api`) + `socket.io-client`.
- **Formularios y validación**: VeeValidate + Zod (`@vee-validate/zod`).
- **i18n**: `@nuxtjs/i18n` (es por defecto).
- **Testing**: Vitest + `@nuxt/test-utils` y Playwright (E2E).

### B. Backend (`apps/api`)
- **Framework**: **FeathersJS v5 (Dove)** con Koa y TypeScript estricto.
- **Datos**: `@feathersjs/knex` + **Knex** (migraciones y seeds versionados) sobre `pg`. Las consultas complejas (reportes, estados de cuenta) usan Knex query builder y vistas SQL.
- **Validación**: `@feathersjs/schema` + **TypeBox** (validación de entrada y salida, resolvers que ocultan campos sensibles).
- **Autenticación**: `@feathersjs/authentication` + `authentication-local` (bcrypt) + estrategia JWT; refresh tokens propios en Redis; 2FA TOTP (`otplib`) en v1.0.
- **Caché, sesiones y colas**: `ioredis` y **BullMQ**.
- **Seguridad HTTP**: `koa-helmet`, CORS con lista blanca, `koa-ratelimit` (store Redis) y límite de tamaño de body.
- **Logging**: Pino (JSON) con `requestId` y redacción de campos sensibles.
- **Documentación**: OpenAPI generado (`feathers-swagger`) en `/docs`, solo en desarrollo.

### C. Worker (`apps/worker`)
- **Colas**: BullMQ (reintentos con backoff exponencial y dead-letter queue).
- **Correo entrante**: `imapflow` (IMAP IDLE + sondeo de respaldo) y `mailparser`.
- **Parseo**: `exceljs` (xlsx), `papaparse` (csv), `xlsx` (solo lectura de `.xls` antiguos), `pdf-parse` (PDF con texto). OCR (Tesseract) queda para v1.0.
- **Antivirus**: ClamAV (`clamscan`) como perfil opcional de Docker; archivos sin escanear no pasan a revisión si `AV_REQUIRED=true`.
- **Reportes**: **pdfmake** (PDF con membrete y tablas) y **exceljs** (Excel con estilos, fórmulas y autofiltro).
- **Correo saliente**: Nodemailer (SMTP) con plantillas MJML/Handlebars; **Mailpit** en desarrollo.

### D. Paquetes compartidos (`packages/*`)
- **`@condo/shared`**: enums, constantes, utilidades monetarias (`decimal.js`), esquemas Zod de formularios y tipos.
- **`@condo/config`**: configuración base de ESLint, Prettier y TSConfig.
- **`@condo/api-client`**: cliente Feathers tipado consumido por `apps/web`.

---

## 3. Estructura del Monorepo

```
condominio-systems/
├── apps/
│   ├── web/                 # Nuxt 4
│   ├── api/                 # FeathersJS v5
│   │   ├── src/
│   │   │   ├── services/    # un directorio por servicio (class, schema, hooks)
│   │   │   ├── domain/      # casos de uso: billing, payments, ingestion, reports
│   │   │   ├── hooks/       # tenantScope, authorize, audit, rateLimit
│   │   │   ├── channels.ts
│   │   │   └── app.ts
│   │   └── migrations/ · seeds/
│   └── worker/              # BullMQ processors
├── packages/ shared · config · api-client
├── docker/                  # Dockerfiles y configuración
├── docs/                    # Documentación (este directorio)
├── docker-compose.yml · docker-compose.override.yml
├── .env.example
├── turbo.json · pnpm-workspace.yaml
└── .github/workflows/ci.yml
```

---

## 4. Infraestructura Docker

### 4.1 Reutilización del servidor centralizado de desarrollo (sin duplicar contenedores)

La máquina ya ejecuta el stack **`/home/joseav978/Documentos/Desarrollo2026/Docker/docker-compose.yml`** (red `local_dev_network`). CondominioSystems **no declara servicios propios de PostgreSQL ni de Redis**; se une a esa red como externa y reutiliza:

| Recurso compartido | Contenedor | Host en la red Docker | Puerto en el host | Uso en CondominioSystems |
|---|---|---|---|---|
| PostgreSQL 16 + PostGIS 3.4 | `postgres_db` | `postgres_db` (alias `postgres`) | 5432 | Base de datos propia `condominio_systems` con el usuario `condo_app` |
| Redis 7 (AOF) | `redis_cache` | `redis_cache` (alias `redis`) | 6379 | **DB lógica 3** + prefijo de claves `condo:` (colas BullMQ con `prefix: condo:bull`) |
| pgAdmin 4 | `pgadmin_ui` | — | 5050 | Administración visual de la BD |
| Portainer | `portainer` | — | 9000 / 9443 | Gestión visual de los contenedores del proyecto |

**Aprovisionamiento de la base (una sola vez)** con el script versionado `docker/postgres/init-condominio.sql`:

```bash
# Desde la raíz del proyecto (usa el superusuario del stack centralizado)
docker exec -i postgres_db psql -U "$POSTGRES_USER" -v app_password="'$CONDO_DB_PASSWORD'" < docker/postgres/init-condominio.sql
```

```sql
-- docker/postgres/init-condominio.sql
CREATE ROLE condo_app WITH LOGIN PASSWORD :app_password;
CREATE DATABASE condominio_systems OWNER condo_app ENCODING 'UTF8' TEMPLATE template0;
\c condominio_systems
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT ALL ON SCHEMA public TO condo_app;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gist;   -- reservas sin solapamiento
```

> [!IMPORTANT]
> El stack compartido usa `requirepass` vacío en Redis y credenciales por defecto en PostgreSQL. Es aceptable **solo en local**. La app usa un usuario propio de mínimo privilegio (`condo_app`) y no el superusuario `postgres`. En staging y producción, PostgreSQL y Redis son servicios dedicados con contraseña y TLS.

> [!WARNING]
> **Conflicto de puertos**: Portainer ocupa el 9000 y Excalidraw el 8080, así que MinIO se publica en **9100/9101**. Puertos ya ocupados por el stack: 3306, 5050, 5432, 6379, 8055, 8080, 8081, 8085, 9000 y 9443.

### 4.2 Servicios propios de `docker-compose.yml` (CondominioSystems)

| Servicio | Imagen | Puerto host | Notas |
|---|---|---|---|
| `web` | `node:22-alpine` (build) | **3000** | Nuxt 4 |
| `api` | `node:22-alpine` (build) | **3030** | Feathers; `healthcheck` en `/health` (verifica PG y Redis) |
| `worker` | misma imagen que `api` | — | `node dist/worker.js`; escalable con `--scale worker=N` |
| `minio` | `minio/minio` | **9100** (API) / **9101** (consola) | bucket privado `condo-files` |
| `mailpit` | `axllent/mailpit` | **8025** (UI) / **1025** (SMTP) | solo desarrollo |
| `clamav` | `clamav/clamav` | — | `profiles: [av]` (opcional, aprox. 1,5 GB de RAM) |

```yaml
# docker-compose.yml (fragmento)
name: condominio-systems
networks:
  condo_net: {}
  shared:
    external: true
    name: local_dev_network        # red del servidor centralizado
services:
  api:
    build: { context: ., dockerfile: docker/node.Dockerfile, target: api }
    env_file: .env
    ports: ["3030:3030"]
    networks: [condo_net, shared]
    depends_on: [minio]
  worker:
    build: { context: ., dockerfile: docker/node.Dockerfile, target: worker }
    env_file: .env
    networks: [condo_net, shared]
  web:
    build: { context: ., dockerfile: docker/node.Dockerfile, target: web }
    ports: ["3000:3000"]
    networks: [condo_net]
  minio:
    image: minio/minio
    command: server /data --console-address ":9001"
    ports: ["9100:9000", "9101:9001"]
    volumes: [minio_data:/data]
    networks: [condo_net]
  mailpit:
    image: axllent/mailpit
    ports: ["8025:8025", "1025:1025"]
    networks: [condo_net]
volumes:
  minio_data: {}
```

**Requisito previo**: el stack centralizado debe estar levantado (`docker compose -f ~/Documentos/Desarrollo2026/Docker/docker-compose.yml up -d postgres redis`). Un script `scripts/dev-check.sh` verifica que `postgres_db` y `redis_cache` respondan antes de iniciar.

**Modo híbrido (recomendado para el día a día):** `pnpm dev` ejecuta `web`, `api` y `worker` de forma nativa con recarga en caliente, conectándose a `localhost:5432` y `localhost:6379`. Docker Compose del proyecto se usa para `minio` y `mailpit` y para probar las imágenes completas.

Las imágenes de producción usan build multi-stage, usuario no root, `NODE_ENV=production`, sistema de archivos de solo lectura donde sea posible y `HEALTHCHECK`.

---

## 5. Variables de Entorno (`.env.example`)

```env
# --- General ---
NODE_ENV=development
APP_URL=http://localhost:3000
API_URL=http://localhost:3030

# --- PostgreSQL (contenedor compartido postgres_db) ---
# Dentro de Docker: host postgres_db · Nativo (pnpm dev): host localhost
DATABASE_URL=postgresql://condo_app:<<secreto>>@localhost:5432/condominio_systems
CONDO_DB_PASSWORD=<<secreto>>
DATABASE_POOL_MIN=2
DATABASE_POOL_MAX=10

# --- Redis (contenedor compartido redis_cache, DB lógica 3) ---
# Dentro de Docker: redis://redis_cache:6379/3
REDIS_URL=redis://localhost:6379/3
REDIS_KEY_PREFIX=condo:

# --- Auth ---
JWT_SECRET=<<mínimo 64 caracteres aleatorios>>
JWT_ACCESS_EXPIRES_IN=15m
REFRESH_TOKEN_TTL_DAYS=7
BCRYPT_ROUNDS=12
LOGIN_MAX_ATTEMPTS=5
LOGIN_LOCK_MINUTES=15

# --- Almacenamiento S3/MinIO ---
S3_ENDPOINT=http://localhost:9100
S3_BUCKET=condo-files
S3_ACCESS_KEY=<<secreto>>
S3_SECRET_KEY=<<secreto>>
S3_SIGNED_URL_TTL=300

# --- Correo entrante (IMAP) ---
IMAP_HOST=imap.gmail.com
IMAP_PORT=993
IMAP_SECURE=true
IMAP_USER=<<buzon>>
IMAP_PASSWORD=<<app_password>>
IMAP_MAILBOX=INBOX
IMAP_POLL_SECONDS=60
INGEST_MAX_ATTACHMENT_MB=15
INGEST_ALLOWED_EXT=xlsx,xls,csv,pdf
AV_REQUIRED=false

# --- Correo saliente (SMTP) ---
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_FROM="CondominioSystems <no-reply@condominio.local>"

# --- Nuxt ---
NUXT_PUBLIC_API_URL=http://localhost:3030
NUXT_PUBLIC_WS_URL=ws://localhost:3030
```

> [!CAUTION]
> `.env` nunca se versiona; solo `.env.example`. Los secretos de producción se inyectan por el orquestador o el gestor de secretos.

---

## 6. Servicios Feathers (REST y WebSocket)

Todos los servicios, salvo `authentication` y `auth-management`, exigen JWT y aplican `tenantScope` (filtran y fuerzan `condominium_id`).

| Servicio | Métodos | Roles con escritura | Descripción |
|---|---|---|---|
| `/authentication` | `create`, `remove` | público | Login local y JWT; logout revoca el refresh token. |
| `/auth-management` | `create` | público (con rate limit) | Refresh token, recuperación y cambio de contraseña, aceptación de invitaciones. |
| `/users` | CRUD | SUPER_ADMIN, ADMIN | Usuarios y membresías por condominio. |
| `/condominiums` | CRUD | SUPER_ADMIN (crear), ADMIN (editar) | Condominios y configuración. |
| `/buildings` | CRUD | ADMIN | Torres, bloques y pisos. |
| `/units` | CRUD | ADMIN | Unidades y alícuotas; `create` acepta importación por lote. |
| `/people` | CRUD | ADMIN | CRM: propietarios, inquilinos, proveedores y contactos. |
| `/unit-memberships` | CRUD | ADMIN | Relación persona–unidad con rol y vigencia. |
| `/crm-interactions` | `find`, `get`, `create`, `patch` | ADMIN, STAFF | Bitácora CRM. |
| `/inbound-emails` | `find`, `get`, `patch` | ADMIN | Correos recibidos (solo lectura; `patch` para reasignar o descartar). |
| `/inbound-documents` | `find`, `get`, `patch` | ADMIN | Adjuntos parseados; `patch` con `action: approve` o `reject`. |
| `/import-templates` | CRUD | ADMIN | Plantillas de mapeo de columnas de Excel. |
| `/expense-categories` | CRUD | ADMIN | Catálogo de categorías de gasto. |
| `/expenses` | CRUD (sin `remove` si está contabilizado) | ADMIN, BOARD (aprobación) | Facturas de proveedores y gastos. |
| `/billing-periods` | `find`, `get`, `create`, `patch` | ADMIN | Períodos; `patch` con `action: generate`, `issue` o `close`. |
| `/charges` | `find`, `get` | sistema | Cuotas o recibos por unidad (generados). |
| `/payments` | `find`, `get`, `create`, `patch` | ADMIN, OWNER (reportar) | Pagos; `patch` con `action: verify` o `reject`. |
| `/account-statements` | `find`, `get` | lectura | Estado de cuenta calculado por unidad. |
| `/announcements` | CRUD | ADMIN | Avisos y envío por correo. |
| `/maintenance-tickets` | CRUD | ADMIN, STAFF, OWNER/RESIDENT (crear) | Mantenimiento (Beta). |
| `/events` · `/reservations` | CRUD | ADMIN, RESIDENT (reservar) | Eventos y reservas (Beta). |
| `/reports` | `create`, `get` | ADMIN, BOARD | Encola un reporte (PDF o XLSX) y devuelve el `jobId`. |
| `/files` | `get`, `create` | autenticado | URLs firmadas de subida y descarga. |
| `/dashboard` | `find` | ADMIN, BOARD | KPIs agregados (cacheados 60 s). |
| `/settings` | `find`, `patch` | ADMIN | Configuración clave-valor por condominio. |
| `/audit-logs` | `find`, `get` | ADMIN, SUPER_ADMIN | Bitácora de auditoría (solo lectura). |

---

## 7. Eventos en Tiempo Real (Socket.io Channels)

Los canales se segmentan por `condominium:{id}` y, dentro de cada uno, por rol (`condominium:{id}:admins`). Un cliente solo se une a los canales de sus membresías.

- `inbound-documents created` / `patched`: llega o se actualiza un documento en la bandeja de revisión.
- `payments created`: un propietario reportó un pago pendiente de verificación.
- `reports patched`: un reporte terminó de generarse (incluye URL firmada).
- `billing-periods patched`: progreso de la generación de cuotas.
- `announcements created`: nuevo aviso publicado.

---

## 8. Seguridad (Controles Técnicos)

| Riesgo | Control |
|---|---|
| Robo de sesión | Access JWT de 15 min en memoria; refresh token opaco y rotativo en cookie `httpOnly; Secure; SameSite=Strict` con path `/auth-management`; detección de reutilización que revoca toda la familia de tokens. |
| Fuerza bruta | Rate limit por IP y por correo (Redis), bloqueo temporal y mensajes genéricos. |
| Fuga entre condominios (IDOR) | Hook `tenantScope` obligatorio en todos los servicios, IDs UUID, pruebas automatizadas de aislamiento y, en v1.0, Row Level Security de PostgreSQL. |
| Escalada de privilegios | Hook `authorize` con matriz de permisos declarativa (CASL); resolvers que filtran campos de salida. |
| Inyección | Consultas parametrizadas de Knex; validación TypeBox con `additionalProperties: false`; operadores de query restringidos (`$regex` deshabilitado). |
| Adjuntos maliciosos | Lista blanca de extensiones y MIME real (`file-type`), límite de tamaño, ClamAV, parseo dentro del worker aislado y nunca se ejecutan macros (`.xlsm` rechazado). |
| Correo suplantado | Verificación de remitente contra correos registrados y resultados SPF/DKIM (`Authentication-Results`); remitentes desconocidos van a cuarentena; siempre hay revisión humana antes de contabilizar. |
| XSS / CSRF | CSP estricta y escape por defecto de Vue; sin `v-html` con datos de usuario; cookie SameSite. |
| Secretos | Variables de entorno, nunca en el repositorio; `gitleaks` en CI. |
| Dependencias | `pnpm audit`, Renovate y escaneo de imágenes con Trivy en CI. |

---

## 9. Rendimiento y Caché

- **Redis** como caché read-through para `dashboard` (60 s), `settings` (hasta que se modifiquen), catálogos y permisos de membresía (invalidación por evento).
- Paginación obligatoria (`$limit` máximo 100) e índices en todas las FK y en `(condominium_id, status, date)`.
- Generación de cuotas en lote con un único `INSERT ... SELECT` dentro de la transacción.
- Reportes grandes siempre asíncronos (worker) y almacenados en S3 con TTL de 7 días.
