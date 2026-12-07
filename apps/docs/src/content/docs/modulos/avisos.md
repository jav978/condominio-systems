---
title: Avisos y Comunicados
description: "Publicación y gestión de comunicados oficiales visibles para los propietarios."
---

**Ruta:** `/app/avisos` · **Roles con acceso:** `SUPER_ADMIN`, `ADMIN`, `BOARD`

![Avisos y comunicados](/ayuda/capturas/08-admin-avisos.png)

## Descripción general de la interfaz
Canal oficial de comunicación entre la administración/junta y todos los residentes del condominio.

## Funcionalidades y casos de uso

| Caso de Uso | Cómo se ejecuta | Detalles y Validaciones |
| --- | --- | --- |
| **Publicar nuevo comunicado** | Formulario superior (**Título del aviso** + **Contenido**) → botón de publicar. | Ambos campos son obligatorios; una vez publicado aparece inmediatamente en el Portal del Propietario (`/portal`). |
| **Consultar historial de avisos** | Listado cronológico inferior. | Permite verificar comunicados anteriores con fecha de publicación y contenido completo. |
