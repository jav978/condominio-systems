import { authenticate } from '@feathersjs/authentication';
import { BadRequest, NotFound } from '@feathersjs/errors';
import { KnexService } from '@feathersjs/knex';
import type { Application, Id, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import { getQueue } from '../../queues.js';
import type { CondoParams } from '../../types.js';

class InboundDocumentsService extends KnexService {
  override async patch(id: Id | null, data: Record<string, any>, params?: Params) {
    if (!id || !data?.action) {
      return super.patch(id, data, params);
    }

    const condoParams = (params ?? {}) as CondoParams;
    const db = this.options.Model as Knex;
    const condoId = condoParams.condominiumId!;
    const userId = condoParams.user?.id ?? null;

    const doc = await db('inbound_documents')
      .where({ id: String(id), condominium_id: condoId })
      .first();

    if (!doc) {
      throw new NotFound('Documento entrante no encontrado.');
    }

    switch (data.action) {
      case 'approve': {
        if (!['PARSED', 'PENDING_REVIEW'].includes(doc.status)) {
          throw new BadRequest(
            `No se puede aprobar un documento en estado ${doc.status}. Debe estar en PARSED o PENDING_REVIEW.`,
          );
        }
        const mergedParsed = data.parsed_data
          ? { ...(doc.parsed_data ?? {}), ...data.parsed_data }
          : doc.parsed_data;

        return super.patch(
          id,
          {
            status: 'APPROVED',
            parsed_data: mergedParsed,
            person_id: data.person_id ?? doc.person_id,
            unit_id: data.unit_id ?? doc.unit_id,
            reviewed_by: userId,
            reviewed_at: new Date(),
            reject_reason: null,
          },
          params,
        );
      }

      case 'reject': {
        const reason = String(data.reject_reason ?? '').trim();
        if (!reason) {
          throw new BadRequest('Debes indicar un motivo (reject_reason) para rechazar.');
        }
        return super.patch(
          id,
          {
            status: 'REJECTED',
            reviewed_by: userId,
            reviewed_at: new Date(),
            reject_reason: reason,
          },
          params,
        );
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
        return super.patch(
          id,
          {
            person_id: data.person_id ?? doc.person_id,
            unit_id: data.unit_id ?? doc.unit_id,
            status: doc.status === 'QUARANTINED' ? 'PENDING_REVIEW' : doc.status,
          },
          params,
        );
      }

      case 'reprocess': {
        const updated = await super.patch(
          id,
          {
            status: 'PENDING_PARSE',
            parse_errors: JSON.stringify([]),
            template_id: data.template_id ?? doc.template_id,
          },
          params,
        );
        await getQueue('document-parse').add(
          'parse',
          { documentId: String(id), condominiumId: condoId },
          { jobId: `parse:${id}:${Date.now()}` },
        );
        return updated;
      }

      default:
        throw new BadRequest(`Acción desconocida: ${data.action}`);
    }
  }
}

export function registerInboundDocumentsService(app: Application) {
  const db = app.get('db') as Knex;

  app.use(
    'inbound-documents',
    new InboundDocumentsService({
      Model: db,
      name: 'inbound_documents',
      id: 'id',
      paginate: { default: 50, max: 100 },
    }),
  );

  app.service('inbound-documents').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      create: [authorize({ roles: ['ADMIN'] })],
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
