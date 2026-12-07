---
title: 3. Cierre de Sesión y Seguridad
description: Cómo cerrar sesión correctamente y qué protecciones aplica el sistema ante errores.
---

![Regreso a pantalla de inicio tras cierre de sesión](/ayuda/capturas/16-logout.png)

## Cómo cerrar sesión

- **Panel administrativo (`/app`):** haz clic en el ícono de salida (`Cerrar sesión`) ubicado en la esquina inferior izquierda, junto a tu nombre y rol.
- **Portal del Propietario (`/portal`):** haz clic en el botón **Cerrar sesión** en la esquina superior derecha.

## Qué ocurre al cerrar sesión

1. El cliente notifica a la API para revocar el `sid` activo en Redis y limpiar el refresh token.
2. Se limpia el estado local (`localStorage` y store de autenticación) y se redirige a `/login`.
3. Cualquier pestaña abierta o intento de volver atrás con el navegador queda bloqueado por el middleware de autenticación.

## Resiliencia y manejo de errores

- **Validaciones inline:** los formularios muestran el error exacto debajo de cada campo antes de enviar datos inválidos.
- **Captura global de excepciones:** tanto el frontend (pantalla de respaldo y avisos `toast`) como la API y el Worker capturan errores inesperados para evitar pantallas en blanco o caídas del servicio.
- **Protección anti-fraude (`clockGuard`):** cualquier alteración del reloj del servidor superior a 2 minutos bloquea mutaciones financieras con código `403`.
