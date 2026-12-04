# 6. Implementation Plan & Delivery Roadmap
## CondominioSystems v0.1 (Alfa)
### Plan de Implementación, Control de Versiones (Git), Fases de Desarrollo y Hoja de Ruta

---

## 1. Estrategia de Control de Versiones (Git)

El repositorio en `condominio-systems/` usa un flujo **Git Flow ligero** con dos ramas permanentes:

| Rama | Propósito | Reglas |
|---|---|---|
| **`main`** | Código estable listo para producción / releases etiquetados (`v0.1.0-alpha`, `v0.5.0-beta`, `v1.0.0`). | Solo recibe merges desde `develop` (vía `release/*`) o `hotfix/*`. Sin commits directos. |
| **`develop`** | Rama de integración continua donde converge todo el trabajo aprobado. | Recibe PRs desde `feature/*` y `fix/*` con CI verde (lint, typecheck, tests). |
| **`feature/<modulo>`** | Desarrollo de funcionalidades (ej. `feature/auth-rbac`, `feature/email-ingestion`). | Sale de `develop` y vuelve a `develop` con squash/merge. |
| **`fix/<issue>`** | Corrección de errores detectados en `develop`. | Sale de `develop` y vuelve a `develop`. |
| **`release/<version>`** | Estabilización y pruebas finales antes de publicar en `main`. | Sale de `develop`, se fusiona en `main` (con tag) y de vuelta en `develop`. |

**Convenciones obligatorias:**
- **Conventional Commits**: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`, `ci:`.
- **Hooks locales (Husky + lint-staged)**: validan formato, ESLint y mensajes de commit antes de subir.
- **CI (GitHub Actions)**: ejecuta `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm audit` y escaneo de secretos (`gitleaks`) en cada PR hacia `develop` y `main`.

---

## 2. Fases de Desarrollo — Versión Alfa (`v0.1.0-alpha`)

```
+-----------------------------------------------------------------------------------+
|  FASE 0: FUNDACIÓN, GIT, DOCKER Y BASE DE DATOS                  [COMPLETADO]      |
|  - Inicialización de ramas `main` y `develop` con documentación y `.gitignore`.   |
|  - Monorepo pnpm workspaces + Turborepo (`apps/web`, `apps/api`, `apps/worker`,   |
|    `packages/shared`, `packages/config`, `packages/api-client`).                  |
|  - `docker-compose.yml` conectado a la red externa `local_dev_network`            |
|    reutilizando `postgres_db` y `redis_cache` (DB 3), + MinIO (9100) y Mailpit.   |
|  - Script `docker/postgres/init-condominio.sql` (rol `condo_app` y BD             |
|    `condominio_systems`) + `scripts/dev-check.sh`.                                |
+-----------------------------------------------------------------------------------+
|  FASE 1: BACKEND CORE, AUTENTICACIÓN, RBAC Y MULTI-TENANCY       [COMPLETADO]      |
|  - FeathersJS v5 (Koa + Socket.io) + Knex + TypeBox + Pino + Helmet.              |
|  - Migraciones base: `condominiums`, `users`, `memberships`, `invitations`,       |
|    `audit_logs`, `settings`, `files`, `sequences`.                                |
|  - Autenticación local + JWT (15 min) + Refresh token rotativo en Redis (7 días). |
|  - Rate limiting por IP/correo, bloqueo por intentos fallidos y recuperación.     |
|  - Hooks globales: `authenticate`, `tenantScope`, `authorize` (RBAC), `audit`.    |
+-----------------------------------------------------------------------------------+
|  FASE 2: ESTRUCTURA DE CONDOMINIOS Y CRM                         [COMPLETADO]      |
|  - Migraciones y servicios: `buildings`, `units`, `people`, `person_emails`,      |
|    `unit_memberships`, `crm_interactions`.                                        |
|  - Validación de suma de alícuotas al 100 % e importación masiva de unidades.     |
|  - Seeds de demostración: Condominio "Torre Negrín" (2 torres, 40 unidades,       |
|    propietarios, proveedores y plantillas de importación).                        |
+-----------------------------------------------------------------------------------+
|  FASE 3: INGESTA DE FACTURAS POR CORREO (EXCEL Y PDF)            [COMPLETADO]      |
|  - Worker BullMQ sobre `redis_cache` (DB 3, prefijo `condo:bull`).                |
|  - Colas `mail-poll` (imapflow) y `mail-parse` (mailparser) con idempotencia.     |
|  - Identificación de remitente vía `person_emails` y cuarentena de desconocidos.  |
|  - Parseo `document-parse`: Excel/CSV (`exceljs`, `papaparse`) según              |
|    `import_templates` y texto de PDF (`pdf-parse`).                               |
|  - Servicio `inbound-documents` con acciones `approve`, `reject`, `reassign`      |
|    y notificaciones en tiempo real vía Socket.io.                                 |
+-----------------------------------------------------------------------------------+
|  FASE 4: FINANZAS (GASTOS, CUOTAS, PAGOS) Y REPORTES PDF/EXCEL   [COMPLETADO]      |
|  - Migraciones y servicios: `funds`, `expense_categories`, `expenses`,            |
|    `billing_periods`, `charges`, `charge_lines`, `payments`,                      |
|    `payment_allocations`, `ledger_entries`, `exchange_rates`, `reports`.          |
|  - Vistas SQL: `v_unit_balances`, `v_delinquency_aging`, `v_period_summary`,      |
|    `v_dashboard_kpis` (cacheada en Redis 60 s).                                   |
|  - Generación atómica de cuotas por alícuota (TX SERIALIZABLE + redondeo).        |
|  - Conciliación de pagos con aplicación FIFO a cuotas abiertas.                   |
|  - Worker de reportes: 3 reportes en PDF (`pdfmake`) y Excel (`exceljs`):         |
|    Estado de Cuenta, Relación de Gastos y Morosidad.                              |
+-----------------------------------------------------------------------------------+
|  FASE 5: FRONTEND NUXT 4, TAILWIND Y PANTALLAS STITCH            [COMPLETADO]      |
|  - Configuración de Nuxt 4 + Tailwind CSS con tokens "Torre Negrín — Sky Blue"    |
|    (Light & Dark Mode) y fuentes (Wix Madefor Display, Instrument Sans, Mono).    |
|  - Diseño en Stitch MCP de pantallas faltantes P0 (Bandeja, CRM, Períodos,        |
|    Pagos, Reportes) manteniendo consistencia con Proyecto `11646709293265112663`. |
|  - Implementación de componentes base (`AppDataTable`, `AppKpiCard`, etc.).       |
|  - Módulos Alfa: Login/Recuperación, Inicio (Dashboard), Bandeja de Documentos,   |
|    Unidades, Personas (CRM), Finanzas (Gastos, Períodos, Pagos, Estados),         |
|    Avisos, Reportes, Usuarios, Configuración y Auditoría.                         |
|  - Integración en tiempo real (Socket.io) para Bandeja, Reportes y Dashboard.     |
+-----------------------------------------------------------------------------------+
|  FASE 6: QA, SEGURIDAD Y PUBLICACIÓN DE LA VERSIÓN ALFA          [COMPLETADO]      |
|  - Tests unitarios (Vitest) de dominio financiero (alícuotas, redondeo, FIFO).    |
|  - Tests de integración de aislamiento multi-tenant (IDOR) y RBAC.                |
|  - Tests E2E (Playwright) del flujo completo: correo → bandeja → aprobación →     |
|    cuota → pago → reporte PDF/Excel.                                              |
|  - Auditoría de seguridad (`pnpm audit`, cabeceras CSP/Helmet, rate limits).      |
|  - Merge `release/0.1.0-alpha` → `main` con tag `v0.1.0-alpha`.                   |
+-----------------------------------------------------------------------------------+
```

---

## 3. Hoja de Ruta de Evolución (Post-Alfa)

### Versión Beta (`v0.5.0-beta`) — Operación Comunitaria y Portal del Residente
1. **Portal del Residente (`/portal`)**: acceso para `OWNER` y `RESIDENT` con consulta de saldo, descarga de recibos PDF, reporte de pagos con comprobante y lectura de avisos.
2. **Módulo de Mantenimiento**: tickets con prioridad, asignación a `STAFF`, comentarios y carga de fotos.
3. **Eventos y Reservas de Áreas Comunes**: calendario, reglas de uso y bloqueo contra solapamientos (`EXCLUDE USING gist`).
4. **Cálculo automático de recargos por mora**: tarea programada diaria según reglas del condominio.

### Versión 1.0 (`v1.0.0`) — Producción, Escala y Seguridad Avanzada
1. **Row Level Security (RLS)** en PostgreSQL como segunda capa de aislamiento multi-tenant.
2. **Autenticación en dos pasos (2FA / TOTP)** obligatoria para `SUPER_ADMIN` y `ADMIN`.
3. **OCR para PDFs escaneados** (Tesseract en worker aislado) y escaneo antivirus ClamAV obligatorio (`AV_REQUIRED=true`).
4. **Pasarelas de pago y conciliación bancaria**: importación de extractos bancarios (Excel/CSV/OFX) y conciliación semiautomática.
5. **Notificaciones multicanal**: WhatsApp Business API y notificaciones push (PWA).
6. **Respaldos automatizados y observabilidad**: `pg_dump` diario cifrado, métricas Prometheus/Grafana y alertas.

---

## 4. Matriz de Verificación y Control de Calidad (Alfa)

| Módulo | Pruebas Automatizadas | Pruebas Manuales / Aceptación | Estado |
|---|---|---|---|
| **Infraestructura Docker** | `dev-check.sh` valida conectividad con `postgres_db` y `redis_cache` | Levantar stack sin duplicar PG/Redis ni chocar puertos | ⏳ Pendiente |
| **Autenticación y RBAC** | Vitest: login, rotación/reuso de refresh token, bloqueo, permisos por rol | Acceder a ruta `ADMIN` con token `STAFF` → 403 | ⏳ Pendiente |
| **Aislamiento Multi-tenant** | Tests de integración: usuario del condominio A intenta leer/editar datos del B | Cambiar condominio en topbar y verificar que no se mezclen datos | ⏳ Pendiente |
| **Estructura y Alícuotas** | Vitest: suma de alícuotas = 100 %, importación de unidades | Importar 40 unidades desde Excel y validar advertencias | ⏳ Pendiente |
| **Ingesta de Correo** | Tests con correos `.eml` de prueba (Excel, PDF, remitente desconocido, duplicado) | Enviar factura real vía Mailpit/IMAP y aprobar en bandeja | ⏳ Pendiente |
| **Finanzas (Cuotas y Pagos)** | Vitest: redondeo bancario sin diferencia de centavos, asignación FIFO, inmutabilidad | Emitir período de Nov-2026, registrar pago parcial y verificar saldo | ⏳ Pendiente |
| **Reportes PDF y Excel** | Generación de buffers válidos (PDF y `.xlsx`) y descarga por URL firmada | Abrir los 3 reportes en visor PDF y Excel/LibreOffice | ⏳ Pendiente |
| **UI / Modo Claro y Oscuro** | Playwright E2E + verificación de contraste y responsive | Navegar en escritorio y móvil alternando tema Claro/Oscuro | ⏳ Pendiente |

---

## 5. Criterios de "Listo" para la Versión Alfa (Definition of Done)

- [x] Los 6 documentos de diseño aprobados y versionados en `docs/`.
- [ ] Ramas `main` y `develop` configuradas con CI operativo.
- [ ] Entorno local reproducible en un comando sobre `postgres_db` y `redis_cache` compartidos.
- [ ] Flujo completo ejecutable de punta a punta: **Login → Condominio Torre Negrín → Recepción de correo con factura Excel/PDF → Revisión y aprobación en Bandeja → Emisión de cuotas → Registro de pago → Descarga de reporte PDF y Excel**.
- [ ] Cobertura de pruebas ≥ 80 % en lógica financiera y 0 vulnerabilidades críticas/altas.
