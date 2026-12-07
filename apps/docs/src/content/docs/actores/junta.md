---
title: Actor — Junta de Condominio (BOARD)
description: Supervisión financiera, cartera morosa y auditoría para miembros de la Junta.
---

El actor **BOARD (Junta de Condominio)** tiene visibilidad financiera y de control sin poder alterar configuraciones administrativas críticas ni eliminar registros contables.

## Panel de supervisión (`/app`)

![Dashboard de Junta de Condominio](/ayuda/capturas/11-board-dashboard.png)

## Control de morosidad (`/app/morosidad`)

![Vista de morosidad para Junta](/ayuda/capturas/12-board-morosidad.png)

## Responsabilidades principales
- Revisar el desempeño de cobranza, saldos y tasa de morosidad en tiempo real.
- Aprobar gastos extraordinarios que superen el umbral definido por el condominio (`CU-06`).
- Descargar reportes PDF con marca de agua para asambleas y carteleras (`CU-10`).
- Auditar movimientos históricos en `/app/auditoria`.
- Cerrar sesión al finalizar la consulta.
