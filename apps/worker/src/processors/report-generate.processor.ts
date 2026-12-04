import type { Knex } from 'knex';
import type { Logger } from 'pino';
import { sha256Buffer } from '../lib/crypto.js';
import { putObjectBuffer } from '../lib/s3.js';
import { buildExcelReportBuffer, type ReportTableInput } from '../reports/excel-report.js';
import { buildPdfReportBuffer } from '../reports/pdf-report.js';

export async function processReportGenerate(
  db: Knex,
  logger: Logger,
  payload: { reportId: string; condominiumId: string },
) {
  const report = await db('reports')
    .where({ id: payload.reportId, condominium_id: payload.condominiumId })
    .first();
  if (!report) return;

  await db('reports').where({ id: report.id }).update({ status: 'RUNNING', updated_at: new Date() });

  try {
    const condo = await db('condominiums').where({ id: report.condominium_id }).first();
    const condoName = condo?.name ?? 'Condominio';
    const generatedAt = new Date().toISOString().slice(0, 10);

    let table: ReportTableInput;

    if (report.type === 'DELINQUENCY') {
      const rows = await db('v_delinquency_aging')
        .where({ condominium_id: report.condominium_id })
        .orderBy('total_overdue', 'desc');
      table = {
        condominiumName: condoName,
        title: 'Reporte de Morosidad y Antigüedad de Saldos',
        subtitle: `Generado el ${generatedAt}`,
        columns: [
          { header: 'Unidad', key: 'unit_code', width: 16 },
          { header: '1-30 días', key: 'days_1_30', width: 16, isMoney: true },
          { header: '31-60 días', key: 'days_31_60', width: 16, isMoney: true },
          { header: '61-90 días', key: 'days_61_90', width: 16, isMoney: true },
          { header: '> 90 días', key: 'days_over_90', width: 16, isMoney: true },
          { header: 'Total Vencido', key: 'total_overdue', width: 18, isMoney: true },
        ],
        rows,
      };
    } else if (report.type === 'EXPENSE_LIST') {
      const rows = await db('expenses')
        .where({ condominium_id: report.condominium_id })
        .whereNot({ status: 'VOID' })
        .orderBy('issue_date', 'desc')
        .select('number', 'issue_date', 'description', 'status', 'currency', 'total_base');
      table = {
        condominiumName: condoName,
        title: 'Relación de Gastos del Condominio',
        subtitle: `Generado el ${generatedAt}`,
        columns: [
          { header: 'Número', key: 'number', width: 18 },
          { header: 'Fecha', key: 'issue_date', width: 14 },
          { header: 'Descripción', key: 'description', width: 38 },
          { header: 'Estado', key: 'status', width: 14 },
          { header: 'Moneda', key: 'currency', width: 10 },
          { header: 'Total Base', key: 'total_base', width: 16, isMoney: true },
        ],
        rows,
      };
    } else {
      // ACCOUNT_STATEMENT (por defecto)
      const rows = await db('v_unit_balances')
        .where({ condominium_id: report.condominium_id })
        .orderBy('unit_code', 'asc');
      table = {
        condominiumName: condoName,
        title: 'Estado de Cuenta General por Unidad',
        subtitle: `Generado el ${generatedAt}`,
        columns: [
          { header: 'Unidad', key: 'unit_code', width: 16 },
          { header: 'Alícuota (%)', key: 'aliquot', width: 16 },
          { header: 'Vencimiento más antiguo', key: 'oldest_unpaid_due_date', width: 24 },
          { header: 'Saldo', key: 'balance', width: 18, isMoney: true },
        ],
        rows,
      };
    }

    const isPdf = report.format === 'PDF';
    const buffer = isPdf
      ? await buildPdfReportBuffer(table)
      : await buildExcelReportBuffer(table);

    const ext = isPdf ? 'pdf' : 'xlsx';
    const mime = isPdf
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const hash = sha256Buffer(buffer);
    const storageKey = `${report.condominium_id}/reports/${report.id}.${ext}`;

    await putObjectBuffer(storageKey, buffer, mime);

    const [fileRow] = await db('files')
      .insert({
        condominium_id: report.condominium_id,
        storage_key: storageKey,
        original_name: `${report.type.toLowerCase()}-${generatedAt}.${ext}`,
        mime_type: mime,
        size_bytes: buffer.length,
        sha256: hash,
        av_status: 'SKIPPED',
        uploaded_by: report.requested_by,
      })
      .returning('*');

    await db('reports').where({ id: report.id }).update({
      status: 'READY',
      file_id: fileRow.id,
      error: null,
      updated_at: new Date(),
    });

    logger.info({ reportId: report.id, format: report.format, bytes: buffer.length }, 'Reporte generado');
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error generando reporte';
    await db('reports').where({ id: report.id }).update({
      status: 'FAILED',
      error: msg,
      updated_at: new Date(),
    });
    throw err;
  }
}
