# 12. Memoria Técnica y Backlog de Próximas Versiones (`v0.2.0+`)

Registro vivo de requerimientos acordados para las siguientes iteraciones de **CondominioSystems**, manteniendo trazabilidad de arquitectura y alcance.

---

## 1. Notificaciones Externas Omnicanal (`v0.2.0`)

Actualmente (`v0.1.0-alpha` / rama `test`) operan en tiempo real:
- **Campana interna en vivo** (polling cada 15 s + actualización instantánea tras mutaciones) para `SUPER_ADMIN`, `ADMIN`, `BOARD` y `OWNER` (`/portal`).
- **Correo local Open-Source gratuito con Mailpit** (`http://localhost:8025`, puerto SMTP `1025`), que intercepta sin costo todos los correos despachados por el worker BullMQ (`mail-send`) durante pruebas.

### Pendientes agendados para próxima versión:
1. **Notificaciones por WhatsApp:**
   - Envío automático al propietario cuando se emite el recibo mensual (`N° FACTURA` + monto en US$ y Bs. BCV + enlace PDF), confirmación al reportar pago y recordatorios preventivos de vencimiento.
   - *Opciones evaluadas:* **Evolution API / Baileys** (100 % open-source autoalojado en la VPS) o **WhatsApp Cloud API oficial de Meta**.
2. **Notificaciones por Mensaje de Texto (SMS):**
   - Alertas cortas de cobro, código OTP de recuperación y confirmación de verificación de pago FIFO para propietarios sin smartphone/datos.
3. **Servidor de Correo Transaccional en Producción (Open-Source / Capa Gratuita):**
   - *Autoalojado Open-Source en VPS (costo $0):* **Stalwart Mail Server** o **Postal** (con registros SPF, DKIM y DMARC en el dominio principal).
   - *Alternativa SaaS con capa gratuita:* **Brevo** (hasta 300 correos/día gratis) o **Resend** (3.000 correos/mes gratis).
4. **Bot de Telegram para Propietarios y Junta:**
   - Consulta rápida de saldo en US$/Bs., descarga de último recibo PDF y recepción de alertas de auditoría.
5. **Asistente Inteligente / Chatbot Copiloto Opcional (Plan Premium / Add-on SaaS):**
   - Copiloto conversacional contextualizado con el Manual de Usuario y los saldos reales del condominio para guiar a propietarios y administradores (ej. consulta de recibos, explicación de alícuotas, redacción de convocatorias de asamblea y soporte 24/7).
   - *Modelo comercial:* Ofrecido como módulo opcional (*Add-on* con costo adicional o incluido en el plan **Corporativo SaaS**) para cubrir el consumo de tokens de API sin encarecer el plan base donde la operación humana ya es autosuficiente.

---

## 2. Mejoras Funcionales Completadas en Rama `test` ( listas para validar y promover )

- [x] **Centro de Notificaciones en Tiempo Real** en el panel administrativo (documentos por revisar, alertas en cuarentena, pagos reportados pendientes de verificación FIFO y avisos).
- [x] **Figura Jurídica y Protocolización** del condominio/edificio/torre de oficinas (`Junta de Condominio`, `Asociación Civil`, `Sociedad Mercantil C.A.`, `Comunidad de Copropietarios`, RIF SENIAT, representante legal y datos de registro Tomo/Folio/Fecha) + soporte explícito de **Persona Natural vs. Figura Jurídica** en CRM.
- [x] **Correlativo Anual Inmutable (`Enero–Diciembre`) y Sello `CONTROL` SHA-256** en facturas, gastos, pagos y recibos PDF/CSV.
- [x] **Marca de agua centrada y redimensionada** en recibos PDF y reportes de morosidad PDF.
- [x] **Aislamiento estricto por unidad en Portal del Propietario (`/portal`)** + flujo dual de pago en **Efectivo US$** y **Pago Móvil / Transferencia con carga de capture** persistente por ejercicio fiscal en MinIO (`ejercicio-YYYY/...`).
- [x] **Tooltips sutiles globales en Nuxt** (`v-tooltip` / `data-tooltip`) adaptados a modo claro y oscuro, y corrección de margen superior (`!mt-0`) en todos los modales.
- [x] **Búsqueda Global (`Ctrl + K` / `⌘K`)** ampliada a módulos, edificios, unidades, propietarios/empresas (nombre o RIF) y avisos.
- [x] **Protocolo de Despliegue en VPS y Subdominios** documentado en `docs/11-Protocolo-Despliegue-VPS-y-Subdominios.md`.

6. **Auditoría Responsive Mobile-First y PWA Instalable (`v0.2.0`):**
   - Optimización táctil completa para teléfonos Android/iOS (tablas adaptables a tarjetas móviles, instalación como Progressive Web App desde el navegador sin tiendas de aplicaciones).

7. **Motor de Suscripción SaaS con Descuento de Días tipo Netflix (`v0.2.0`):**
   - Control automático por condominio/administradora (`plan_tier`, `subscription_starts_at`, `subscription_expires_at`, `days_remaining`).
   - Contador regresivo visible en Configuración (`Días restantes de ciclo: XX días`), avisos preventivos a los 5 y 2 días antes del corte, período de gracia configurable (ej. 3 días en modo solo-lectura sin pérdida de datos) y reactivación instantánea al registrar la renovación mensual.
