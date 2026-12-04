import path from 'node:path';
import type { Knex } from 'knex';
import type { Logger } from 'pino';
import { getObjectBuffer } from '../lib/s3.js';
import { parseCsvBuffer, parseExcelBuffer } from '../parsers/excel-parser.js';
import { parsePdfBuffer } from '../parsers/pdf-parser.js';

export async function processDocumentParse(
  db: Knex,
  logger: Logger,
  payload: { documentId: string; condominiumId: string },
) {
  const doc = await db('inbound_documents')
    .where({ id: payload.documentId, condominium_id: payload.condominiumId })
    .first();
  if (!doc) return;

  const file = await db('files').where({ id: doc.file_id }).first();
  if (!file) {
    await db('inbound_documents').where({ id: doc.id }).update({
      status: 'FAILED',
      parse_errors: JSON.stringify(['Archivo asociado no encontrado.']),
    });
    return;
  }

  const ext = path.extname(file.original_name).replace(/^\./, '').toLowerCase();
  const fileType = ext === 'pdf' ? 'PDF' : ext === 'csv' ? 'CSV' : 'XLSX';

  const template = doc.template_id
    ? await db('import_templates').where({ id: doc.template_id }).first()
    : await db('import_templates')
        .where({ condominium_id: doc.condominium_id, file_type: fileType, is_default: true })
        .first();

  try {
    const buffer = await getObjectBuffer(file.storage_key);
    let output;

    if (fileType === 'PDF') {
      output = await parsePdfBuffer(buffer, template?.pdf_rules);
    } else if (fileType === 'CSV') {
      output = parseCsvBuffer(buffer, template?.column_map ?? {});
    } else {
      output = await parseExcelBuffer(buffer, template?.column_map ?? {}, {
        sheetName: template?.sheet_name,
        headerRow: template?.header_row ?? 1,
      });
    }

    await db('inbound_documents')
      .where({ id: doc.id })
      .update({
        template_id: template?.id ?? doc.template_id,
        parsed_data: JSON.stringify(output.parsedData),
        confidence: output.confidence,
        parse_errors: JSON.stringify(output.errors),
        status: 'PENDING_REVIEW',
        attempts: (doc.attempts ?? 0) + 1,
        updated_at: new Date(),
      });

    logger.info(
      { documentId: doc.id, fileType, confidence: output.confidence },
      'Documento parseado y enviado a bandeja de revisión',
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error desconocido al parsear documento';
    await db('inbound_documents')
      .where({ id: doc.id })
      .update({
        status: 'FAILED',
        parse_errors: JSON.stringify([msg]),
        attempts: (doc.attempts ?? 0) + 1,
        updated_at: new Date(),
      });
    throw err;
  }
}
