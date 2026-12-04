import type { Knex } from 'knex';

export async function seed(knex: Knex): Promise<void> {
  const condo = await knex('condominiums').where({ slug: 'torre-negrin' }).first();
  if (!condo) return;

  const templates = [
    {
      name: 'Factura de Gasto — Excel Estándar',
      doc_kind: 'EXPENSE_INVOICE',
      file_type: 'XLSX',
      header_row: 1,
      column_map: {
        invoiceNumber: 'A',
        issueDate: 'B',
        supplierName: 'C',
        description: 'D',
        subtotal: 'E',
        taxAmount: 'F',
        total: 'G',
        currency: 'H',
      },
      pdf_rules: {},
      match_rules: { subjectKeywords: ['factura', 'gasto', 'invoice'] },
      is_default: true,
    },
    {
      name: 'Comprobante de Pago — PDF Estándar',
      doc_kind: 'PAYMENT_PROOF',
      file_type: 'PDF',
      header_row: 1,
      column_map: {},
      pdf_rules: {
        reference: '(?:Ref(?:erencia)?|Comprobante|Operaci[oó]n)[:\\s#]*([A-Z0-9-]{4,30})',
        amount: '(?:Total|Monto|Importe|US\\$|USD|\\$)[:\\s]*([0-9.,]+)',
        paidAt: '(\\d{4}-\\d{2}-\\d{2}|\\d{2}/\\d{2}/\\d{4})',
        unitCode: '\\b(T[AB]-\\d{2}-\\d{2})\\b',
      },
      match_rules: { subjectKeywords: ['pago', 'transferencia', 'comprobante', 'recibo'] },
      is_default: true,
    },
  ];

  for (const tpl of templates) {
    const exists = await knex('import_templates')
      .where({ condominium_id: condo.id, name: tpl.name })
      .first();
    if (!exists) {
      await knex('import_templates').insert({
        condominium_id: condo.id,
        name: tpl.name,
        doc_kind: tpl.doc_kind,
        file_type: tpl.file_type,
        header_row: tpl.header_row,
        column_map: JSON.stringify(tpl.column_map),
        pdf_rules: JSON.stringify(tpl.pdf_rules),
        match_rules: JSON.stringify(tpl.match_rules),
        is_default: tpl.is_default,
      });
    }
  }
}
