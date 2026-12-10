import crypto from 'node:crypto';
import { APP_VERSION_TAG } from '@condo/shared';
import { feathers } from '@feathersjs/feathers';
import { koa, rest, bodyParser, errorHandler, parseAuthentication } from '@feathersjs/koa';
import socketio from '@feathersjs/socketio';
import cors from '@koa/cors';
import helmet from 'koa-helmet';
import pino from 'pino';
import { configureAuthentication } from './authentication.js';
import { configureChannels } from './channels.js';
import { clockIntegrityGuard, securityQueryGuard } from './hooks/security-guard.js';
import { createDb } from './db.js';
import { buildOpenApiSpec } from './openapi.js';
import { createRedis } from './redis.js';
import { registerAuditLogsService } from './services/audit-logs/audit-logs.service.js';
import { registerAuthManagementService } from './services/auth-management/auth-management.service.js';
import { registerCondominiumsService } from './services/condominiums/condominiums.service.js';
import { registerMembershipsService } from './services/memberships/memberships.service.js';
import { registerSettingsService } from './services/settings/settings.service.js';
import { registerUsersService } from './services/users/users.service.js';
import { registerBuildingsService } from './services/buildings/buildings.service.js';
import { registerCrmInteractionsService } from './services/crm-interactions/crm-interactions.service.js';
import { registerPeopleService } from './services/people/people.service.js';
import { registerPersonEmailsService } from './services/person-emails/person-emails.service.js';
import { registerUnitMembershipsService } from './services/unit-memberships/unit-memberships.service.js';
import { registerUnitsService } from './services/units/units.service.js';
import { registerImportTemplatesService } from './services/import-templates/import-templates.service.js';
import { registerInboundDocumentsService } from './services/inbound-documents/inbound-documents.service.js';
import { registerInboundEmailsService } from './services/inbound-emails/inbound-emails.service.js';
import { registerAccountStatementsService } from './services/account-statements/account-statements.service.js';
import { registerAnnouncementsService } from './services/announcements/announcements.service.js';
import { registerBillingPeriodsService } from './services/billing-periods/billing-periods.service.js';
import { registerChargesService } from './services/charges/charges.service.js';
import { registerDashboardService } from './services/dashboard/dashboard.service.js';
import { registerExpenseCategoriesService } from './services/expense-categories/expense-categories.service.js';
import { registerExchangeRatesService } from './services/exchange-rates/exchange-rates.service.js';
import { registerExpensesService } from './services/expenses/expenses.service.js';
import { registerFilesService } from './services/files/files.service.js';
import { registerPaymentsService } from './services/payments/payments.service.js';
import { registerReceiptsService } from './services/receipts/receipts.service.js';
import { registerDelinquencyService } from './services/delinquency/delinquency.service.js';
import { registerEmailDispatchesService } from './services/email-dispatches/email-dispatches.service.js';
import { registerReportsService } from './services/reports/reports.service.js';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  redact: ['req.headers.authorization', 'req.headers.cookie', 'password', 'password_hash'],
});

export function createApp() {
  const app = koa(feathers());
  const db = createDb();
  const redis = createRedis();

  app.set('db', db);
  app.set('redis', redis);

  // Seguridad HTTP y CORS restringido
  app.use(helmet());
  app.use(
    cors({
      origin: (ctx: any) => {
        const reqOrigin = ctx.get('Origin');
        const configured = process.env.APP_URL ?? 'http://localhost:4000';
        if (process.env.NODE_ENV !== 'production' && reqOrigin) {
          return reqOrigin;
        }
        return configured;
      },
      credentials: true,
    }),
  );

  // Request ID e IP propagados a params de Feathers
  app.use(async (ctx, next) => {
    const requestId = (ctx.headers['x-request-id'] as string | undefined) ?? crypto.randomUUID();
    ctx.set('x-request-id', requestId);
    const isProd = process.env.NODE_ENV === 'production';
    ctx.feathers = {
      ...ctx.feathers,
      ip: ctx.ip,
      requestId,
      headers: ctx.headers,
      refreshCookie: ctx.cookies.get('condo_refresh') ?? undefined,
      setRefreshCookie: (token: string, expiresAt: Date) => {
        ctx.cookies.set('condo_refresh', token, {
          httpOnly: true,
          secure: isProd,
          sameSite: 'lax',
          path: '/',
          expires: expiresAt,
        });
      },
      clearRefreshCookie: () => {
        ctx.cookies.set('condo_refresh', '', {
          httpOnly: true,
          secure: isProd,
          sameSite: 'lax',
          path: '/',
          maxAge: 0,
        });
      },
    } as any;
    await next();
  });

  // Swagger / OpenAPI 3.0 interactivo en /docs y /openapi.json
  app.use(async (ctx, next) => {
    if (ctx.path === '/openapi.json' && ctx.method === 'GET') {
      ctx.body = buildOpenApiSpec();
      return;
    }
    if (ctx.path === '/docs' && ctx.method === 'GET') {
      ctx.set('Content-Security-Policy', "default-src 'self' https://unpkg.com 'unsafe-inline'");
      ctx.type = 'html';
      ctx.body = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"/><title>CondominioSystems — Swagger API</title>
<link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css"/></head>
<body><div id="swagger-ui"></div>
<script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
<script>SwaggerUIBundle({ url: '/openapi.json', dom_id: '#swagger-ui' });</script></body></html>`;
      return;
    }
    await next();
  });

  // Endpoint raíz para healthcheck de PaaS (Hugging Face Spaces, etc.)
  app.use(async (ctx, next) => {
    if (ctx.path === '/' && ctx.method === 'GET') {
      ctx.status = 200;
      ctx.body = { status: 'ok', service: 'condominio-api', version: APP_VERSION_TAG, docs: '/docs', health: '/health' };
      return;
    }
    if (ctx.path === '/health' && ctx.method === 'GET') {
      let pgOk = false;
      let redisOk = false;
      try {
        await db.raw('SELECT 1');
        pgOk = true;
      } catch {
        pgOk = false;
      }
      try {
        const pong = await redis.ping();
        redisOk = pong === 'PONG';
      } catch {
        redisOk = false;
      }
      const ok = pgOk && redisOk;
      ctx.status = ok ? 200 : 503;
      ctx.body = {
        status: ok ? 'ok' : 'degraded',
        service: 'condominio-api',
        checks: { postgres: pgOk, redis: redisOk },
        timestamp: new Date().toISOString(),
      };
      return;
    }
    await next();
  });

  app.use(errorHandler());
  app.use(bodyParser({ jsonLimit: '2mb' }));
  app.use(parseAuthentication());

  app.configure(rest());
  app.configure(
    socketio({
      cors: {
        origin: process.env.APP_URL ?? 'http://localhost:4000',
        credentials: true,
      },
    }),
  );

  // Autenticación y servicios Core (Fase 1)
  registerUsersService(app);
  configureAuthentication(app);
  registerAuthManagementService(app);
  registerCondominiumsService(app);
  registerMembershipsService(app);
  registerSettingsService(app);
  registerAuditLogsService(app);

  // Estructura de Condominios y CRM (Fase 2)
  registerBuildingsService(app);
  registerUnitsService(app);
  registerPeopleService(app);
  registerPersonEmailsService(app);
  registerUnitMembershipsService(app);
  registerCrmInteractionsService(app);

  // Ingesta de Correo y Bandeja de Documentos (Fase 3)
  registerImportTemplatesService(app);
  registerInboundEmailsService(app);
  registerInboundDocumentsService(app);

  // Finanzas, Avisos, Reportes y Dashboard (Fase 4)
  registerExpenseCategoriesService(app);
  registerExpensesService(app);
  registerBillingPeriodsService(app);
  registerChargesService(app);
  registerPaymentsService(app);
  registerAccountStatementsService(app);
  registerAnnouncementsService(app);
  registerReportsService(app);
  registerReceiptsService(app);
  registerDashboardService(app);
  registerFilesService(app);
  registerExchangeRatesService(app);
  registerDelinquencyService(app);
  registerEmailDispatchesService(app);

  // Guardias globales de seguridad: anti-SQLi en query/URL y reloj anti-fraude en finanzas
  app.hooks({
    before: {
      all: [securityQueryGuard()],
    },
  });
  for (const svc of ['expenses', 'billing-periods', 'payments', 'inbound-documents']) {
    app.service(svc).hooks({
      before: {
        create: [clockIntegrityGuard()],
        patch: [clockIntegrityGuard()],
      },
    });
  }

  configureChannels(app);

  return app;
}
