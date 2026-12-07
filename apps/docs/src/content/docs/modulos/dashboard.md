---
title: Dashboard Principal
description: "Indicadores financieros, barra superior, selector multi-condominio y accesos rápidos."
---

**Ruta:** `/app` · **Roles con acceso:** `SUPER_ADMIN`, `ADMIN`, `BOARD`

![Dashboard principal](/ayuda/capturas/02-admin-dashboard.png)

## Descripción general de la interfaz
El Dashboard concentra el estado operativo y financiero del condominio activo en una sola vista, permitiendo detectar desviaciones de cobranza o documentos pendientes al instante.

## Funcionalidades y casos de uso

| Acción / Elemento | Descripción detallada | Roles |
| --- | --- | --- |
| **Selector de Condominio** | Cambia el edificio activo en caliente sin cerrar sesión; recarga métricas, unidades y finanzas del condominio elegido. | Multi-condominio |
| **Ticker BCV en vivo** | Muestra la tasa oficial del BCV (USD/Bs.) utilizada para conversiones y recibos. | Todos |
| **Modo Claro / Oscuro** | Alterna la apariencia de toda la interfaz guardando la preferencia local. | Todos |
| **Campana de Bandeja** | Muestra punto rojo cuando existen documentos en estado `PENDING_REVIEW` y enlaza directo a `/app/bandeja`. | `ADMIN` |
| **Botón `+ Nuevo`** | Menú de acciones rápidas para ir directo a registrar gasto común, gestionar morosidad, crear unidad o registrar persona. | `ADMIN` |
| **Atajo `Ctrl + K` / `Cmd + K`** | Abre el buscador rápido de módulos del menú lateral. | Todos |
| **Tarjetas KPI** | Resumen de recaudación, cartera pendiente, índice de morosidad y actividad reciente. | `ADMIN`, `BOARD` |
