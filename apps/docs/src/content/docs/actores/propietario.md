---
title: Actor — Propietario / Residente (OWNER)
description: Uso del Portal del Propietario, consultas de deuda, pago con QR y recibos PDF.
---

El actor **OWNER / RESIDENT** accede exclusivamente al **Portal del Propietario** (`/portal`). Por seguridad RBAC (`CU-11`), cualquier intento de navegar a rutas administrativas (`/app/**`) redirige automáticamente a `/portal`.

## Portal del Propietario (`/portal`)

![Portal del Propietario](/ayuda/capturas/15-owner-portal.png)

## Qué puede hacer el Propietario en su ciclo de vida
1. **Autenticarse** en `/login` con el correo registrado en el condominio.
2. **Consultar su estado de cuenta:** ver cuotas pendientes, vencidas y pagadas tanto en **USD** como en **Bs.** a tasa BCV vigente.
3. **Pagar con QR bancario:** visualizar los datos de Pago Móvil (25 bancos de Venezuela) y escanear el código QR para realizar y reportar su pago.
4. **Descargar recibos en PDF:** cada recibo incluye el membrete y la marca de agua del condominio.
5. **Leer avisos oficiales** publicados por la administración o la junta.
6. **Cerrar sesión** de forma segura al terminar.
