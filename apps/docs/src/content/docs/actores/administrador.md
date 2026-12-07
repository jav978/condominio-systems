---
title: Actor — Administrador (ADMIN / SUPER_ADMIN)
description: Ciclo de vida completo y responsabilidades del Administrador de Condominio.
---

El **Administrador** es el actor con control operativo total sobre uno o varios condominios.

## Ciclo de vida recomendado (mes a mes)

1. **Autenticación (`/login`)** y verificación del condominio activo en el selector superior.
2. **Estructura y Alícuotas (`/app/unidades`):** verificar que las alícuotas sumen `100.000 %` y actualizar cargos no comunes.
3. **Directorio CRM (`/app/personas`):** mantener actualizados correos de propietarios y proveedores.
4. **Bandeja (`/app/bandeja`):** aprobar o rechazar documentos ingresados automáticamente por correo.
5. **Finanzas (`/app/finanzas`):** cargar gastos comunes, crear el período mensual, emitir cuotas y conciliar pagos FIFO.
6. **Morosidad (`/app/morosidad`):** emitir reportes PDF con marca de agua, registrar promesas de pago y despachar avisos por correo.
7. **Comunicados (`/app/avisos`)** y **Auditoría (`/app/auditoria`)**.
8. **Cierre de sesión** al terminar la jornada.

![Vista principal del Administrador](/ayuda/capturas/02-admin-dashboard.png)

## Puntos críticos del rol
- **Bloqueo de emisión:** no se puede emitir un período si las alícuotas no suman `100 %`.
- **Umbral de junta:** gastos que exceden el tope configurado requieren aprobación del rol `BOARD`.
- **Respaldo documental:** cada recibo individual y reporte de morosidad incluye marca de agua oficial del condominio.
