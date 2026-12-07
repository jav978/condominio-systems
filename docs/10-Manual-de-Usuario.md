# Manual de Usuario — CondominioSystems

Guía práctica de operación diaria para administradores, juntas de condominio y propietarios.

---

## 1. Acceso al Sistema

- **Aplicación Web (local):** `http://localhost:4000`
- **Portal de Propietarios:** `http://localhost:4000/portal`
- **Inicio de sesión:** ingresa tu correo y contraseña en `/login`. Si administras más de un condominio, puedes cambiar el edificio activo desde el selector superior del panel.

### Roles disponibles
| Rol | Alcance |
| --- | --- |
| **SUPER_ADMIN / ADMIN** | Gestión completa: unidades, personas, gastos, facturación, cobranza, correos y configuración. |
| **CONSULTA / JUNTA** | Lectura de estados de cuenta, morosidad, reportes y bitácora de auditoría. |
| **PROPIETARIO** | Acceso al Portal del Propietario para ver sus cuotas, pagar con QR bancario y descargar recibos. |

---

## 2. Módulos del Panel Administrativo (`/app`)

### 2.1 Dashboard (`/app`)
Resumen financiero en tiempo real: saldo recaudado, cartera pendiente, tasa de morosidad, últimos pagos y accesos rápidos.

### 2.2 Unidades y Alícuotas (`/app/unidades`)
- Registra apartamentos, oficinas, locales o estacionamientos con su **código**, **piso**, **tipo**, **alícuota (%)** y cargos no comunes (factura vencida, consumo de agua).
- El indicador superior valida que la suma total de alícuotas se mantenga en **100.000 %**.
- Desde el botón de recibo de cada fila puedes previsualizar y exportar el **Recibo Individual en PDF** (con logotipo y marca de agua del condominio) o **Excel**.

### 2.3 Personas — CRM (`/app/personas`)
- Directorio unificado de **Propietarios / Residentes** y **Proveedores**.
- Registra el correo principal verificado para habilitar la ingesta automática de comprobantes y el envío de avisos de cobro.

### 2.4 Finanzas (`/app/finanzas`)
1. **Gastos Comunes:** registra egresos (o créditos/descuentos marcando la casilla correspondiente). Los gastos no facturados pueden anularse.
2. **Períodos y Cuotas:** crea el período mensual (etiqueta, año, mes, vencimiento y % de fondo de reserva) y pulsa **Emitir cuotas** para distribuir el monto según la alícuota de cada unidad.
3. **Pagos y Conciliación:** verifica pagos reportados por propietarios o importa extractos bancarios en CSV.

### 2.5 Morosidad y Cobranza (`/app/morosidad`)
- Consulta la cartera vencida por unidad (USD y Bs.), guarda snapshots históricos y exporta el **Reporte de Morosidad en PDF** con marca de agua.
- **Gestión por unidad:** abre el detalle de una unidad para registrar promesas de pago (con fecha de compromiso), notas de gestión o regularizaciones.
- **Avisos por correo:** envía recordatorios individuales o masivos y consulta el historial de envíos en la pestaña *Correos*.

### 2.6 Bandeja, Avisos, Auditoría y Configuración
- **Bandeja (`/app/bandeja`):** correos y comprobantes recibidos automáticamente por el worker.
- **Avisos (`/app/avisos`):** comunicados visibles para todos los propietarios en el portal.
- **Auditoría (`/app/auditoria`):** registro inmutable de acciones críticas.
- **Configuración (`/app/configuracion`):** logotipo del condominio (usado en encabezados y marcas de agua de los PDFs), cuentas bancarias (25 bancos de Venezuela para QR de Pago Móvil) y parámetros de correo.

---

## 3. Portal del Propietario (`/portal`)
- Consulta de saldo actual y cuotas pendientes en USD y Bs.
- **Pago con QR bancario:** genera el código QR con los datos de Pago Móvil del condominio.
- Descarga de recibos en PDF con marca de agua oficial.

---

## 4. Validaciones y Estabilidad
- **Validaciones en tiempo real:** los formularios resaltan en rojo los campos obligatorios o fuera de rango debajo de cada entrada al perder el foco o al pulsar *Guardar*.
- **Protección ante errores:** el sistema captura excepciones de red, servidor y renderizado mostrando un aviso claro sin perder tu sesión ni mostrar pantallas en blanco.

---

## 5. Operación Local (Comandos Rápidos)
```bash
# Levantar infraestructura + API + Worker + Web
bash scripts/dev-launcher.sh --full

# Ver estado de puertos
pnpm dev:status

# Detener entorno local
pnpm dev:stop
```
