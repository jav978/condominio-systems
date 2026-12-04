# 5. Backend Schema & Database Architecture
## CondominioSystems v0.1 (Alfa)
### Modelo Entidad-Relación, Especificación de Tablas (Knex / PostgreSQL 16) y Reglas de Integridad

---

## 1. Convenciones

- **Motor**: PostgreSQL 16 + PostGIS 3.4 (contenedor compartido `postgres_db`, red `local_dev_network`), base `condominio_systems`, esquema `public`, usuario `condo_app`.
- **Migraciones**: Knex (`apps/api/migrations/YYYYMMDDHHMM_nombre.ts`), siempre con `up` y `down`; nunca se edita una migración ya fusionada en `develop`.
- **Claves primarias**: `uuid` con `gen_random_uuid()` (pgcrypto); no se exponen IDs secuenciales.
- **Multi-tenant**: toda tabla de negocio tiene `condominium_id uuid NOT NULL` con FK e índice compuesto que empieza por `condominium_id`.
- **Dinero**: `numeric(14,2)`; porcentajes y alícuotas `numeric(9,6)`; tasas de cambio `numeric(18,6)`. Nunca `float`.
- **Fechas**: `timestamptz` (UTC) y `date` para fechas contables; zona horaria del condominio en `settings`.
- **Texto insensible a mayúsculas**: `citext` para correos.
- **Auditoría**: `created_at`, `updated_at` y `created_by`; *soft delete* (`deleted_at`) solo en catálogos y CRM; **los registros financieros nunca se borran** (se anulan o revierten).
- **Enums**: tipos `ENUM` de PostgreSQL (o `text` con `CHECK`) espejados en `@condo/shared`.

---

## 2. Diagrama Entidad-Relación (ERD)

```mermaid
erDiagram
    condominiums ||--o{ buildings : "tiene"
    condominiums ||--o{ units : "tiene"
    condominiums ||--o{ memberships : "da acceso"
    condominiums ||--o{ people : "registra"
    condominiums ||--o{ settings : "configura"
    users ||--o{ memberships : "pertenece"
    users ||--o| people : "es"
    buildings ||--o{ units : "agrupa"
    units ||--o{ unit_memberships : "ocupada por"
    people ||--o{ unit_memberships : "relacionada con"
    people ||--o{ person_emails : "usa"
    people ||--o{ crm_interactions : "registra"
    people ||--o{ inbound_emails : "envía"
    inbound_emails ||--o{ inbound_documents : "adjunta"
    import_templates ||--o{ inbound_documents : "parsea con"
    inbound_documents ||--o| expenses : "genera"
    inbound_documents ||--o| payments : "genera"
    expense_categories ||--o{ expenses : "clasifica"
    funds ||--o{ expenses : "carga a"
    people ||--o{ expenses : "provee"
    billing_periods ||--o{ expenses : "incluye"
    billing_periods ||--o{ charges : "emite"
    units ||--o{ charges : "debe"
    units ||--o{ payments : "abona"
    payments ||--o{ payment_allocations : "se aplica"
    charges ||--o{ payment_allocations : "recibe"
    units ||--o{ ledger_entries : "movimientos"
    units ||--o{ maintenance_tickets : "reporta"
    condominiums ||--o{ announcements : "publica"
    condominiums ||--o{ events : "agenda"
    condominiums ||--o{ reports : "genera"
    users ||--o{ audit_logs : "acciona"
    files ||--o{ inbound_documents : "almacena"
```

---

## 3. Especificación de Tablas

### A. Plataforma, Seguridad y Tenancy

**`condominiums`** — `id`, `name`, `slug` (único, usado en el alias de correo `facturas+{slug}@`), `type` (`RESIDENTIAL` · `OFFICE` · `COMMERCIAL` · `MIXED`), `tax_id`, `address`, `city`, `country`, `timezone`, `base_currency` (ISO 4217), `logo_file_id`, `is_active`, timestamps.

**`users`** — `id`, `email` (citext, único), `password_hash`, `first_name`, `last_name`, `phone`, `is_super_admin` (bool), `is_active`, `email_verified_at`, `failed_login_count`, `locked_until`, `last_login_at`, `totp_secret_enc` (v1.0), `password_changed_at`, timestamps.

**`memberships`** — `id`, `user_id` FK, `condominium_id` FK, `role` (`ADMIN` · `BOARD` · `STAFF` · `OWNER` · `RESIDENT`), `is_active`, timestamps. `UNIQUE(user_id, condominium_id)`.

**`invitations`** — `id`, `condominium_id`, `email`, `role`, `token_hash`, `expires_at`, `accepted_at`, `invited_by`.

**`audit_logs`** *(append-only)* — `id` (bigserial), `condominium_id` (nullable), `user_id`, `action` (`CREATE` · `UPDATE` · `DELETE` · `APPROVE` · `REJECT` · `LOGIN` · `LOGIN_FAILED` · `EXPORT` …), `entity`, `entity_id`, `before` jsonb, `after` jsonb, `ip`, `user_agent`, `request_id`, `created_at`. Se revoca `UPDATE/DELETE` al rol `condo_app` mediante un trigger que lanza una excepción.

> Los refresh tokens, contadores de rate limit y sesiones viven en **Redis** (`rt:{familyId}`, `rl:login:{ip}`), no en PostgreSQL.

### B. Estructura del Condominio

**`buildings`** — `id`, `condominium_id`, `name` (Torre A, Bloque 2), `code`, `floors`, timestamps. `UNIQUE(condominium_id, code)`.

**`units`** — `id`, `condominium_id`, `building_id` (nullable), `code` (p. ej. `A-12-03`), `floor`, `type` (`APARTMENT` · `OFFICE` · `COMMERCIAL_UNIT` · `PARKING` · `STORAGE` · `OTHER`), `area_m2` numeric(10,2), `aliquot` numeric(9,6), `is_active`, `notes`, timestamps. `UNIQUE(condominium_id, code)`.
- **Regla**: `SUM(aliquot)` de unidades activas = 100.000000 (validada al emitir un período; advertencia en la UI si no cuadra).

### C. CRM — Personas

**`people`** — `id`, `condominium_id`, `user_id` (nullable; enlace al acceso del portal), `kind` (`NATURAL` · `LEGAL`), `first_name`, `last_name`, `company_name`, `document_type`, `document_number`, `phone`, `mobile`, `address`, `is_supplier` (bool), `tags` text[], `notes`, timestamps, `deleted_at`. `UNIQUE(condominium_id, document_type, document_number)`. Índice GIN trigram sobre el nombre para búsqueda.

**`person_emails`** — `id`, `condominium_id`, `person_id`, `email` (citext), `is_primary`, `is_verified`, `verified_at`. `UNIQUE(condominium_id, email)`. **Es la tabla que identifica a los remitentes de correos entrantes.**

**`unit_memberships`** — `id`, `condominium_id`, `unit_id`, `person_id`, `role` (`OWNER` · `CO_OWNER` · `TENANT` · `AUTHORIZED`), `ownership_pct` numeric(5,2) (para copropietarios), `is_billing_contact` (bool), `start_date`, `end_date`. Índice parcial de vigentes (`WHERE end_date IS NULL`).

**`crm_interactions`** — `id`, `condominium_id`, `person_id`, `unit_id` (nullable), `type` (`CALL` · `EMAIL` · `MEETING` · `NOTE` · `WHATSAPP`), `subject`, `body`, `follow_up_at`, `status` (`OPEN` · `DONE`), `created_by`, timestamps.

### D. Ingesta de Correo y Documentos

**`mail_accounts`** — `id`, `condominium_id` (nullable si el buzón es compartido y se enruta por alias), `host`, `port`, `username`, `password_enc` (AES-256-GCM con clave de entorno), `mailbox`, `last_uid` bigint, `uid_validity` bigint, `is_active`, `last_polled_at`, `last_error`.

**`inbound_emails`** — `id`, `condominium_id`, `mail_account_id`, `message_id` (texto), `from_email` citext, `from_name`, `to_email`, `subject`, `received_at`, `person_id` (nullable), `auth_results` jsonb (SPF/DKIM/DMARC), `status` (`RECEIVED` · `PROCESSED` · `QUARANTINED` · `IGNORED` · `FAILED`), `raw_file_id` (EML en S3), `error`, timestamps. `UNIQUE(condominium_id, message_id)`.

**`files`** — `id`, `condominium_id`, `storage_key`, `original_name`, `mime_type`, `size_bytes`, `sha256`, `av_status` (`PENDING` · `CLEAN` · `INFECTED` · `SKIPPED`), `uploaded_by`, `created_at`.

**`import_templates`** — `id`, `condominium_id`, `name`, `doc_kind` (`EXPENSE_INVOICE` · `PAYMENT_PROOF` · `UNITS` · `PEOPLE`), `file_type` (`XLSX` · `CSV` · `PDF`), `sheet_name`, `header_row`, `column_map` jsonb (p. ej. `{ "fecha": "B", "monto": "F", "unidad": "C" }`), `pdf_rules` jsonb (expresiones regulares por campo), `match_rules` jsonb (asunto o remitente que la activan), `is_default`.

**`inbound_documents`** — `id`, `condominium_id`, `inbound_email_id` (nullable si se sube manualmente), `file_id`, `template_id` (nullable), `doc_kind`, `status` (`PENDING_PARSE` · `PARSED` · `PENDING_REVIEW` · `APPROVED` · `REJECTED` · `FAILED` · `QUARANTINED`), `parsed_data` jsonb (normalizado: proveedor, número, fecha, líneas, total, moneda, unidad), `confidence` numeric(4,3), `parse_errors` jsonb, `person_id`, `unit_id`, `reviewed_by`, `reviewed_at`, `reject_reason`, `result_entity` (`expense` · `payment`), `result_id`, `attempts`, timestamps. `UNIQUE(condominium_id, file_id)` e índice `(condominium_id, status, created_at desc)`.

### E. Finanzas

**`funds`** — `id`, `condominium_id`, `name` (Operativo, Reserva, Extraordinario), `code`, `is_default`.

**`expense_categories`** — `id`, `condominium_id`, `name`, `code`, `parent_id`, `distribution_default` (`ALIQUOT` · `EQUAL` · `FIXED` · `NONE`).

**`expenses`** — `id`, `condominium_id`, `number` (correlativo interno `GST-2026-000123`), `supplier_id` → people, `supplier_invoice_number`, `category_id`, `fund_id`, `description`, `issue_date`, `due_date`, `currency`, `exchange_rate`, `subtotal`, `tax_amount`, `total`, `total_base` (en moneda base), `distribution` (`ALIQUOT` · `EQUAL` · `FIXED` · `NONE`), `status` (`DRAFT` · `PENDING_APPROVAL` · `APPROVED` · `BILLED` · `VOID`), `approved_by`, `approved_at`, `billing_period_id` (nullable), `source_document_id` → inbound_documents, `attachment_file_id`, `created_by`, timestamps. `UNIQUE(condominium_id, supplier_id, supplier_invoice_number)` para evitar facturas duplicadas.

**`billing_periods`** — `id`, `condominium_id`, `year`, `month`, `label`, `issue_date`, `due_date`, `status` (`OPEN` · `PREVIEWED` · `ISSUED` · `CLOSED`), `total_expenses`, `total_charged`, `reserve_pct` numeric(5,2), `late_fee_rule` jsonb, `issued_by`, `issued_at`, `closed_at`. `UNIQUE(condominium_id, year, month)`.

**`charges`** (recibos o cuotas) — `id`, `condominium_id`, `number` (`REC-2026-11-000045`), `billing_period_id` (nullable para cargos sueltos), `unit_id`, `type` (`ORDINARY` · `EXTRAORDINARY` · `LATE_FEE` · `ADJUSTMENT` · `OTHER`), `description`, `aliquot_applied`, `amount`, `amount_paid`, `balance` (columna generada `amount - amount_paid`), `due_date`, `status` (`PENDING` · `PARTIAL` · `PAID` · `OVERDUE` · `VOID`), `pdf_file_id`, timestamps. Índice `(condominium_id, unit_id, status, due_date)`.

**`charge_lines`** — `id`, `charge_id`, `expense_id` (nullable), `description`, `amount` (desglose del recibo por gasto).

**`payments`** — `id`, `condominium_id`, `number` (`PAG-2026-000078`), `unit_id`, `payer_person_id`, `method` (`TRANSFER` · `DEPOSIT` · `CASH` · `CARD` · `MOBILE_PAYMENT` · `CHECK` · `OTHER`), `bank_reference`, `paid_at` date, `currency`, `exchange_rate`, `amount`, `amount_base`, `status` (`REPORTED` · `VERIFIED` · `REJECTED` · `VOID`), `proof_file_id`, `source_document_id`, `verified_by`, `verified_at`, `reject_reason`, timestamps. `UNIQUE(condominium_id, method, bank_reference)` cuando hay referencia (evita reportar dos veces el mismo pago).

**`payment_allocations`** — `id`, `payment_id`, `charge_id`, `amount`. La suma por pago es ≤ `payments.amount_base`; el excedente queda como saldo a favor (`ledger_entries` tipo `CREDIT_BALANCE`).

**`ledger_entries`** (libro auxiliar por unidad, append-only) — `id` (bigserial), `condominium_id`, `unit_id`, `entry_date`, `type` (`CHARGE` · `PAYMENT` · `LATE_FEE` · `ADJUSTMENT` · `REVERSAL` · `CREDIT_BALANCE`), `ref_entity`, `ref_id`, `debit`, `credit`, `description`, `created_by`, `created_at`. El **estado de cuenta** es la suma acumulada (`debit - credit`) por unidad.

**`exchange_rates`** — `id`, `condominium_id`, `date`, `from_currency`, `to_currency`, `rate`, `source`. `UNIQUE(condominium_id, date, from_currency, to_currency)`.

### F. Operación y Comunidad

**`maintenance_tickets`** — `id`, `condominium_id`, `number`, `unit_id` (nullable para áreas comunes), `reported_by_person_id`, `title`, `description`, `category`, `priority` (`LOW` · `MEDIUM` · `HIGH` · `URGENT`), `status` (`OPEN` · `IN_PROGRESS` · `ON_HOLD` · `RESOLVED` · `CLOSED`), `assigned_to_user_id`, `due_at`, `resolved_at`, timestamps. Tabla `ticket_comments` (comentarios y adjuntos).

**`announcements`** — `id`, `condominium_id`, `title`, `body` (Markdown saneado), `audience` jsonb (`{roles:[], building_ids:[]}`), `channels` (`IN_APP`, `EMAIL`), `published_at`, `expires_at`, `pinned`, `created_by`. Tabla `announcement_deliveries` (estado de envío por persona).

**`common_areas`**, **`events`**, **`reservations`** *(Beta)* — áreas con reglas (capacidad, horario, costo) y reservas con `tstzrange` y una restricción `EXCLUDE USING gist` para impedir solapamientos.

### G. Reportes y Configuración

**`reports`** — `id`, `condominium_id`, `type` (`ACCOUNT_STATEMENT` · `EXPENSE_LIST` · `DELINQUENCY` · `COLLECTION` · `PERIOD_CLOSE`), `format` (`PDF` · `XLSX`), `filters` jsonb, `status` (`QUEUED` · `RUNNING` · `READY` · `FAILED`), `file_id`, `requested_by`, `expires_at`, timestamps.

**`settings`** — `id`, `condominium_id`, `key`, `value` jsonb, `is_public`. `UNIQUE(condominium_id, key)`. Claves: `letterhead`, `late_fee` (porcentaje o fijo, días de gracia), `currency.reference`, `billing.rounding`, `mail.ack_enabled`, `ingest.auto_quarantine_unknown`.

---

## 4. Vistas SQL para Reportes

- **`v_unit_balances`**: saldo por unidad (`SUM(debit - credit)` de `ledger_entries`) más la cuota más antigua pendiente.
- **`v_delinquency_aging`**: antigüedad de saldos por unidad en tramos 0–30, 31–60, 61–90 y > 90 días.
- **`v_period_summary`**: gastos por categoría y fondo, total emitido, cobrado y % de cobranza por período.
- **`v_dashboard_kpis`**: recaudación del mes, % de cobranza, morosidad total, documentos pendientes y tickets abiertos (cacheada en Redis 60 s).

---

## 5. Reglas de Integridad y Transaccionalidad

1. **Aislamiento por condominio**: el hook `tenantScope` inyecta `condominium_id` en `create` y lo añade como filtro en `find`, `get`, `patch` y `remove`; cualquier intento de cambiarlo devuelve 403. Pruebas automatizadas cubren cada servicio. En v1.0 se añade RLS (`SET app.condominium_id` por transacción).
2. **Emisión de período (atómica)**: en una transacción `SERIALIZABLE` se bloquea el período (`SELECT … FOR UPDATE`), se valida que las alícuotas sumen 100 %, se insertan `charges`, `charge_lines` y `ledger_entries`, se marcan los gastos como `BILLED` y el período como `ISSUED`. **Redondeo**: se usa redondeo bancario a 2 decimales y la diferencia residual se asigna a la unidad con mayor alícuota, de modo que la suma de cuotas sea exactamente igual al total.
3. **Verificación de pago**: transacción que aplica el pago con FIFO sobre las `charges` abiertas (por `due_date`), crea `payment_allocations` y `ledger_entries` y actualiza `amount_paid` y `status` con bloqueo de filas. El excedente se registra como saldo a favor.
4. **Inmutabilidad financiera**: `charges`, `payments` y `ledger_entries` no se eliminan; la anulación crea un asiento `REVERSAL` y pone el estado en `VOID`, con motivo obligatorio y auditoría.
5. **Correlativos sin huecos**: tabla `sequences(condominium_id, key, year, last_value)` actualizada con `UPDATE … RETURNING` dentro de la misma transacción del documento.
6. **Idempotencia de la ingesta**: `UNIQUE(message_id)` y `UNIQUE(sha256)` por condominio; los trabajos de BullMQ usan `jobId` determinístico.
7. **Aprobación de gastos por umbral**: si `total_base` supera `settings.expense.board_approval_threshold`, el estado pasa a `PENDING_APPROVAL` y solo un `BOARD` o `ADMIN` puede aprobarlo.
8. **Período cerrado**: no se pueden modificar gastos ni cuotas de un período `CLOSED`; los ajustes se hacen como cargos de tipo `ADJUSTMENT` en un período abierto.

---

## 6. Índices Clave

| Tabla | Índice |
|---|---|
| `units` | `(condominium_id, building_id)`, `UNIQUE(condominium_id, code)` |
| `person_emails` | `UNIQUE(condominium_id, email)` |
| `inbound_documents` | `(condominium_id, status, created_at DESC)` |
| `charges` | `(condominium_id, unit_id, status, due_date)` |
| `payments` | `(condominium_id, status, paid_at DESC)`, `UNIQUE parcial (condominium_id, method, bank_reference)` |
| `ledger_entries` | `(condominium_id, unit_id, entry_date)` |
| `audit_logs` | `(condominium_id, created_at DESC)`, `(entity, entity_id)` |
| `people` | GIN `pg_trgm` sobre `first_name \|\| ' ' \|\| last_name \|\| ' ' \|\| coalesce(company_name,'')` |

---

## 7. Seeds de la Versión Alfa

- Un `SUPER_ADMIN` y un `ADMIN` de demostración (contraseñas desde variables de entorno, nunca en el código).
- Condominio **"Torre Negrín"** (`RESIDENTIAL`): 2 torres y 40 unidades con alícuotas que suman 100 %.
- 40 propietarios con correos de prueba (`@example.test`), 10 inquilinos y 6 proveedores.
- Categorías y fondos por defecto, 2 plantillas de importación de Excel (factura de gasto y comprobante de pago) y 3 meses de historial financiero simulado.
