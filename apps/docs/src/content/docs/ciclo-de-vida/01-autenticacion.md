---
title: 1. Autenticación y Sesión Única (CU-01)
description: Cómo ingresar al sistema, selección de condominio y políticas de seguridad de sesión.
---

![Pantalla de inicio de sesión](/ayuda/capturas/01-login.png)

## Elementos de la pantalla (`/login`)

| Elemento | Función | Validación / Comportamiento |
| --- | --- | --- |
| **Correo electrónico** | Identificador único del usuario (`users.email`). | Obligatorio, formato email válido. |
| **Contraseña** | Credencial personal cifrada con `bcrypt`. | Obligatoria; 5 intentos fallidos activan bloqueo temporal preventivo. |
| **Botón "Iniciar sesión"** | Envía credenciales a `/authentication`. | Emite JWT + refresh cookie HTTP-only y redirige automáticamente según el rol. |
| **Accesos demo (entorno local)** | Permite probar cada rol rápidamente sin memorizar credenciales. | Solo visible en entornos de desarrollo o demo. |

## Puntos importantes de esta etapa

1. **Sesión única por usuario (`sid` en Redis):** al iniciar sesión en un nuevo dispositivo, cualquier sesión anterior del mismo usuario se revoca automáticamente para evitar accesos simultáneos no autorizados.
2. **Enrutamiento inteligente por rol (RBAC):**
   - `SUPER_ADMIN`, `ADMIN`, `BOARD` y `STAFF` ingresan al panel administrativo (`/app`).
   - `OWNER` y `RESIDENT` ingresan exclusivamente al **Portal del Propietario** (`/portal`).
3. **Multi-condominio:** si tu usuario administra varios edificios, puedes cambiar el condominio activo en cualquier momento desde el selector superior de la barra lateral.
