---
title: Personas (CRM)
description: "Directorio de propietarios, inquilinos y proveedores con correos verificados para ingesta automática."
---

**Ruta:** `/app/personas` · **Roles con acceso:** `SUPER_ADMIN`, `ADMIN`, `STAFF`, `BOARD`

![Módulo de Personas CRM](/ayuda/capturas/04-admin-personas.png)

## Descripción general de la interfaz
Centraliza los datos de contacto y correos verificados de todas las personas naturales y jurídicas vinculadas al condominio.

## Funcionalidades y casos de uso

| Caso de Uso | Cómo se ejecuta | Detalles y Validaciones |
| --- | --- | --- |
| **Filtrar directorio** | Pestañas superiores: **Todos**, **Propietarios / Residentes** y **Proveedores**. | Consulta en tiempo real filtrando por `is_supplier`. |
| **Registrar persona o proveedor** | Formulario superior → botón **`+ Registrar`**. | Valida inline: **Nombre / Razón social** obligatorio y **Correo (ingesta)** con formato email válido. |
| **Marcar como proveedor** | Casilla **Es proveedor**. | Registra el contacto como persona jurídica (`LEGAL`) con razón social en `company_name`. |
| **Habilitar ingesta automática** | Campo **Correo (ingesta)**. | El correo guardado se registra en `person_emails`; cuando el Worker IMAP recibe facturas o comprobantes desde esa dirección, los clasifica automáticamente sin pasar por cuarentena. |
