# 3. UI/UX Design Brief
## CondominioSystems v0.1 (Alfa)
### Guía de Diseño Visual, Tokens de Google Stitch y Ergonomía Frontend (Nuxt 4 + Tailwind CSS)

---

## 1. Filosofía de Diseño

El diseño se basa en el design system **"Torre Negrín — Sky Blue (Light & Dark)"** del proyecto de Google Stitch **`11646709293265112663` (Condo Management Dashboard)**. El estilo es **corporativo moderno**: inspira confianza institucional y claridad financiera.

Principios:
- **Claridad financiera ante todo**: cifras con `tabular-nums` y fuente monoespaciada para montos, códigos de recibo y alícuotas; alineación a la derecha en las tablas.
- **Jerarquía por superficies**: escalones tonales (`surface` → `surface-container-low` → `surface-container-lowest`) con bordes de 1 px `outline-variant`, en lugar de sombras pesadas.
- **Estados siempre visibles**: pills de estado con color semántico y texto (nunca solo color).
- **Eficiencia del administrador**: acciones masivas, atajos de teclado, filtros persistentes y bandeja de revisión de tipo "inbox".
- **Modo claro y oscuro** de primera clase, sin negro puro en oscuro.
- **Lenguaje**: español administrativo claro (*Inicio, Finanzas, Mantenimiento, Avisos, Eventos*).

---

## 2. Paleta de Colores (Tokens de Stitch)

```
+-----------------------------------------------------------------------------------+
|  MODO CLARO                              |  MODO OSCURO                           |
|------------------------------------------+----------------------------------------|
|  primary            #004AC6              |  primary            #B4C5FF            |
|  on-primary         #FFFFFF              |  on-primary         #002A78            |
|  primary-container  #2563EB              |  primary-container  #2563EB            |
|  secondary          #006398              |  secondary          #93CCFF            |
|  secondary-container#5BB8FE              |  secondary-container#3198DC            |
|  tertiary           #943700              |  tertiary           #FFB596            |
|  background/surface #F7F9FC              |  background/surface #101416            |
|  surface-cont-lowest#FFFFFF (cards)      |  surface-cont-lowest#0B0F11            |
|  surface-cont-low   #F2F4F7              |  surface-cont-low   #191C1E            |
|  surface-container  #ECEEF1              |  surface-container  #1D2022 (cards)    |
|  surface-cont-high  #E6E8EB              |  surface-cont-high  #272A2D            |
|  on-surface         #191C1E              |  on-surface         #E0E3E6            |
|  on-surface-variant #434655              |  on-surface-variant #C3C6D7            |
|  outline / variant  #737686 / #C3C6D7    |  outline / variant  #8D90A0 / #434655  |
|  error              #BA1A1A              |  error              #FFB4AB            |
+-----------------------------------------------------------------------------------+
|  SEMÁNTICOS (ambos modos)                                                         |
|  success  #047857 / container #D1FAE5   → Pagado · Aprobado · Al día              |
|  warning  #B45309 / container #FEF3C7   → Pendiente · Por vencer · En revisión    |
|  error    #BA1A1A / container #FFDAD6   → Moroso · Rechazado · Cuarentena         |
|  sky-accent #3198DC                     → Info · En proceso · Nuevo               |
+-----------------------------------------------------------------------------------+
```

### Mapeo de estados a colores

| Dominio | Estado | Token |
|---|---|---|
| Recibo / Cuota | `PAID` Pagado | success |
| | `PARTIAL` Abono parcial | sky-accent |
| | `PENDING` Pendiente | warning |
| | `OVERDUE` Vencido | error |
| Documento entrante | `PENDING_REVIEW` | warning |
| | `PARSED` / `IN_REVIEW` | sky-accent |
| | `APPROVED` | success |
| | `REJECTED` / `QUARANTINED` / `FAILED` | error |
| Pago | `REPORTED` → `VERIFIED` / `REJECTED` | warning → success / error |
| Ticket | `OPEN` · `IN_PROGRESS` · `RESOLVED` · `CLOSED` | warning · sky · success · outline |

---

## 3. Tipografía y Forma

| Rol | Fuente | Uso |
|---|---|---|
| Display / Headline | **Wix Madefor Display** (600–700) | KPIs, títulos de página (36/28/22 px) |
| Título / Cuerpo / Etiqueta | **Instrument Sans** (400–600) | Navegación, formularios, tablas (12–18 px) |
| Mono | **Red Hat Mono** (500) | Montos, N.º de recibo, alícuotas, referencias bancarias (13 px) |

- **Radios**: 8 px en botones e inputs, 12 px en tarjetas, 16 px en modales, 9999 px en pills.
- **Espaciado**: escala de 4/8 px; `page-margin` de 24 px; separación entre secciones de 40 px.
- **Movimiento**: 120 ms `ease-out` en hover y focus; 220 ms `cubic-bezier(0.2,0,0,1)` al entrar paneles. Se respeta `prefers-reduced-motion`.

### Tokens en Tailwind (`apps/web/tailwind.config.ts`)

Los colores se definen como **variables CSS** (`--color-primary`, etc.) en `:root` y `.dark`, y Tailwind las consume, de modo que un solo nombre de clase sirve para ambos modos:

```ts
// extracto
colors: {
  primary: { DEFAULT: 'rgb(var(--c-primary) / <alpha-value>)', container: 'rgb(var(--c-primary-container) / <alpha-value>)' },
  surface: { DEFAULT: 'rgb(var(--c-surface) / <alpha-value>)', low: 'rgb(var(--c-surface-low) / <alpha-value>)', lowest: 'rgb(var(--c-surface-lowest) / <alpha-value>)', high: 'rgb(var(--c-surface-high) / <alpha-value>)' },
  'on-surface': { DEFAULT: 'rgb(var(--c-on-surface) / <alpha-value>)', variant: 'rgb(var(--c-on-surface-variant) / <alpha-value>)' },
  outline: { DEFAULT: 'rgb(var(--c-outline) / <alpha-value>)', variant: 'rgb(var(--c-outline-variant) / <alpha-value>)' },
  success: '#047857', warning: '#B45309', danger: 'rgb(var(--c-error) / <alpha-value>)', info: '#3198DC',
},
fontFamily: { display: ['"Wix Madefor Display"', 'sans-serif'], sans: ['"Instrument Sans"', 'sans-serif'], mono: ['"Red Hat Mono"', 'monospace'] },
borderRadius: { DEFAULT: '8px', md: '12px', lg: '16px' },
darkMode: 'class',
```

---

## 4. Layout Maestro (vistas autenticadas)

```
+-----------------------------------------------------------------------------------+
| TOPBAR  [☰] [Selector de Condominio ▾]   [🔍 Buscar ⌘K]  [🔔 3] [◐ Tema] [Avatar ▾]|
+--------------------+--------------------------------------------------------------+
| SIDEBAR (240px)    |  Breadcrumbs · Título de página            [Acciones ▸]      |
|  Inicio            |  ----------------------------------------------------------  |
|  Bandeja  (12) 📥  |  [KPI] [KPI] [KPI] [KPI]                                     |
|  Finanzas ▾        |  ----------------------------------------------------------  |
|    Gastos          |  Filtros: [Período ▾] [Estado ▾] [Torre ▾] [Buscar…]         |
|    Períodos/Cuotas |  ----------------------------------------------------------  |
|    Pagos           |  Tabla de datos (selección múltiple, orden, paginación)     |
|    Estados cuenta  |   ☐  N.º      Unidad   Propietario     Monto     Estado      |
|  Unidades          |  ----------------------------------------------------------  |
|  Personas (CRM)    |  [Exportar PDF] [Exportar Excel]          ‹ 1 2 3 … ›        |
|  Mantenimiento     |                                                              |
|  Avisos · Eventos  |                                                              |
|  Reportes          |                                                              |
|  ───────────       |                                                              |
|  Usuarios          |                                                              |
|  Configuración     |                                                              |
|  Auditoría         |                                                              |
+--------------------+--------------------------------------------------------------+
```

- El **selector de condominio** en el topbar cambia el contexto (tenant) de toda la app; el condominio activo siempre está visible.
- El contador de la **Bandeja** muestra los documentos pendientes de revisión (en tiempo real).
- El **Portal del Residente** usa un layout simplificado sin sidebar administrativo (pestañas superiores en escritorio y bottom navigation en móvil).

---

## 5. Biblioteca de Pantallas

### 5.1 Pantallas ya diseñadas en Stitch (Proyecto `11646709293265112663`)

| Pantalla Stitch | Screen ID | Variantes | Ruta Nuxt |
|---|---|---|---|
| Inicio de Sesión | `node_15101848237628938305` | Azul Claro `node_14993396190003541008` · Oscuro `node_17879034292068747117` | `/login` |
| Condo Management Dashboard | `node_16332646375903185573` | — (referencia original) | — |
| Inicio — Panel Principal | `node_4400671616781253719` | Claro `node_12907314471249679792` · Oscuro `node_1743282952664462522` | `/app` |
| Finanzas | `node_11015928961397319784` | Claro `node_10274310491827168978` · Oscuro `node_14554235275081502016` | `/app/finanzas` |
| Mantenimiento | `node_1453934461127792056` | — | `/app/mantenimiento` |
| Avisos | `node_4346400280271769039` | — | `/app/avisos` |
| Eventos | `node_690898331815111804` | — | `/app/eventos` |
| Registro de Residente / Propietario | `node_6374228592176039172` | — | `/app/personas/nueva` |
| Gestión de Apartamentos | `node_14529558109430960280` | — | `/app/unidades` |
| Portal del Residente | `node_1172694973028470191` | — | `/portal` |

> [!NOTE]
> La implementación usa como fuente de verdad las variantes **Sky Blue (Claro y Oscuro)**. Las pantallas originales en navy/teal quedan como referencia y su paleta se normaliza a los tokens Sky Blue.

### 5.2 Pantallas por diseñar en Stitch (Alfa)

| Pantalla | Contenido clave | Prioridad |
|---|---|---|
| **Bandeja de Documentos Entrantes** | Lista tipo inbox (remitente, asunto, adjuntos, unidad detectada, estado) y panel de detalle con vista previa PDF o tabla del Excel parseado, mapeo de columnas, botones *Aprobar / Rechazar / Reasignar*. | P0 |
| **Ficha de Persona (CRM)** | Encabezado con datos y etiquetas; pestañas Unidades, Estado de cuenta, Documentos recibidos, Interacciones, Tickets. | P0 |
| **Gastos (Facturas de proveedores)** | Lista y formulario con adjunto, categoría, fondo y estado de aprobación. | P0 |
| **Períodos y Cuotas** | Asistente de 3 pasos: seleccionar gastos → previsualizar distribución por alícuota → emitir. | P0 |
| **Pagos y Conciliación** | Lista de pagos reportados, comprobante, aplicación a recibos y *Verificar / Rechazar*. | P0 |
| **Estado de Cuenta por Unidad** | Movimientos (cargos/abonos), saldo, antigüedad y exportación. | P0 |
| **Reportes** | Catálogo de reportes con filtros y formato (PDF/Excel) e historial de generados. | P0 |
| **Usuarios e Invitaciones** | Lista, rol por condominio, invitar y desactivar. | P1 |
| **Configuración** | Pestañas: Condominio y membrete, Finanzas (moneda, recargos), Correo (IMAP/SMTP), Plantillas de importación. | P1 |
| **Auditoría** | Línea de tiempo filtrable con diff antes/después. | P1 |
| **Recuperar / Restablecer contraseña** | Variantes del login. | P1 |
| **Estados vacíos, error 403/404/500** | Ilustraciones simples con acción principal. | P2 |

---

## 6. Componentes Base (`app/components/ui`)

`AppButton` (primary, secondary, ghost, danger; sm/md/lg) · `AppInput` / `AppSelect` / `AppDatePicker` / `AppMoneyInput` (máscara y Decimal) · `AppDataTable` (orden, selección, paginación de servidor, columnas configurables, skeleton) · `AppStatusPill` · `AppKpiCard` · `AppModal` / `AppDrawer` · `AppFileDropzone` · `AppPdfViewer` · `AppEmptyState` · `AppToast` · `AppConfirmDialog` · `AppTenantSwitcher` · `AppCommandPalette`.

---

## 7. Ergonomía y Responsive

1. **Escritorio (≥ 1280 px)**: sidebar fija de 240 px; la bandeja usa una vista dividida (lista 40 % / detalle 60 %).
2. **Laptop y tablet (768–1279 px)**: sidebar colapsable a iconos (72 px); la bandeja muestra el detalle en un drawer.
3. **Móvil (< 768 px)**: menú hamburguesa en el panel administrativo; el **Portal del Residente** usa bottom navigation (*Inicio · Pagos · Avisos · Tickets · Perfil*); las tablas se convierten en tarjetas apiladas.

### Accesibilidad (WCAG 2.1 AA)
- Contraste ≥ 4.5:1 en texto (verificado en ambos modos), foco visible de 2 px `primary` y navegación completa por teclado.
- Labels asociados, mensajes de error con `aria-describedby` y anuncios `aria-live` para toasts y eventos en tiempo real.
- Áreas táctiles ≥ 44 px en el Portal del Residente.

### Atajos de teclado (panel administrativo)
`⌘/Ctrl+K` buscar · `G I` Inicio · `G B` Bandeja · `A` aprobar documento · `R` rechazar · `J/K` siguiente/anterior en la bandeja.
