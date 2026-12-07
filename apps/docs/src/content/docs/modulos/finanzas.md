---
title: Finanzas (Gastos, Períodos y Pagos)
description: "Ciclo financiero completo: registro de gastos y créditos, creación y emisión de períodos por alícuota y conciliación FIFO."
---

**Ruta:** `/app/finanzas` · **Roles con acceso:** `SUPER_ADMIN`, `ADMIN` (operación completa), `BOARD` (supervisión y aprobaciones)

![Módulo de Finanzas](/ayuda/capturas/05-admin-finanzas.png)

## Descripción general de la interfaz
Concentra todo el flujo contable mensual del condominio en tres pestañas secuenciales: **Gastos Comunes**, **Períodos y Cuotas** y **Pagos y Conciliación**.

## 1. Pestaña: Gastos Comunes

| Caso de Uso | Cómo se ejecuta | Detalles y Validaciones |
| --- | --- | --- |
| **Registrar gasto común** | Formulario superior → **`+ Registrar`**. | Valida inline: **Concepto** obligatorio, **Fecha** obligatoria y **Monto US$** `>= 0.01`. Asigna correlativo `GST-YYYY-NNNNNN`. |
| **Registrar crédito / descuento (-)** | Marcar casilla **Crédito / Descuento (-)** antes de guardar. | Registra el monto con signo negativo para rebajar el total común a distribuir (ej. ingresos por alquiler de áreas comunes). |
| **Anular concepto** | Ícono de papelera en la fila del gasto. | Disponible únicamente para gastos que aún no han sido facturados (`status !== 'BILLED'`). Cambia estado a `VOID` con registro en auditoría. |

## 2. Pestaña: Períodos y Cuotas

| Caso de Uso | Cómo se ejecuta | Detalles y Validaciones |
| --- | --- | --- |
| **Crear período mensual** | Formulario de período → **`+ Nuevo período`**. | Valida inline: **Etiqueta** obligatoria, **Año** (`2000–2100`), **Mes** (`1–12`), **Fecha de vencimiento** obligatoria y **% Reserva** (`0–50`). |
| **Emitir cuotas por alícuota** | Botón **Emitir cuotas** en la fila del período. | Ejecuta transacción `SERIALIZABLE`: distribuye los gastos aprobados + fondo de reserva entre todas las unidades activas sin pérdida de centavos y asienta los movimientos en `ledger_entries`. Exige suma de alícuotas igual a `100 %`. |

## 3. Pestaña: Pagos y Conciliación

| Caso de Uso | Cómo se ejecuta | Detalles y Validaciones |
| --- | --- | --- |
| **Verificar pago reportado (FIFO)** | Botón **Verificar / Conciliar** en el pago pendiente. | Aplica el monto automáticamente a las cuotas más antiguas primero (`payment_allocations`) y guarda cualquier excedente como saldo a favor de la unidad. |
| **Importar extracto bancario CSV** | Botón **Importar CSV bancario**. | Carga movimientos del banco para agilizar la conciliación masiva de transferencias y Pago Móvil. |
