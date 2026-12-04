# 4. App Flow & Operational Navigation
## CondominioSystems v0.1 (Alfa)
### Flujos de Usuario, Diagramas de Secuencia y Matriz de Acciones

---

## 1. Mapa de Navegación General

```mermaid
graph TD
    Start([Usuario ingresa]) --> CheckAuth{"¿Access token válido o refresh posible?"}
    CheckAuth -- No --> Login["/login"]
    Login -->|Credenciales correctas| Auth["POST /authentication"]
    Login -->|Olvidé mi contraseña| Forgot["/recuperar"]
    Forgot --> Reset["/restablecer?token=…"]
    Reset --> Login
    Auth --> RoleCheck{"¿Rol?"}
    CheckAuth -- Sí --> RoleCheck

    RoleCheck -- "ADMIN / BOARD / STAFF / SUPER_ADMIN" --> Tenant{"¿Más de un condominio?"}
    Tenant -- Sí --> Select["/seleccionar-condominio"]
    Tenant -- No --> Admin
    Select --> Admin["Layout Administrativo /app"]

    RoleCheck -- "OWNER / RESIDENT" --> Portal["Portal del Residente /portal"]

    Admin --> Inicio["/app · Inicio"]
    Admin --> Bandeja["/app/bandeja · Documentos entrantes"]
    Admin --> Fin["/app/finanzas"]
    Fin --> Gastos["/app/finanzas/gastos"]
    Fin --> Periodos["/app/finanzas/periodos"]
    Fin --> Pagos["/app/finanzas/pagos"]
    Fin --> Estados["/app/finanzas/estados-cuenta"]
    Admin --> Unidades["/app/unidades"]
    Admin --> Personas["/app/personas · CRM"]
    Admin --> Mant["/app/mantenimiento"]
    Admin --> Avisos["/app/avisos"]
    Admin --> Eventos["/app/eventos"]
    Admin --> Reportes["/app/reportes"]
    Admin --> Usuarios["/app/usuarios"]
    Admin --> Config["/app/configuracion"]
    Admin --> Audit["/app/auditoria"]

    Portal --> PSaldo["/portal · Mi saldo y recibos"]
    Portal --> PPago["/portal/pagos/reportar"]
    Portal --> PAvisos["/portal/avisos"]
    Portal --> PTickets["/portal/tickets"]
```

---

## 2. Flujos Operativos

### A. Autenticación con refresh token rotativo

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant Web as Nuxt 4
    participant API as Feathers API
    participant R as Redis
    participant DB as PostgreSQL

    U->>Web: Ingresa correo y contraseña
    Web->>API: POST /authentication {strategy: local}
    API->>R: Verifica rate limit (IP + correo)
    API->>DB: Busca usuario activo y compara bcrypt
    alt Credenciales inválidas
        API->>R: Incrementa intentos fallidos (bloqueo a los 5)
        API-->>Web: 401 genérico
    else Válidas
        API->>R: Guarda refresh token (familia, TTL 7 días)
        API->>DB: audit_logs(LOGIN), users.last_login_at
        API-->>Web: accessToken (15 min) + cookie httpOnly refresh
        Web->>Web: Pinia guarda usuario, membresías y condominio activo
    end
    Note over Web,API: Cuando el access token expira
    Web->>API: POST /auth-management {action: refresh} (cookie)
    API->>R: Valida y rota el token (si se reutiliza uno viejo, revoca la familia)
    API-->>Web: Nuevo accessToken + nueva cookie
```

---

### B. Ingesta de facturas por correo (Excel y PDF) — flujo central del CRM

```mermaid
sequenceDiagram
    autonumber
    actor P as Propietario
    participant MB as Buzón IMAP
    participant W as Worker (BullMQ)
    participant S3 as MinIO / S3
    participant DB as PostgreSQL
    participant API as Feathers API
    actor A as Administrador

    P->>MB: Envía correo con factura.xlsx / factura.pdf
    W->>MB: mail-poll (IDLE o cada 60 s) obtiene mensajes nuevos por UID
    W->>DB: inbound_emails (message_id único, idempotente)
    W->>W: Identifica condominio (alias +slug del destinatario)
    W->>DB: Busca remitente en person_emails (verificados)
    alt Remitente desconocido o SPF/DKIM fallido
        W->>DB: status = QUARANTINED
    else Remitente conocido
        W->>DB: Vincula person_id y unidades de la persona
    end
    loop Cada adjunto permitido (xlsx, xls, csv, pdf ≤ 15 MB)
        W->>W: Valida MIME real, hash SHA-256 (evita duplicados) y antivirus
        W->>S3: Guarda el archivo en un bucket privado
        W->>W: document-parse: Excel según plantilla, PDF con extracción de texto
        W->>DB: inbound_documents (parsed_data JSON, confianza, errores)
    end
    W->>API: Publica evento para la bandeja
    API-->>A: Socket.io "inbound-documents created" (contador de la bandeja)
    A->>API: Revisa, corrige campos, asigna unidad/categoría
    alt Aprobar
        A->>API: PATCH /inbound-documents/:id {action: approve}
        API->>DB: TX: crea expense o payment (REPORTED) + audit_log
        API->>MB: (opcional) Correo de acuse al propietario
    else Rechazar
        A->>API: PATCH {action: reject, reason}
        API->>DB: status = REJECTED + audit_log
    end
```

**Reglas clave:**
- **Idempotencia**: `message_id` y `sha256` del adjunto son únicos por condominio; reprocesar no duplica.
- **Nunca automático**: ningún documento afecta saldos sin la aprobación de un `ADMIN`.
- **Reintentos**: hasta 5 con backoff exponencial; después pasa a `FAILED` y se puede reprocesar manualmente desde la bandeja.

---

### C. Generación de período y cuotas por alícuota

```mermaid
sequenceDiagram
    autonumber
    actor A as Administrador
    participant Web as Nuxt 4
    participant API as Feathers API
    participant DB as PostgreSQL
    participant W as Worker

    A->>Web: Finanzas › Períodos › "Nuevo período" (Nov-2026)
    Web->>API: POST /billing-periods {year, month, due_date}
    A->>Web: Selecciona gastos aprobados y la regla de distribución
    Web->>API: PATCH {action: preview}
    API->>DB: Suma gastos × alícuota por unidad (redondeo bancario)
    API-->>Web: Tabla de previsualización (unidad, alícuota, monto, ajuste de redondeo)
    A->>Web: Confirma "Emitir cuotas"
    Web->>API: PATCH {action: issue}
    API->>DB: TX SERIALIZABLE: INSERT charges + ledger_entries, gastos → BILLED, período → ISSUED
    API->>W: Encola mail-send (recibo PDF por unidad)
    W->>DB: Genera recibos PDF y los envía a los propietarios
    API-->>Web: Socket.io "billing-periods patched" (progreso)
```

---

### D. Reporte y verificación de pago

```mermaid
sequenceDiagram
    autonumber
    actor P as Propietario
    actor A as Administrador
    participant API as Feathers API
    participant DB as PostgreSQL

    alt Desde el portal
        P->>API: POST /payments {unit_id, amount, method, reference, comprobante}
    else Desde el correo (flujo B)
        API->>DB: payment REPORTED creado al aprobar el documento
    end
    API->>DB: payments.status = REPORTED
    API-->>A: Socket.io "payments created"
    A->>API: PATCH /payments/:id {action: verify}
    API->>DB: TX: status VERIFIED, aplica FIFO a charges abiertos (payment_allocations), ledger_entries (abono), charges → PAID/PARTIAL
    API->>DB: audit_log
    API-->>P: Correo con recibo de pago (PDF)
```

---

### E. Generación de reportes (PDF / Excel)

```mermaid
sequenceDiagram
    autonumber
    actor A as Administrador
    participant API as Feathers API
    participant Q as Redis / BullMQ
    participant W as Worker
    participant S3 as MinIO

    A->>API: POST /reports {type: DELINQUENCY, format: XLSX, filters}
    API->>Q: Encola report-xlsx (jobId)
    API-->>A: 202 {reportId, status: QUEUED}
    W->>Q: Toma el trabajo
    W->>W: Consulta la vista SQL y construye el XLSX (exceljs) o PDF (pdfmake)
    W->>S3: Sube el archivo (TTL de 7 días)
    W->>API: Marca el reporte READY
    API-->>A: Socket.io "reports patched" con URL firmada (5 min)
    A->>S3: Descarga el archivo
```

---

## 3. Matriz de Acciones por Botón y Ruteo

| Pantalla | Elemento UI | Acción | Resultado |
|---|---|---|---|
| `/login` | "Iniciar sesión" | `POST /authentication` | Redirige a `/app`, `/seleccionar-condominio` o `/portal` según el rol |
| `/login` | "¿Olvidaste tu contraseña?" | Navega | `/recuperar` → `POST /auth-management {action: forgot}` (respuesta genérica) |
| Topbar | Selector de condominio | Cambia el tenant activo | Recarga stores, reingresa a canales Socket.io y muestra el Inicio del condominio |
| Topbar | "Cerrar sesión" | `DELETE /authentication` | Revoca el refresh token, limpia Pinia y desconecta el socket → `/login` |
| `/app` | Tarjeta "Documentos por revisar" | Clic | `/app/bandeja?status=PENDING_REVIEW` |
| `/app` | Tarjeta "Morosidad" | Clic | `/app/finanzas/estados-cuenta?filter=overdue` |
| `/app/bandeja` | Fila de documento | Clic / `J` `K` | Abre el panel de detalle con vista previa |
| `/app/bandeja` | "Aprobar" (`A`) | `PATCH {action: approve}` | Crea el gasto o pago y pasa al siguiente documento |
| `/app/bandeja` | "Rechazar" (`R`) | Modal con motivo → `PATCH {action: reject}` | Documento en `REJECTED` y acuse opcional al remitente |
| `/app/bandeja` | "Reasignar remitente" | Busca una persona del CRM | Vincula la persona y saca el documento de cuarentena |
| `/app/finanzas/gastos` | "Nuevo gasto" | Drawer con formulario y adjunto | `POST /expenses` |
| `/app/finanzas/periodos` | "Nuevo período" | Asistente de 3 pasos | `POST` → `PATCH preview` → `PATCH issue` |
| `/app/finanzas/pagos` | "Verificar" | `PATCH {action: verify}` | Aplica el pago a las cuotas y actualiza el saldo |
| `/app/unidades` | "Importar desde Excel" | Dropzone y mapeo | `POST /units` (lote) con reporte de errores por fila |
| `/app/personas` | "Nuevo propietario" | Formulario (pantalla Stitch Registro) | `POST /people` + `POST /unit-memberships` |
| `/app/personas/:id` | "Registrar interacción" | Modal | `POST /crm-interactions` |
| `/app/avisos` | "Publicar y enviar" | Confirmación | `POST /announcements` → encola `mail-send` segmentado |
| Cualquier listado | "Exportar PDF" / "Exportar Excel" | `POST /reports` | Toast "Generando…" y descarga automática al quedar listo |
| `/portal` | "Reportar pago" | Formulario con comprobante | `POST /payments` en estado `REPORTED` |
| `/portal` | "Descargar recibo" | `GET /files/:id` | URL firmada del PDF del recibo |

---

## 4. Matriz de Permisos (RBAC) — resumen

| Recurso | SUPER_ADMIN | ADMIN | BOARD | STAFF | OWNER | RESIDENT |
|---|---|---|---|---|---|---|
| Condominios | CRUD | R/U (propio) | R | — | — | — |
| Unidades y personas | CRUD | CRUD | R | R | R (propias) | R (propia) |
| Bandeja de correo | R | CRUD | R | — | — | — |
| Gastos | R | CRUD | R + aprobar | — | R (resumen) | — |
| Períodos y cuotas | R | CRUD | R | — | R (propias) | — |
| Pagos | R | CRUD + verificar | R | — | C (reportar) + R (propios) | — |
| Reportes | ✔ | ✔ | ✔ | — | Estado de cuenta propio | — |
| Mantenimiento | R | CRUD | R | CRU | C + R (propios) | C + R (propios) |
| Avisos y eventos | R | CRUD | R | R | R | R |
| Usuarios, configuración y auditoría | CRUD | CRUD (propio condominio) | R (auditoría) | — | — | — |

*C = crear, R = leer, U = actualizar, D = eliminar. Todo acceso está limitado al `condominium_id` de la membresía activa.*
