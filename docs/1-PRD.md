# 1. Product Requirement Document (PRD)
## CondominioSystems v0.1 (Alfa)
### Plataforma Integral de Gestión, Control Financiero y CRM para Condominios Residenciales y Corporativos

---

## 1. Visión General del Producto

**CondominioSystems** es una plataforma web multi-condominio diseñada para digitalizar la administración de **edificios residenciales, torres de oficinas, centros comerciales y conjuntos mixtos**. Un mismo despliegue puede gestionar varios condominios de forma aislada (multi-tenant), cada uno con sus unidades, propietarios, finanzas y comunicaciones.

El sistema resuelve los principales problemas de la administración de condominios:
- **Recepción caótica de facturas y soportes**: hoy las facturas y comprobantes llegan por correo en Excel y PDF y se transcriben a mano. CondominioSystems **lee un buzón de correo dedicado**, extrae los adjuntos, los asocia al propietario/unidad que los envía y los deja en una **bandeja de revisión** para que el administrador los apruebe con un clic.
- **Cálculo y distribución de gastos comunes**: distribución automática por **alícuota** (porcentaje de participación), partes iguales o consumo, por período de facturación.
- **Control de cobranza y morosidad**: estado de cuenta por unidad, antigüedad de saldos, recargos por mora configurables y recordatorios.
- **Relación con propietarios e inquilinos (CRM)**: ficha única de cada persona, historial de interacciones, documentos, solicitudes y comunicaciones.
- **Transparencia**: reportes en **PDF y Excel** con membrete del condominio y un **Portal del Residente** donde cada propietario consulta su saldo y sus recibos.

> [!NOTE]
> Esta versión **Alfa** sirve para validar la experiencia visual y el flujo central: autenticación → estructura del condominio → ingesta de facturas por correo → cuotas → pagos → reportes. Ver el alcance exacto en la §6.

---

## 2. Objetivos Principales del Sistema

1. **Estructura del condominio**
   - Registro de condominios de tipo `RESIDENTIAL`, `OFFICE`, `COMMERCIAL` o `MIXED`.
   - Jerarquía física: Condominio → Torre/Bloque → Piso → Unidad (`APARTMENT`, `OFFICE`, `COMMERCIAL_UNIT`, `PARKING`, `STORAGE`).
   - Alícuota por unidad con validación de que la suma por condominio sea 100 %.

2. **CRM de propietarios, inquilinos y proveedores**
   - Ficha de persona (natural o jurídica) con varias unidades, varios correos y teléfonos.
   - Relaciones Unidad–Persona con rol (`OWNER`, `CO_OWNER`, `TENANT`, `AUTHORIZED`) y vigencia.
   - Bitácora de interacciones (llamada, correo, reunión, nota), etiquetas y seguimiento.

3. **Ingesta de facturas por correo electrónico (Excel y PDF)**
   - Buzón dedicado por condominio (p. ej. `facturas+torre-negrin@dominio.com`) leído por IMAP.
   - Identificación del remitente contra los correos registrados de propietarios y proveedores; los remitentes desconocidos van a cuarentena.
   - Parseo de Excel (`.xlsx`, `.xls`, `.csv`) con plantillas de mapeo de columnas y extracción de texto de PDF.
   - Bandeja de revisión: **Pendiente → En revisión → Aprobado / Rechazado**; nada se contabiliza sin aprobación humana.

4. **Finanzas del condominio**
   - Gastos (facturas de proveedores) clasificados por categoría y fondo (operativo, reserva, extraordinario).
   - Períodos de facturación mensuales con cierre, generación de **recibos/cuotas por unidad** y distribución por alícuota.
   - Registro y conciliación de pagos (transferencia, depósito, efectivo, tarjeta, pago móvil) con comprobante adjunto.
   - Estado de cuenta por unidad, morosidad, recargos e intereses configurables.
   - Multimoneda configurable (moneda base + moneda de referencia con tasa del día).

5. **Operación y comunidad**
   - **Mantenimiento**: tickets con prioridad, responsable, estado y fotos.
   - **Avisos**: comunicados segmentados por condominio, torre o rol, enviados por correo.
   - **Eventos y áreas comunes**: calendario y reservas de áreas.

6. **Reportes y analítica**
   - Dashboard con KPIs: recaudación del mes, % de cobranza, morosidad, gastos por categoría, tickets abiertos.
   - Exportación **PDF** (membrete, firmas) y **Excel** (`.xlsx` con fórmulas y formato) de todos los listados financieros.

7. **Seguridad, auditoría y trazabilidad**
   - Autenticación JWT con refresh token rotativo, RBAC por condominio y 2FA opcional (obligatorio para administradores en v1.0).
   - Bitácora inmutable de auditoría de toda acción financiera o de configuración.

---

## 3. Perfiles de Usuario (User Personas)

### A. Superadministrador de Plataforma (`SUPER_ADMIN`)
- **Rol**: opera la instancia; crea condominios y asigna administradores.
- **Necesidades**: vista global, gestión de tenants y salud del sistema.

### B. Administrador del Condominio (`ADMIN`) — *usuario principal del CRM*
- **Rol**: la persona que administra toda la información: estructura, personas, facturas entrantes, cuotas, pagos, avisos y reportes.
- **Necesidades**: bandeja de facturas eficiente, acciones masivas, reportes listos para la asamblea, alertas de morosidad.

### C. Junta de Condominio / Tesorero (`BOARD`)
- **Rol**: supervisa la gestión, aprueba gastos extraordinarios y revisa reportes.
- **Necesidades**: acceso de solo lectura a finanzas, aprobación de gastos por encima de un umbral.

### D. Personal Operativo (`STAFF`)
- **Rol**: conserjería, vigilancia y mantenimiento.
- **Necesidades**: gestionar tickets de mantenimiento y registrar novedades desde el móvil.

### E. Propietario (`OWNER`)
- **Rol**: dueño de una o varias unidades; envía facturas o comprobantes por correo y paga sus cuotas.
- **Necesidades**: ver saldo, descargar recibos, reportar pagos, abrir tickets y leer avisos desde el Portal del Residente.

### F. Inquilino / Residente (`RESIDENT`)
- **Rol**: ocupa una unidad sin ser dueño.
- **Necesidades**: avisos, eventos, reservas y tickets; ve las finanzas solo si el propietario lo autoriza.

---

## 4. Requerimientos Funcionales por Módulo

| Módulo | Funcionalidades Clave | Alfa |
|---|---|---|
| **Autenticación y Seguridad** | Login con correo y contraseña, refresh token rotativo, recuperación de contraseña, bloqueo tras intentos fallidos, RBAC por condominio, cambio de condominio activo, cierre de sesión. | ✅ |
| **Condominios y Estructura** | CRUD de condominios, torres, pisos y unidades; alícuotas con validación al 100 %; importación masiva de unidades desde Excel. | ✅ |
| **CRM — Personas** | Fichas de propietarios, inquilinos y proveedores; varios correos (usados para identificar remitentes); relaciones con unidades; bitácora de interacciones; etiquetas. | ✅ |
| **Bandeja de Correo / Documentos Entrantes** | Lectura IMAP, extracción de adjuntos, antivirus, identificación del remitente, parseo de Excel/PDF, revisión y aprobación, reprocesamiento y cuarentena. | ✅ |
| **Finanzas — Gastos** | Facturas de proveedores (manuales o desde la bandeja), categorías, fondos, adjuntos y aprobación de la junta por umbral. | ✅ |
| **Finanzas — Cuotas y Recibos** | Períodos de facturación, distribución por alícuota, partes iguales o monto fijo, cuotas extraordinarias, emisión y envío por correo. | ✅ (básico) |
| **Finanzas — Pagos y Cobranza** | Registro y reporte de pagos, conciliación, aplicación a recibos (FIFO), estado de cuenta, morosidad, recargos. | ✅ (básico) |
| **Reportes** | Estado de cuenta, relación de gastos, morosidad, recaudación y cierre de período en PDF y Excel. | ✅ (3 reportes) |
| **Dashboard (Inicio)** | KPIs financieros y operativos y accesos rápidos. | ✅ |
| **Avisos** | Comunicados segmentados y envío por correo. | ✅ |
| **Mantenimiento** | Tickets, prioridades, asignación, fotos e historial. | 🔶 Beta |
| **Eventos y Reservas** | Calendario, áreas comunes y reservas con reglas. | 🔶 Beta |
| **Portal del Residente** | Saldo, recibos, reporte de pagos, tickets y avisos. | 🔶 Beta |
| **Usuarios y Auditoría** | Gestión de usuarios e invitaciones; visor de bitácora. | ✅ |
| **Configuración** | Membrete, moneda, tasas, recargos, plantillas de correo y de mapeo Excel, buzón IMAP. | ✅ |

---

## 5. Requerimientos No Funcionales (Robustez, Escalabilidad, Seguridad)

| Atributo | Requerimiento |
|---|---|
| **Seguridad** | Cumplimiento con OWASP ASVS nivel 2; contraseñas con bcrypt (coste ≥ 12); JWT de corta duración (15 min) y refresh rotativo (7 días) revocable en Redis; rate limiting; cabeceras seguras (Helmet, CSP); validación estricta de toda entrada; aislamiento por `condominium_id` en cada consulta. |
| **Privacidad** | Datos personales cifrados en tránsito (TLS) y documentos en almacenamiento privado con URLs firmadas de corta duración; mínimo privilegio por rol. |
| **Integridad financiera** | Montos en `NUMERIC(14,2)`, nunca `float`; operaciones contables en transacciones ACID; registros financieros inmutables (las correcciones se hacen con asientos de reverso); numeración correlativa sin huecos. |
| **Escalabilidad** | API sin estado escalable horizontalmente; trabajos pesados (correo, parseo, PDF y Excel) en workers con colas BullMQ sobre Redis; caché de lecturas frecuentes; paginación obligatoria. |
| **Disponibilidad y recuperación** | Health checks en cada contenedor; respaldo diario de PostgreSQL con `pg_dump` y retención de 30 días; RPO ≤ 24 h y RTO ≤ 4 h en Alfa. |
| **Observabilidad** | Logs estructurados (Pino) con `requestId`, métricas básicas y registro de errores. |
| **Usabilidad** | Español por defecto (i18n preparado), modo claro y oscuro, responsive y accesible (WCAG 2.1 AA). |

---

## 6. Alcance de la Versión Alfa

**Incluye:** login, recuperación de contraseña y RBAC; un condominio de demostración (Torre Negrín) con estructura y unidades; CRM de personas; ingesta de correo IMAP con parseo de Excel y PDF y bandeja de revisión; registro de gastos; generación de un período con cuotas por alícuota; registro de pagos; dashboard; avisos; tres reportes (estado de cuenta, relación de gastos, morosidad) en PDF y Excel; modo claro y oscuro; despliegue local con Docker.

**No incluye (Beta o v1.0):** pasarelas de pago en línea, Portal del Residente completo, reservas, tickets con fotos, 2FA, OCR de PDFs escaneados, notificaciones push o WhatsApp, facturación fiscal electrónica.

---

## 7. Criterios de Éxito (KPIs del Producto)

- **Procesamiento de facturas por correo**: de la llegada del correo a la bandeja de revisión en < 2 minutos; ≥ 90 % de los Excel con plantilla se parsean sin intervención.
- **Tiempo de cierre de período**: generar cuotas de un condominio de 200 unidades en < 10 segundos.
- **Precisión financiera**: 0 diferencias entre la suma de cuotas emitidas y el total de gastos distribuidos (redondeo controlado por ajuste en la última unidad).
- **Rendimiento de la API**: p95 < 200 ms en lecturas paginadas y < 400 ms en escrituras transaccionales.
- **Reportes**: un PDF o Excel de 1.000 filas generado en < 5 segundos.
- **Seguridad**: 0 vulnerabilidades altas o críticas en `pnpm audit` y en el escaneo de imágenes antes de cada release a `main`.

---

## 8. Supuestos y Preguntas Abiertas

| # | Tema | Supuesto actual | Por confirmar |
|---|---|---|---|
| 1 | Contenido de los correos | Los propietarios envían **facturas o comprobantes** (gastos que adelantaron, comprobantes de pago o facturas de servicios) en Excel o PDF. | ¿Son facturas de gastos del condominio, comprobantes de pago de cuotas o ambos? ¿Hay un formato de Excel estándar? |
| 2 | Buzón | Un buzón IMAP (Gmail o Workspace con contraseña de aplicación, u otro proveedor). | Proveedor y cuenta. |
| 3 | Moneda | Moneda base configurable (USD en el demo, según las pantallas de Stitch). | ¿Moneda local y fuente de la tasa de cambio? |
| 4 | Infraestructura | Se reutilizan los contenedores `postgres_db` y `redis_cache` de la red `local_dev_network` (stack en `Desarrollo2026/Docker`), con la base `condominio_systems` y la DB 3 de Redis. | ✅ Confirmado. |
| 5 | Fiscalidad | Sin facturación electrónica fiscal en Alfa. | País y requisitos fiscales. |
