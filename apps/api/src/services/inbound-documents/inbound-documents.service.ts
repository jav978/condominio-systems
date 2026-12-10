import crypto from 'node:crypto';
import { authenticate } from '@feathersjs/authentication';
import { BadRequest, NotFound } from '@feathersjs/errors';
import { KnexService } from '@feathersjs/knex';
import type { Application, Id, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import type { Redis } from 'ioredis';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import { getQueue } from '../../queues.js';
import type { CondoParams } from '../../types.js';

const ALLOWED_DOC_KINDS = ['EXPENSE_INVOICE', 'PAYMENT_PROOF', 'UNITS', 'PEOPLE'] as const;
const DOC_KIND_ALIASES: Record<string, (typeof ALLOWED_DOC_KINDS)[number]> = {
  SUPPLIER_INVOICE: 'EXPENSE_INVOICE',
  BANK_STATEMENT: 'PAYMENT_PROOF',
};

class InboundDocumentsService extends KnexService {
  constructor(
    options: ConstructorParameters<typeof KnexService>[0],
    private readonly redis?: Redis,
  ) {
    super(options);
  }

  private async invalidateDashboardCache(condoId?: string) {
    if (!condoId || !this.redis) return;
    try {
      await this.redis.del(`cache:dashboard:${condoId}`);
    } catch {
      // Ignorar fallo de caché en desarrollo
    }
  }

  override async create(data: Record<string, any> | Record<string, any>[], params?: Params): Promise<any> {
    if (Array.isArray(data)) {
      const results = [];
      for (const row of data) {
        results.push(await this.create(row, params));
      }
      return results;
    }

    const condoParams = (params ?? {}) as CondoParams;
    const db = this.options.Model as Knex;
    const condoId = data.condominium_id ?? condoParams.condominiumId!;
    const userId = condoParams.user?.id ?? null;

    const rawKind = String(data.doc_kind ?? 'EXPENSE_INVOICE').trim().toUpperCase();
    const normalizedKind = DOC_KIND_ALIASES[rawKind] ?? rawKind;
    if (!ALLOWED_DOC_KINDS.includes(normalizedKind as any)) {
      throw new BadRequest(
        `Tipo de documento inválido (${rawKind}). Permitidos: ${ALLOWED_DOC_KINDS.join(', ')}.`,
      );
    }

    let fileId = data.file_id;
    if (!fileId) {
      const parsed = typeof data.parsed_data === 'object' && data.parsed_data ? data.parsed_data : {};
      const originalName = String(parsed.filename || data.filename || 'carga-manual.pdf').slice(0, 240);
      const ext = originalName.split('.').pop()?.toLowerCase() ?? 'pdf';
      const mimeMap: Record<string, string> = {
        pdf: 'application/pdf',
        xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        xls: 'application/vnd.ms-excel',
        csv: 'text/csv',
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
      };
      const fiscalYear = new Date().getUTCFullYear();
      const storageKey = `${condoId}/ejercicio-${fiscalYear}/bandeja/${crypto.randomUUID()}-${originalName}`;
      const [file] = await db('files')
        .insert({
          condominium_id: condoId,
          storage_key: storageKey,
          original_name: originalName,
          mime_type: mimeMap[ext] ?? 'application/octet-stream',
          size_bytes: Number(data.size_bytes ?? 1024),
          sha256: crypto.createHash('sha256').update(storageKey).digest('hex'),
          av_status: 'CLEAN',
          uploaded_by: userId,
        })
        .returning('*');
      fileId = file.id;
    }

    const payload = {
      ...data,
      condominium_id: condoId,
      file_id: fileId,
      doc_kind: normalizedKind,
      status: data.status ?? 'PENDING_REVIEW',
      confidence: data.confidence ?? 1,
      parsed_data:
        typeof data.parsed_data === 'string'
          ? data.parsed_data
          : JSON.stringify(data.parsed_data ?? {}),
      parse_errors:
        typeof data.parse_errors === 'string'
          ? data.parse_errors
          : JSON.stringify(data.parse_errors ?? []),
    };

    const created = await super.create(payload, params);
    await this.invalidateDashboardCache(condoId);
    return created;
  }

  override async patch(id: Id | null, data: Record<string, any>, params?: Params) {
    const condoParams = (params ?? {}) as CondoParams;
    const condoId = condoParams.condominiumId!;

    if (!id || !data?.action) {
      const res = await super.patch(id, data, params);
      await this.invalidateDashboardCache(condoId);
      return res;
    }

    const db = this.options.Model as Knex;
    const userId = condoParams.user?.id ?? null;

    const doc = await db('inbound_documents')
      .where({ id: String(id), condominium_id: condoId })
      .first();

    if (!doc) {
      throw new NotFound('Documento entrante no encontrado.');
    }

    let updated: any;
    switch (data.action) {
      case 'approve': {
        if (!['PARSED', 'PENDING_REVIEW', 'QUARANTINED'].includes(doc.status)) {
          throw new BadRequest(
            `No se puede aprobar un documento en estado ${doc.status}. Debe estar pendiente de revisión o cuarentena.`,
          );
        }
        const currentParsed =
          typeof doc.parsed_data === 'string' ? JSON.parse(doc.parsed_data) : (doc.parsed_data ?? {});
        const mergedParsed = data.parsed_data
          ? { ...currentParsed, ...data.parsed_data }
          : currentParsed;

        updated = await super.patch(
          id,
          {
            status: 'APPROVED',
            parsed_data: JSON.stringify(mergedParsed),
            person_id: data.person_id ?? doc.person_id,
            unit_id: data.unit_id ?? doc.unit_id,
            reviewed_by: userId,
            reviewed_at: new Date(),
            reject_reason: null,
          },
          params,
        );
        break;
      }

      case 'reject': {
        const reason = String(data.reject_reason ?? '').trim();
        if (!reason) {
          throw new BadRequest('Debes indicar un motivo (reject_reason) para rechazar.');
        }
        updated = await super.patch(
          id,
          {
            status: 'REJECTED',
            reviewed_by: userId,
            reviewed_at: new Date(),
            reject_reason: reason,
          },
          params,
        );
        break;
      }

      case 'reassign': {
        if (data.person_id) {
          const person = await db('people')
            .where({ id: data.person_id, condominium_id: condoId, deleted_at: null })
            .first();
          if (!person) throw new BadRequest('La persona no pertenece a este condominio.');
        }
        if (data.unit_id) {
          const unit = await db('units')
            .where({ id: data.unit_id, condominium_id: condoId })
            .first();
          if (!unit) throw new BadRequest('La unidad no pertenece a este condominio.');
        }
        updated = await super.patch(
          id,
          {
            person_id: data.person_id ?? doc.person_id,
            unit_id: data.unit_id ?? doc.unit_id,
            status: doc.status === 'QUARANTINED' ? 'PENDING_REVIEW' : doc.status,
          },
          params,
        );
        break;
      }

      case 'reprocess': {
        updated = await super.patch(
          id,
          {
            status: 'PENDING_REVIEW',
            parse_errors: JSON.stringify([]),
            template_id: data.template_id ?? doc.template_id,
          },
          params,
        );
        try {
          await getQueue('document-parse').add(
            'parse',
            { documentId: String(id), condominiumId: condoId },
            { jobId: `parse:${id}:${Date.now()}` },
          );
        } catch {
          // Si la cola no está disponible en local, mantener en PENDING_REVIEW
        }
        break;
      }

      default:
        throw new BadRequest(`Acción desconocida: ${data.action}`);
    }

    await this.invalidateDashboardCache(condoId);
    return updated;
  }
}

export function registerInboundDocumentsService(app: Application) {
  const db = app.get('db') as Knex;
  const redis = app.get('redis') as Redis | undefined;

  app.use(
    'inbound-documents',
    new InboundDocumentsService(
      {
        Model: db,
        name: 'inbound_documents',
        id: 'id',
        paginate: { default: 50, max: 100 },
      },
      redis,
    ),
  );

  app.service('inbound-documents').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      create: [authorize({ roles: ['ADMIN', 'OWNER', 'RESIDENT'] })],
      patch: [authorize({ roles: ['ADMIN'] })],
      remove: [authorize({ roles: ['ADMIN'] })],
    },
    after: {
      create: [auditLog('inbound_documents')],
      patch: [auditLog('inbound_documents')],
      remove: [auditLog('inbound_documents')],
    },
  });
}
