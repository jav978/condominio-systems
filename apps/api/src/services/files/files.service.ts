import crypto from 'node:crypto';
import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { authenticate } from '@feathersjs/authentication';
import { BadRequest, MethodNotAllowed, NotFound } from '@feathersjs/errors';
import type { Application, Id, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoParams } from '../../types.js';

const ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
]);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT ?? 'http://localhost:9100',
  region: process.env.S3_REGION ?? 'us-east-1',
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY ?? 'condo_minio_admin',
    secretAccessKey: process.env.S3_SECRET_KEY ?? 'change_me_minio_secret_key',
  },
});

let bucketChecked = false;
async function ensureBucket(bucket: string) {
  if (bucketChecked) return;
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    bucketChecked = true;
  } catch {
    try {
      await s3.send(new CreateBucketCommand({ Bucket: bucket }));
      bucketChecked = true;
    } catch {
      // Ignorar si MinIO no está accesible temporalmente en desarrollo
    }
  }
}

class FilesService {
  constructor(private readonly db: Knex) {}

  async find(params: Params) {
    const condoParams = params as CondoParams;
    const condoId = condoParams.condominiumId!;
    const fiscalYear = params.query?.fiscalYear ? String(params.query.fiscalYear) : null;

    let qb = this.db('files')
      .where({ condominium_id: condoId })
      .orderBy('created_at', 'desc')
      .limit(100);

    if (fiscalYear && /^\d{4}$/.test(fiscalYear)) {
      qb = qb.andWhere('storage_key', 'like', `${condoId}/ejercicio-${fiscalYear}/%`);
    }

    const data = await qb;
    return { total: data.length, data };
  }

  async create(
    data: {
      original_name?: string;
      mime_type?: string;
      content_base64?: string;
      category?: 'comprobantes' | 'facturas' | 'reportes' | 'documentos';
      fiscal_year?: number;
    },
    params: Params,
  ) {
    const condoParams = params as CondoParams;
    const condoId = condoParams.condominiumId!;
    const userId = condoParams.user?.id ?? null;

    const originalName = String(data.original_name ?? '').trim();
    const mimeType = String(data.mime_type ?? 'application/octet-stream').trim().toLowerCase();
    const rawB64 = String(data.content_base64 ?? '').replace(/^data:[^;]+;base64,/, '');

    if (!originalName || !rawB64) {
      throw new BadRequest('Se requieren original_name y content_base64 para almacenar el archivo.');
    }
    if (!ALLOWED_MIMES.has(mimeType)) {
      throw new BadRequest(`Formato de archivo no permitido (${mimeType}). Usa PDF, PNG, JPG, CSV o XLSX.`);
    }

    const buf = Buffer.from(rawB64, 'base64');
    if (buf.byteLength === 0 || buf.byteLength > MAX_UPLOAD_BYTES) {
      throw new BadRequest('El archivo excede el tamaño máximo permitido (10 MB) o está vacío.');
    }

    const fiscalYear = Number(data.fiscal_year ?? new Date().getUTCFullYear());
    const category = data.category ?? 'comprobantes';
    const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180);
    const storageKey = `${condoId}/ejercicio-${fiscalYear}/${category}/${crypto.randomUUID()}-${safeName}`;
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    const bucket = process.env.S3_BUCKET ?? 'condo-files';

    await ensureBucket(bucket);
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: storageKey,
        Body: buf,
        ContentType: mimeType,
        Metadata: {
          condominium_id: condoId,
          fiscal_year: String(fiscalYear),
          sha256,
        },
      }),
    );

    const [saved] = await this.db('files')
      .insert({
        condominium_id: condoId,
        storage_key: storageKey,
        original_name: originalName,
        mime_type: mimeType,
        size_bytes: buf.byteLength,
        sha256,
        av_status: 'CLEAN',
        uploaded_by: userId,
      })
      .returning('*');

    await this.db('audit_logs').insert({
      condominium_id: condoId,
      user_id: userId,
      action: 'UPLOAD',
      entity: 'files',
      entity_id: saved.id,
      after: { storage_key: storageKey, mime_type: mimeType, size_bytes: buf.byteLength, fiscal_year: fiscalYear },
      ip: condoParams.ip ?? null,
      request_id: condoParams.requestId ?? null,
    });

    return saved;
  }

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
      storage_key: file.storage_key,
      original_name: file.original_name,
      mime_type: file.mime_type,
      size_bytes: file.size_bytes,
      downloadUrl,
      expiresInSeconds: ttl,
    };
  }

  async remove() {
    throw new MethodNotAllowed(
      'Los soportes documentales no pueden eliminarse durante el ejercicio fiscal por control de auditoría.',
    );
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
