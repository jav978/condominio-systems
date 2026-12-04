import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { authenticate } from '@feathersjs/authentication';
import { NotFound } from '@feathersjs/errors';
import type { Application, Id, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoParams } from '../../types.js';

const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT ?? 'http://localhost:9100',
  region: process.env.S3_REGION ?? 'us-east-1',
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY ?? 'condo_minio_admin',
    secretAccessKey: process.env.S3_SECRET_KEY ?? 'change_me_minio_secret_key',
  },
});

class FilesService {
  constructor(private readonly db: Knex) {}

  async get(id: Id, params: Params) {
    const condoParams = params as CondoParams;
    const condoId = condoParams.condominiumId!;

    const file = await this.db('files')
      .where({ id: String(id), condominium_id: condoId })
      .first();

    if (!file) {
      throw new NotFound('Archivo no encontrado.');
    }

    const ttl = Number(process.env.S3_SIGNED_URL_TTL ?? 300);
    const bucket = process.env.S3_BUCKET ?? 'condo-files';

    const downloadUrl = await getSignedUrl(
      s3,
      new GetObjectCommand({
        Bucket: bucket,
        Key: file.storage_key,
        ResponseContentDisposition: `attachment; filename="${file.original_name.replace(/"/g, '')}"`,
      }),
      { expiresIn: ttl },
    );

    await this.db('audit_logs').insert({
      condominium_id: condoId,
      user_id: condoParams.user?.id ?? null,
      action: 'DOWNLOAD',
      entity: 'files',
      entity_id: file.id,
      ip: condoParams.ip ?? null,
      request_id: condoParams.requestId ?? null,
    });

    return {
      id: file.id,
      original_name: file.original_name,
      mime_type: file.mime_type,
      size_bytes: file.size_bytes,
      downloadUrl,
      expiresInSeconds: ttl,
    };
  }
}

export function registerFilesService(app: Application) {
  const db = app.get('db') as Knex;
  app.use('files', new FilesService(db));
  app.service('files').hooks({
    before: {
      all: [
        authenticate('jwt'),
        tenantScope(),
        authorize({ roles: ['ADMIN', 'BOARD', 'STAFF', 'OWNER', 'RESIDENT'] }),
      ],
    },
  });
}
