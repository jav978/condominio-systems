# 11. Protocolo de Despliegue a Producción (VPS / Cloud) y Arquitectura de Dominios

Este documento establece el estándar oficial para llevar **CondominioSystems** a producción sobre una **VPS Linux** (Ubuntu 24.04 LTS / Debian 12 con Docker Compose + Reverse Proxy TLS) o en esquema **híbrido (Vercel + VPS)**.

---

## 1. Arquitectura de Dominio Principal y Subdominios

La separación por subdominios mejora el posicionamiento SEO del sitio comercial, aísla las cookies de sesión (`HttpOnly` / `Secure`) de la aplicación transaccional y facilita el escalado independiente:

| Dominio / Subdominio | Aplicación Monorepo | Tecnología | Puerto Interno | Rol en Producción |
| :--- | :--- | :--- | :--- | :--- |
| `tudominio.com` / `www.tudominio.com` | `apps/landing` | Astro (Estático) | `4321` (o CDN) | **Dominio Principal:** Landing comercial SaaS, planes, SEO y captación de clientes. |
| `app.tudominio.com` | `apps/web` | Nuxt 4 SSR/SPA | `4000` (`3000` en contenedor) | **Subdominio App:** Panel Administrativo (`/app/*`), Login (`/login`) y Portal del Propietario (`/portal`). |
| `docs.tudominio.com` *(y/o `app.tudominio.com/ayuda/`)* | `apps/docs` | Astro Starlight | `4322` (estático) | **Subdominio Manual:** Manual de Usuario interactivo por actor (`Administrador`, `Junta`, `Operador`, `Propietario`). |
| `api.tudominio.com` | `apps/api` | FeathersJS v5 + Node 22+ | `3030` / `3040` | **Subdominio API:** REST + WebSockets, autenticación JWT + Refresh rotativo, motor contable y PDF/QR. |
| `files.tudominio.com` *(opcional)* | `minio` (`condo_minio`) | MinIO S3 | `9100` | **Almacenamiento Fiscal:** Descarga con URLs prefirmadas (`S3_SIGNED_URL_TTL=300`) de facturas y comprobantes. |
| *(Interno sin dominio público)* | `apps/worker` + `postgres` + `redis` | BullMQ + PG 16 + Redis 7 | Red privada Docker | Colas asíncronas (`mail-poll`, `document-parse`, `report-generate`, `mail-send`), BD y caché/sesiones. |

> **Nota de seguridad:** PostgreSQL (`5432`), Redis (`6379`) y la consola administrativa de MinIO (`9101`) **nunca** deben exponerse a Internet en la VPS; deben escuchar únicamente en `127.0.0.1` o dentro de la red interna de Docker (`condo_net`).

---

## 2. Registros DNS Requeridos

En el proveedor de dominio (Cloudflare, Namecheap, Route53, etc.), apuntar hacia la IP pública de la VPS (`<IP_VPS>`):

| Tipo | Nombre (Host) | Valor / Destino | Proxy / TTL |
| :--- | :--- | :--- | :--- |
| `A` | `@` | `<IP_VPS>` | Auto / 300 s |
| `CNAME` | `www` | `tudominio.com` | Auto / 300 s |
| `A` | `app` | `<IP_VPS>` | Auto / 300 s |
| `A` | `docs` | `<IP_VPS>` | Auto / 300 s |
| `A` | `api` | `<IP_VPS>` | DNS Only (si usas WebSockets directos) o Proxy con WS activo |
| `A` | `files` | `<IP_VPS>` | Auto / 300 s |

*(Si prefieres un esquema híbrido donde `tudominio.com`, `app.tudominio.com` y `docs.tudominio.com` vivan en **Vercel** usando los `vercel.json` ya incluidos en cada app, apunta esos tres a `cname.vercel-dns.com` / `76.76.21.21` y deja únicamente `api.tudominio.com` + `worker` + `redis` + `minio` en la VPS).*

---

## 3. Reverse Proxy con SSL Automático (Caddyfile en la VPS)

**Caddy** aprovisiona y renueva automáticamente los certificados TLS (Let's Encrypt) para el dominio raíz y todos los subdominios:

```caddyfile
tudominio.com, www.tudominio.com {
    root * /srv/condominio-systems/apps/landing/dist
    encode zstd gzip
    file_server
}

docs.tudominio.com {
    redir / /ayuda/ 308
    handle /ayuda/* {
        root * /srv/condominio-systems/apps/docs/dist
        # Starlight construye con base '/ayuda'
        uri strip_prefix /ayuda
        encode zstd gzip
        file_server
    }
}

app.tudominio.com {
    encode zstd gzip

    # Servir también /ayuda/* desde el mismo subdominio para enlaces relativos del sidebar
    handle_path /ayuda/* {
        root * /srv/condominio-systems/apps/docs/dist
        file_server
    }

    handle {
        reverse_proxy 127.0.0.1:4000
    }
}

api.tudominio.com {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3030
}

files.tudominio.com {
    reverse_proxy 127.0.0.1:9100
}
```

---

## 4. Variables de Entorno Críticas en Producción (`.env`)

Antes de compilar y levantar en la VPS, verificar:

```dotenv
NODE_ENV=production

# URLs públicas por subdominio
PUBLIC_APP_URL=https://app.tudominio.com/login
NUXT_PUBLIC_API_URL=https://api.tudominio.com
NUXT_PUBLIC_WS_URL=wss://api.tudominio.com
NUXT_PUBLIC_DOCS_URL=https://docs.tudominio.com/ayuda/
CORS_ORIGINS=https://app.tudominio.com,https://tudominio.com

# Desactivar botones de cuentas demo en la pantalla de login productiva
NUXT_PUBLIC_SHOW_DEMO_ACCOUNTS=false

# Seguridad JWT (mínimo 64 caracteres aleatorios criptográficos)
JWT_SECRET=<generar_con_openssl_rand_hex_64>
JWT_ACCESS_EXPIRES_IN=15m

# Base de datos y Redis
DATABASE_URL=postgresql://condo_app:<password_fuerte>@postgres_db:5432/condominio_systems
REDIS_URL=redis://redis_cache:6379/0

# Persistencia documental del ejercicio fiscal (MinIO S3)
S3_ENDPOINT=https://files.tudominio.com
S3_BUCKET=condo-files
S3_ACCESS_KEY=<usuario_minio_prod>
S3_SECRET_KEY=<clave_fuerte_minio_prod>
S3_SIGNED_URL_TTL=300
```

---

## 5. Persistencia Fiscal y Respaldos (Ejercicio Fiscal Anual)

1. **Estructura de objetos en MinIO (`condo-files`):**
   - Cada adjunto (PDF, PNG, JPG, CSV, XLSX) se almacena bajo la ruta inmutable:
     `<condominium_id>/ejercicio-<YYYY>/<categoria>/<uuid>-<nombre_archivo>`
   - El servicio `files` bloquea la eliminación física (`405 MethodNotAllowed`) y la tabla `files` posee restricción `ON DELETE RESTRICT` junto con huella `SHA-256`.
2. **Volúmenes Docker y Backups:**
   - Mantener el volumen nombrado `condo_minio_data` (o bind mount `/var/lib/condominio/minio`) incluido en respaldos diarios (`restic` / `rclone` hacia almacenamiento externo).
   - Respaldo diario automatizado de PostgreSQL: `pg_dump -Fc condominio_systems > backup-$(date +%F).dump`.

---

## 6. Política de Ramas Git (`main` vs `develop` vs `test`)

- **`main` (Producción limpia):** Código estable etiquetado por versión (`v0.1.0`, `v0.2.0`). En producción **solo** se ejecutan las migraciones (`pnpm db:migrate`), **nunca** los seeds de simulación masiva (`06`–`10`).
- **`develop` (Integración):** Rama base de desarrollo limpio previo a release.
- **`test` (Demostración / QA):** Rama con accesos rápidos de demostración para los 5 actores (`SUPER_ADMIN`, `ADMIN`, `BOARD`, `STAFF`, `OWNER`) y semilla `10_test_branch_realtime_demo.ts` para pruebas integrales y presentaciones comerciales.
