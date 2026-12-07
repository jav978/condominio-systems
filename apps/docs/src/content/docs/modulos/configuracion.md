---
title: Configuración y Branding
description: "Cuentas bancarias, Pago Móvil con QR (25 bancos de Venezuela), logotipo y membrete para PDFs."
---

**Ruta:** `/app/configuracion` · **Roles con acceso:** `SUPER_ADMIN`, `ADMIN`

![Configuración del condominio](/ayuda/capturas/10-admin-configuracion.png)

## Descripción general de la interfaz
Administra los parámetros maestros del condominio que alimentan automáticamente los recibos PDF, los reportes con marca de agua, los correos y el código QR de pagos.

## Funcionalidades y casos de uso

| Caso de Uso | Cómo se ejecuta | Detalles y Validaciones |
| --- | --- | --- |
| **Configurar Transferencia / Depósito** | Bloque 1 → banco, número de cuenta, titular, RIF y correo de pagos. | Se muestra automáticamente en los recibos y en el Portal del Propietario. |
| **Configurar Pago Móvil y QR** | Bloque 2 → habilitar Pago Móvil, elegir entre los **25 bancos de Venezuela**, teléfono y cédula/RIF. | Actualiza en tiempo real la vista previa de la tarjeta QR (`PaymentQrCard`) en la columna derecha. |
| **Habilitar Efectivo US$** | Bloque 3 → activar opción y notas de horario/recepción. | Informa a los propietarios las condiciones de pago en efectivo. |
| **Configurar Membrete y Logotipo** | Formulario derecho **Membrete y Branding** → guardar. | Define el logotipo y encabezado que aparecen en los recibos PDF, reportes de morosidad y **marca de agua**. |
