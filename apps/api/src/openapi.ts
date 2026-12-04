export function buildOpenApiSpec(serverUrl = `http://localhost:${process.env.PORT ?? 3040}`) {
  const tenantHeader = {
    name: 'x-condominium-id',
    in: 'header',
    required: true,
    schema: { type: 'string', format: 'uuid' },
    description: 'UUID del condominio activo (aislamiento multi-tenant obligatorio)',
  };

  const crudPath = (tag: string, summary: string, methods: Array<'get' | 'post' | 'patch' | 'delete'>) => {
    const ops: Record<string, any> = {};
    if (methods.includes('get')) {
      ops.get = {
        tags: [tag],
        summary: `Listar ${summary}`,
        security: [{ bearerAuth: [] }],
        parameters: [tenantHeader],
        responses: { 200: { description: 'Listado paginado' }, 401: { description: 'No autenticado' }, 403: { description: 'Sin permiso' } },
      };
    }
    if (methods.includes('post')) {
      ops.post = {
        tags: [tag],
        summary: `Crear ${summary}`,
        security: [{ bearerAuth: [] }],
        parameters: [tenantHeader],
        responses: { 201: { description: 'Creado' }, 400: { description: 'Datos inválidos' } },
      };
    }
    return ops;
  };

  const itemPath = (tag: string, summary: string, methods: Array<'get' | 'patch' | 'delete'>) => {
    const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
    const ops: Record<string, any> = {};
    if (methods.includes('get')) {
      ops.get = { tags: [tag], summary: `Obtener ${summary} por ID`, security: [{ bearerAuth: [] }], parameters: [tenantHeader, idParam], responses: { 200: { description: 'OK' }, 404: { description: 'No encontrado' } } };
    }
    if (methods.includes('patch')) {
      ops.patch = { tags: [tag], summary: `Actualizar / acción en ${summary}`, security: [{ bearerAuth: [] }], parameters: [tenantHeader, idParam], responses: { 200: { description: 'Actualizado' } } };
    }
    if (methods.includes('delete')) {
      ops.delete = { tags: [tag], summary: `Eliminar ${summary}`, security: [{ bearerAuth: [] }], parameters: [tenantHeader, idParam], responses: { 200: { description: 'Eliminado' } } };
    }
    return ops;
  };

  return {
    openapi: '3.0.3',
    info: {
      title: 'CondominioSystems API',
      version: '0.1.0-alpha',
      description:
        'API REST y WebSocket (FeathersJS v5) para gestión multi-condominio, CRM, ingesta de facturas Excel/PDF, cobranza FIFO, tasa BCV y reportes PDF/Excel.',
    },
    servers: [{ url: serverUrl, description: 'Servidor local' }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
    paths: {
      '/health': {
        get: { tags: ['Sistema'], summary: 'Healthcheck (PostgreSQL + Redis)', responses: { 200: { description: 'OK' }, 503: { description: 'Degradado' } } },
      },
      '/authentication': {
        post: {
          tags: ['Autenticación'],
          summary: 'Iniciar sesión (estrategia local -> JWT + sesión única)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['strategy', 'email', 'password'],
                  properties: {
                    strategy: { type: 'string', example: 'local' },
                    email: { type: 'string', example: 'admin.torrenegrin@gmail.com' },
                    password: { type: 'string', example: 'Condo2026!' },
                  },
                },
              },
            },
          },
          responses: { 201: { description: 'Token JWT y membresías' }, 401: { description: 'Credenciales inválidas' }, 429: { description: 'Bloqueo temporal' } },
        },
      },
      '/auth-management': {
        post: {
          tags: ['Autenticación'],
          summary: 'Gestión de sesión (issue_refresh, refresh, logout, forgot, reset, me)',
          responses: { 201: { description: 'Operación completada' } },
        },
      },
      '/condominiums': crudPath('Condominios', 'condominios', ['get', 'post']),
      '/buildings': crudPath('Estructura', 'torres/bloques', ['get', 'post']),
      '/buildings/{id}': itemPath('Estructura', 'torre', ['get', 'patch', 'delete']),
      '/units': crudPath('Estructura', 'unidades y alícuotas', ['get', 'post']),
      '/units/{id}': itemPath('Estructura', 'unidad', ['get', 'patch', 'delete']),
      '/people': crudPath('CRM', 'personas (propietarios, inquilinos, proveedores)', ['get', 'post']),
      '/people/{id}': itemPath('CRM', 'persona', ['get', 'patch', 'delete']),
      '/person-emails': crudPath('CRM', 'correos verificados de ingesta', ['get', 'post']),
      '/unit-memberships': crudPath('CRM', 'relaciones unidad-persona', ['get', 'post']),
      '/crm-interactions': crudPath('CRM', 'interacciones CRM', ['get', 'post']),
      '/import-templates': crudPath('Ingesta Correo', 'plantillas Excel/PDF', ['get', 'post']),
      '/inbound-emails': crudPath('Ingesta Correo', 'correos recibidos', ['get']),
      '/inbound-documents': crudPath('Ingesta Correo', 'bandeja de documentos Excel/PDF', ['get', 'post']),
      '/inbound-documents/{id}': itemPath('Ingesta Correo', 'documento (approve, reject, reassign, reprocess)', ['get', 'patch']),
      '/expense-categories': crudPath('Finanzas', 'categorías de gasto', ['get', 'post']),
      '/expenses': crudPath('Finanzas', 'gastos y facturas de proveedores', ['get', 'post']),
      '/expenses/{id}': itemPath('Finanzas', 'gasto', ['get', 'patch']),
      '/billing-periods': crudPath('Finanzas', 'períodos de facturación', ['get', 'post']),
      '/billing-periods/{id}': itemPath('Finanzas', 'período (action: preview, issue, close)', ['get', 'patch']),
      '/charges': crudPath('Finanzas', 'cuotas / recibos emitidos (inmutables)', ['get']),
      '/payments': crudPath('Finanzas', 'pagos reportados y verificados', ['get', 'post']),
      '/payments/{id}': itemPath('Finanzas', 'pago (action: verify FIFO, reject)', ['get', 'patch']),
      '/account-statements': crudPath('Finanzas', 'estados de cuenta por unidad', ['get']),
      '/account-statements/{id}': itemPath('Finanzas', 'estado de cuenta detallado de unidad', ['get']),
      '/exchange-rates': {
        get: { tags: ['BCV Venezuela'], summary: 'Consultar tasa oficial BCV (USD y EUR -> VES)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Tasas vigentes e historial' } } },
        post: { tags: ['BCV Venezuela'], summary: 'Forzar sincronización inmediata con BCV', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Tasa actualizada' } } },
      },
      '/announcements': crudPath('Comunidad', 'avisos del condominio', ['get', 'post']),
      '/reports': crudPath('Reportes', 'reportes PDF y Excel (ACCOUNT_STATEMENT, EXPENSE_LIST, DELINQUENCY)', ['get', 'post']),
      '/files/{id}': itemPath('Archivos', 'URL firmada de descarga (MinIO/S3)', ['get']),
      '/dashboard': crudPath('Analítica', 'KPIs del condominio (cacheado 60 s)', ['get']),
      '/settings': crudPath('Configuración', 'parámetros clave-valor', ['get', 'post']),
      '/audit-logs': crudPath('Seguridad', 'bitácora de auditoría inmutable (solo lectura)', ['get']),
    },
  };
}
