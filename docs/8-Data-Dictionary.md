# 8. Diccionario de Datos (Data Dictionary)
## CondominioSystems v0.1 (Alfa) — PostgreSQL 16 (`condominio_systems`)

---

## 1. Plataforma, Seguridad y Multi-Tenancy

### `condominiums`
| Columna | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK, `gen_random_uuid()` | Identificador único del condominio (tenant) |
| `name` | `varchar(160)` | NOT NULL | Nombre comercial (ej. Torre Negrín) |
| `slug` | `varchar(80)` | NOT NULL, UNIQUE | Identificador URL y alias de correo (`facturas+{slug}@`) |
| `type` | `varchar(24)` | CHECK (`RESIDENTIAL`, `OFFICE`, `COMMERCIAL`, `MIXED`) | Clasificación del inmueble |
| `tax_id` | `varchar(60)` | — | RIF / NIT fiscal |
| `address` / `city` / `country` | `text` / `varchar` | — | Ubicación física |
| `timezone` | `varchar(64)` | DEFAULT `America/Caracas` | Zona horaria operativa |
| `base_currency` | `varchar(3)` | DEFAULT `USD` | Moneda base contable (ISO 4217) |
| `logo_file_id` | `uuid` | FK → `files.id` | Membrete para reportes PDF/Excel |
| `is_active` | `boolean` | DEFAULT `true` | Estado operativo del tenant |

### `users`
| Columna | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador del usuario |
| `email` | `citext` | NOT NULL, UNIQUE | Correo de autenticación (insensible a mayúsculas) |
| `password_hash` | `varchar(255)` | NOT NULL | Hash bcrypt (coste 12; nunca expuesto en API) |
| `first_name` / `last_name` | `varchar(100)` | NOT NULL | Nombre y apellido |
| `is_super_admin` | `boolean` | DEFAULT `false` | Acceso global de plataforma |
| `is_active` | `boolean` | DEFAULT `true` | Permite o revoca inicio de sesión |
| `failed_login_count` | `integer` | DEFAULT `0` | Contador de intentos fallidos |
| `locked_until` | `timestamptz` | — | Fecha hasta la cual la cuenta está bloqueada |
| `last_login_at` | `timestamptz` | — | Último inicio de sesión exitoso |

### `memberships`
| Columna | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador de membresía |
| `user_id` | `uuid` | FK → `users.id`, UNIQUE con `condominium_id` | Usuario |
| `condominium_id` | `uuid` | FK → `condominiums.id` | Condominio asignado |
| `role` | `varchar(24)` | CHECK (`ADMIN`, `BOARD`, `STAFF`, `OWNER`, `RESIDENT`) | Rol RBAC dentro del condominio |
| `is_active` | `boolean` | DEFAULT `true` | Estado de la membresía |

### `invitations`, `settings`, `sequences`, `files`, `audit_logs`
- **`invitations`**: `id`, `condominium_id`, `email`, `role`, `token_hash` (UNIQUE), `expires_at`, `accepted_at`, `invited_by`.
- **`settings`**: `id`, `condominium_id`, `key`, `value` (`jsonb`), `is_public`. `UNIQUE(condominium_id, key)`.
- **`sequences`**: PK `(condominium_id, key, year)`, `last_value` (`bigint`) para correlativos sin huecos (`GST`, `REC`, `PAG`).
- **`files`**: `id`, `condominium_id`, `storage_key` (UNIQUE), `original_name`, `mime_type`, `size_bytes`, `sha256`, `av_status`, `uploaded_by`.
- **`audit_logs`** *(inmutable — trigger `trg_audit_logs_immutable`)*: `id` (`bigserial`), `condominium_id`, `user_id`, `action`, `entity`, `entity_id`, `before` (`jsonb`), `after` (`jsonb`), `ip`, `user_agent`, `request_id`, `created_at`.

---

## 2. Estructura del Condominio y CRM

- **`buildings`**: `id`, `condominium_id`, `name`, `code`, `floors`. `UNIQUE(condominium_id, code)`.
- **`units`**: `id`, `condominium_id`, `building_id`, `code`, `floor`, `type` (`APARTMENT`, `OFFICE`, `COMMERCIAL_UNIT`, `PARKING`, `STORAGE`, `OTHER`), `area_m2` (`numeric(10,2)`), `aliquot` (`numeric(9,6)` — suma activa = `100.000000`), `is_active`, `notes`.
- **`people`**: `id`, `condominium_id`, `user_id`, `kind` (`NATURAL`, `LEGAL`), `first_name`, `last_name`, `company_name`, `document_type`, `document_number`, `phone`, `mobile`, `address`, `is_supplier`, `tags` (`text[]`), `deleted_at` (soft-delete). Índice GIN `pg_trgm` sobre nombre.
- **`person_emails`**: `id`, `condominium_id`, `person_id`, `email` (`citext`), `is_primary`, `is_verified`, `verified_at`. `UNIQUE(condominium_id, email)` — usado para identificar remitentes de facturas por correo.
- **`unit_memberships`**: `id`, `condominium_id`, `unit_id`, `person_id`, `role` (`OWNER`, `CO_OWNER`, `TENANT`, `AUTHORIZED`), `ownership_pct` (`numeric(5,2)`), `is_billing_contact`, `start_date`, `end_date`.
- **`crm_interactions`**: `id`, `condominium_id`, `person_id`, `unit_id`, `type` (`CALL`, `EMAIL`, `MEETING`, `NOTE`, `WHATSAPP`), `subject`, `body`, `follow_up_at`, `status` (`OPEN`, `DONE`), `created_by`.

---

## 3. Ingesta de Correo y Documentos (Excel / PDF)

- **`mail_accounts`**: `id`, `condominium_id`, `host`, `port`, `secure`, `username`, `password_enc` (AES-256-GCM), `mailbox`, `last_uid`, `uid_validity`, `is_active`, `last_polled_at`, `last_error`.
- **`inbound_emails`**: `id`, `condominium_id`, `mail_account_id`, `message_id`, `from_email`, `from_name`, `to_email`, `subject`, `received_at`, `person_id`, `auth_results` (`jsonb`), `status` (`RECEIVED`, `PROCESSED`, `QUARANTINED`, `IGNORED`, `FAILED`), `raw_file_id`, `error`. `UNIQUE(condominium_id, message_id)`.
- **`import_templates`**: `id`, `condominium_id`, `name`, `doc_kind`, `file_type` (`XLSX`, `CSV`, `PDF`), `sheet_name`, `header_row`, `column_map` (`jsonb`), `pdf_rules` (`jsonb`), `match_rules` (`jsonb`), `is_default`.
- **`inbound_documents`**: `id`, `condominium_id`, `inbound_email_id`, `file_id`, `template_id`, `doc_kind`, `status` (`PENDING_PARSE`, `PARSED`, `PENDING_REVIEW`, `APPROVED`, `REJECTED`, `FAILED`, `QUARANTINED`), `parsed_data` (`jsonb`), `confidence` (`numeric(4,3)`), `parse_errors` (`jsonb`), `person_id`, `unit_id`, `reviewed_by`, `reviewed_at`, `reject_reason`, `result_entity`, `result_id`, `attempts`.

---

## 4. Finanzas, Reportes, Tasas BCV y Avisos

- **`funds`**: `id`, `condominium_id`, `name`, `code`, `is_default`.
- **`expense_categories`**: `id`, `condominium_id`, `name`, `code`, `parent_id`, `distribution_default`.
- **`billing_periods`**: `id`, `condominium_id`, `year`, `month`, `label`, `issue_date`, `due_date`, `status` (`OPEN`, `PREVIEWED`, `ISSUED`, `CLOSED`), `total_expenses`, `total_charged`, `reserve_pct`, `late_fee_rule` (`jsonb`), `issued_by`, `issued_at`, `closed_at`.
- **`expenses`**: `id`, `condominium_id`, `number`, `supplier_id`, `supplier_invoice_number`, `category_id`, `fund_id`, `description`, `issue_date`, `due_date`, `currency`, `exchange_rate`, `subtotal`, `tax_amount`, `total`, `total_base`, `distribution`, `status` (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `BILLED`, `VOID`), `approved_by`, `approved_at`, `billing_period_id`, `source_document_id`, `attachment_file_id`, `created_by`.
- **`charges`**: `id`, `condominium_id`, `number`, `billing_period_id`, `unit_id`, `type`, `description`, `aliquot_applied`, `amount`, `amount_paid`, `balance` *(generada `amount - amount_paid`)*, `due_date`, `status` (`PENDING`, `PARTIAL`, `PAID`, `OVERDUE`, `VOID`), `pdf_file_id`.
- **`charge_lines`**: `id`, `charge_id`, `expense_id`, `description`, `amount`.
- **`payments`**: `id`, `condominium_id`, `number`, `unit_id`, `payer_person_id`, `method`, `bank_reference`, `paid_at`, `currency`, `exchange_rate`, `amount`, `amount_base`, `status` (`REPORTED`, `VERIFIED`, `REJECTED`, `VOID`), `proof_file_id`, `source_document_id`, `verified_by`, `verified_at`, `reject_reason`.
- **`payment_allocations`**: `id`, `payment_id`, `charge_id`, `amount`, `created_at`.
- **`ledger_entries`** *(inmutable — trigger `trg_ledger_entries_immutable`)*: `id` (`bigserial`), `condominium_id`, `unit_id`, `entry_date`, `type`, `ref_entity`, `ref_id`, `debit`, `credit`, `description`, `created_by`, `created_at`.
- **`exchange_rates`**: `id`, `condominium_id`, `date`, `from_currency`, `to_currency`, `rate` (`numeric(18,6)`), `source` (`BCV (Oficial)`).
- **`reports`**: `id`, `condominium_id`, `type` (`ACCOUNT_STATEMENT`, `EXPENSE_LIST`, `DELINQUENCY`, `COLLECTION`, `PERIOD_CLOSE`), `format` (`PDF`, `XLSX`), `filters` (`jsonb`), `status` (`QUEUED`, `RUNNING`, `READY`, `FAILED`), `file_id`, `error`, `requested_by`, `expires_at`.
- **`announcements`**: `id`, `condominium_id`, `title`, `body`, `audience` (`jsonb`), `channels` (`text[]`), `published_at`, `expires_at`, `pinned`, `created_by`.

---

## 5. Vistas SQL de Analítica y Reportes

| Vista | Columnas principales | Uso |
|---|---|---|
| `v_unit_balances` | `condominium_id`, `unit_id`, `unit_code`, `aliquot`, `balance`, `oldest_unpaid_due_date` | Estado de cuenta general y por unidad |
| `v_delinquency_aging` | `unit_code`, `days_1_30`, `days_31_60`, `days_61_90`, `days_over_90`, `total_overdue` | Reporte de morosidad por antigüedad |
| `v_period_summary` | `label`, `status`, `total_expenses`, `total_charged`, `total_collected`, `collection_pct` | Progreso de cobranza en el Dashboard |
| `v_dashboard_kpis` | `month_collected`, `total_overdue`, `pending_documents`, `pending_payments` | Tarjetas KPI principales (cacheadas 60 s en Redis) |
