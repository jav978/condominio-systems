---
title: Morosidad y Cobranza
description: "Control de cartera vencida, exportación de reporte PDF con marca de agua, snapshots, promesas de pago y envío de avisos por correo."
---

**Ruta:** `/app/morosidad` · **Roles con acceso:** `SUPER_ADMIN`, `ADMIN` (gestión completa), `BOARD` (supervisión y PDF)

![Módulo de Morosidad y Cobranza](/ayuda/capturas/06-admin-morosidad.png)

## Descripción general de la interfaz
Permite monitorear las unidades con cuotas vencidas, documentar acuerdos de pago, emitir reportes oficiales y enviar recordatorios de cobro por correo electrónico.

## Funcionalidades y casos de uso

| Caso de Uso | Cómo se ejecuta | Detalles y Validaciones |
| --- | --- | --- |
| **Consultar cartera vencida** | Pestaña principal **Cartera Morosa**. | Muestra deuda por unidad en **USD** y **Bs.**, meses vencidos y estatus de gestión. |
| **Exportar Reporte de Morosidad en PDF** | Botón **Exportar PDF**. | Genera documento tamaño carta con `pdfmake`, tabla de saldos vencidos, totales y **marca de agua oficial** del condominio (logo o nombre en diagonal). |
| **Guardar Snapshot Histórico** | Botón **Guardar snapshot**. | Congela una fotografía contable de la morosidad a la fecha para comparativas mensuales y respaldo ante asambleas. |
| **Ver detalle y cuotas de una unidad** | Clic en la fila / botón de detalle de la unidad. | Abre el panel lateral con todas las cuotas pendientes y la bitácora cronológica de eventos. |
| **Registrar gestión / Promesa de pago** | Formulario dentro del detalle de unidad → **Guardar gestión**. | Permite elegir **Promesa de pago** (exige fecha de compromiso), **Nota de gestión** o **Regularizado**, con validación inline del detalle obligatorio. |
| **Enviar aviso de cobro individual o masivo** | Botones **Enviar aviso** (por unidad o masivo). | Encola los correos en el Worker BullMQ (`mail-send`) con límite de tasa seguro. |
| **Auditar historial de correos** | Pestaña **Correos enviados**. | Muestra estado de entrega (`SENT`, `QUEUED`, `FAILED`) y cualquier mensaje de error del servidor SMTP. |
