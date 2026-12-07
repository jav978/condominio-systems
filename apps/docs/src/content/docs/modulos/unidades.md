---
title: Unidades, Alícuotas y Recibos
description: "Alta, edición, desactivación de unidades, control del 100 % de alícuotas y exportación de recibos PDF/Excel."
---

**Ruta:** `/app/unidades` · **Roles con acceso:** `SUPER_ADMIN`, `ADMIN` (edición completa), `BOARD` y `STAFF` (consulta y recibos)

![Módulo de Unidades y Alícuotas](/ayuda/capturas/03-admin-unidades.png)

## Descripción general de la interfaz
Administra el registro maestro de apartamentos, oficinas, locales comerciales y estacionamientos, controlando su porcentaje de alícuota y cargos individuales no comunes.

## Funcionalidades y casos de uso

| Caso de Uso | Cómo se ejecuta | Detalles y Validaciones |
| --- | --- | --- |
| **Ver suma de alícuotas** | Indicador superior (`Alícuotas: XX.XXX %`). | Se muestra en verde cuando suma `100.000 %` (±0.1) y en ámbar si falta o sobra porcentaje. |
| **Crear nueva unidad** | Botón **`+ Nueva unidad`** → modal de registro. | Valida inline: **Código** obligatorio, **Alícuota** entre `0` y `100`, **Factura Vencida** y **Agua** `>= 0`. |
| **Editar unidad y cargos no comunes** | Ícono de lápiz en la fila de la unidad. | Permite actualizar piso, tipo, alícuota y cargos individuales (`nonCommonOverdue`, `nonCommonWater`). |
| **Desactivar unidad** | Ícono de papelera en la fila. | Solicita confirmación y marca `is_active: false` para excluirla de futuras emisiones sin borrar historial. |
| **Previsualizar Recibo Individual** | Ícono de recibo en la fila → abre `UnitReceiptModal`. | Muestra el desglose completo en USD y Bs., con membrete, logotipo y marca de agua sutil. |
| **Exportar Recibo en PDF** | Botón **Descargar PDF** dentro del modal de recibo. | Genera PDF tamaño carta con `pdfmake`, QR bancario (si aplica) y **marca de agua** (logo al 18% en escala de grises o nombre en diagonal). |
| **Exportar Recibo en Excel** | Botón **Exportar Excel** dentro del modal de recibo. | Descarga el detalle tabular listo para archivo contable o envío al propietario. |
