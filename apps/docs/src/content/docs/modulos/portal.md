---
title: Portal del Propietario
description: "Autogestión de residentes: estado de cuenta USD/Bs., pago con QR bancario, descarga de recibos PDF y avisos."
---

**Ruta:** `/portal` · **Roles con acceso:** `OWNER`, `RESIDENT`

![Portal del Propietario](/ayuda/capturas/15-owner-portal.png)

## Descripción general de la interfaz
Espacio exclusivo y aislado para propietarios y residentes. Cualquier intento de acceder a `/app/**` con rol `OWNER` redirige automáticamente de vuelta a `/portal`.

## Funcionalidades y casos de uso

| Caso de Uso | Cómo se ejecuta | Detalles y Validaciones |
| --- | --- | --- |
| **Consultar saldo y cuotas** | Panel principal del portal. | Muestra cuotas pendientes, vencidas y pagadas en **USD** y su equivalente en **Bs.** a la tasa BCV vigente. |
| **Pagar con QR bancario** | Tarjeta de datos de pago y código QR. | Permite escanear o copiar los datos de Pago Móvil / Transferencia del condominio. |
| **Descargar Recibo en PDF** | Botón de recibo en la cuota o unidad. | Descarga el PDF oficial con membrete y marca de agua del condominio. |
| **Leer avisos y comunicados** | Sección de avisos del condominio. | Marca automáticamente los comunicados leídos y destaca los nuevos. |
| **Abrir Manual de Ayuda** | Botón **Ayuda** en la barra superior. | Abre directamente la guía de Propietario en `/ayuda/actores/propietario/`. |
| **Cambiar tema / Cerrar sesión** | Botones **Claro/Oscuro** y **Salir** en el encabezado. | Revoca el token de sesión en Redis y regresa de forma segura a `/login`. |
