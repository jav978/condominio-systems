---
title: Auditoría Inmutable
description: "Bitácora de solo lectura de todas las operaciones críticas del sistema."
---

**Ruta:** `/app/auditoria` · **Roles con acceso:** `SUPER_ADMIN`, `ADMIN`, `BOARD`

![Auditoría inmutable](/ayuda/capturas/09-admin-auditoria.png)

## Descripción general de la interfaz
Ofrece trazabilidad total de cada operación sensible realizada dentro del condominio. Ningún usuario puede editar ni borrar entradas de esta bitácora.

## Funcionalidades y casos de uso

| Caso de Uso | Cómo se ejecuta | Detalles y Validaciones |
| --- | --- | --- |
| **Consultar eventos de auditoría** | Tabla cronológica ordenada del más reciente al más antiguo. | Registra actor (usuario y rol), acción ejecutada, entidad afectada, marca de tiempo y datos antes/después. |
| **Filtrar por tipo de acción o entidad** | Controles de búsqueda y filtro superiores. | Facilita revisar específicamente emisiones de cuotas, conciliaciones de pagos, anulaciones de gastos o cambios de configuración. |
