# 9. Catálogo de Casos de Uso y Estándar de Control de Versiones (Git)
## CondominioSystems v0.1 (Alfa)

---

## 1. Casos de Uso Principales por Actor

| ID | Caso de Uso | Actor Principal | Precondición | Resultado Esperado |
|---|---|---|---|---|
| **CU-01** | Iniciar sesión con sesión única | Todos los roles | Usuario activo en `users` | Emite JWT con `sid` único en Redis (revoca sesiones anteriores), carga membresías y redirige a la capa del rol. |
| **CU-02** | Configurar estructura y alícuotas | `ADMIN` | Condominio creado | Registra torres y unidades; valida suma exacta al `100.000000 %`. |
| **CU-03** | Registrar propietarios, inquilinos y proveedores (CRM) | `ADMIN`, `STAFF` | Condominio activo | Crea ficha en `people` + correos verificados en `person_emails` para ingesta automática. |
| **CU-04** | Ingesta automática de facturas Excel/PDF por correo | Sistema (Worker IMAP) | Cuenta IMAP y `import_templates` | Descarga adjuntos seguros, identifica remitente, parsea datos y los coloca en `PENDING_REVIEW` (o `QUARANTINED` si el remitente es desconocido). |
| **CU-05** | Revisar y aprobar documento en Bandeja | `ADMIN` | Documento en `PENDING_REVIEW` | Valida datos extraídos y aprueba o rechaza con motivo obligatorio; auditoría inmutable. |
| **CU-06** | Registrar gasto y validar umbral de junta | `ADMIN`, `BOARD` | Categoría y fondo creados | Asigna correlativo `GST-YYYY-NNNNNN`; si supera el umbral, exige aprobación de `BOARD`. |
| **CU-07** | Emitir período de facturación por alícuota | `ADMIN` | Alícuotas = `100 %`, gastos aprobados | Transacción `SERIALIZABLE`: genera `charges`, `charge_lines` y asientos en `ledger_entries` sin pérdida de centavos. |
| **CU-08** | Verificar pago con asignación FIFO | `ADMIN` | Pago en estado `REPORTED` | Aplica el monto a las cuotas más antiguas primero, registra `payment_allocations` y guarda excedente como saldo a favor. |
| **CU-09** | Sincronizar tasa oficial BCV (USD y EUR) | `ADMIN`, `BOARD` | Sesión activa | Consulta tasa oficial del BCV, persiste en `exchange_rates` y actualiza el ticker en tiempo real. |
| **CU-10** | Generar y descargar reportes PDF / Excel | `ADMIN`, `BOARD` | Sesión activa | Encola reporte en BullMQ, lo sube a MinIO y entrega URL firmada temporal vía `/files/:id`. |
| **CU-11** | Consultar recibos y avisos (Portal del Residente) | `OWNER`, `RESIDENT` | Sesión con rol `OWNER` | Accede exclusivamente a `/portal`; cualquier intento de entrar a `/app/**` redirige a `/portal`. |
| **CU-12** | Bloqueo anti-fraude por alteración del reloj | Sistema (`clockGuard`) | Mutación financiera | Si el reloj del SO/BIOS retrocede > 2 min respecto al *High-Water Mark*, bloquea la operación con `403`. |

---

## 2. Estándar de Control de Versiones (Git Flow Full-Stack)

- **`main`**: rama protegida de producción y releases etiquetados (`v0.1.0-alpha`, `v0.5.0-beta`, `v1.0.0`).
- **`develop`**: rama de integración donde converge todo el trabajo verificado.
- **`feature/<modulo>`** y **`fix/<issue>`**: ramas cortas desde `develop` con **Conventional Commits** (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
- **Verificación antes de merge a `main`**: `bash scripts/alpha-qa.sh` (`dev-check` + `typecheck` + `test` + `build` + `audit`).
