---
title: Bandeja de Ingesta de Documentos
description: "Revisión, aprobación y rechazo de facturas y comprobantes recibidos automáticamente por correo."
---

**Ruta:** `/app/bandeja` · **Roles con acceso:** `SUPER_ADMIN`, `ADMIN`

![Bandeja de ingesta](/ayuda/capturas/07-admin-bandeja.png)

## Descripción general de la interfaz
Recibe los archivos adjuntos (PDF/Excel) procesados automáticamente por el Worker IMAP desde el correo configurado del condominio.

## Funcionalidades y casos de uso

| Caso de Uso | Cómo se ejecuta | Detalles y Validaciones |
| --- | --- | --- |
| **Revisar documentos pendientes** | Lista de elementos en estado `PENDING_REVIEW`. | Muestra remitente identificado, plantilla aplicada y montos extraídos automáticamente. |
| **Aprobar documento** | Botón **Aprobar** en la ficha del documento. | Confirma los datos extraídos y los incorpora al flujo operativo con registro inmutable en auditoría. |
| **Rechazar documento** | Botón **Rechazar**. | Exige motivo obligatorio para trazabilidad contable. |
| **Gestionar cuarentena (`QUARANTINED`)** | Pestaña / filtro de cuarentena. | Aísla correos provenientes de remitentes no registrados en Personas (CRM) hasta que el administrador los valide o descarte. |
