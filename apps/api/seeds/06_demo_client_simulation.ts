import crypto from 'node:crypto';
import type { Knex } from 'knex';

/**
 * Simulación comercial lista para mostrar al cliente:
 * - Gastos de ejemplo aprobados
 * - Documentos en Bandeja (Excel parseado, PDF comprobante y 1 correo en cuarentena)
 * - 1 pago reportado pendiente de verificación FIFO
 * - 2 avisos comunitarios
 */
export async function seed(knex: Knex): Promise<void> {
  const condo = await knex('condominiums').where({ slug: 'torre-negrin' }).first();
  if (!condo) return;

  const admin = await knex('users').where({ email: 'admin.torrenegrin@gmail.com' }).first();
  const firstUnit = await knex('units').where({ condominium_id: condo.id, code: 'TA-01-01' }).first();
  const firstOwner = await knex('people').where({ condominium_id: condo.id, is_supplier: false }).first();
  const supplier = await knex('people').where({ condominium_id: condo.id, is_supplier: true }).first();
  const fund = await knex('funds').where({ condominium_id: condo.id, code: 'OPER' }).first();
  const catAsc = await knex('expense_categories').where({ condominium_id: condo.id, code: 'ASC' }).first();
  const catSeg = await knex('expense_categories').where({ condominium_id: condo.id, code: 'SEG' }).first();

  // 1. Gastos de demostración (idempotentes por número)
  const demoExpenses = [
    {
      number: 'GST-2026-900001',
      description: 'Mantenimiento preventivo mensual de ascensores (Torre A y B)',
      category_id: catAsc?.id ?? null,
      total: '1250.00',
      status: 'APPROVED',
    },
    {
      number: 'GST-2026-900002',
      description: 'Servicio de vigilancia y control de acceso 24/7',
      category_id: catSeg?.id ?? null,
      total: '1850.00',
      status: 'APPROVED',
    },
    {
      number: 'GST-2026-900003',
      description: 'Reparación bomba hidroneumática principal',
      category_id: catAsc?.id ?? null,
      total: '620.00',
      status: 'APPROVED',
    },
  ];

  for (const exp of demoExpenses) {
    const exists = await knex('expenses').where({ condominium_id: condo.id, number: exp.number }).first();
    if (!exists) {
      await knex('expenses').insert({
        condominium_id: condo.id,
        number: exp.number,
        supplier_id: supplier?.id ?? null,
        category_id: exp.category_id,
        fund_id: fund?.id ?? null,
        description: exp.description,
        issue_date: '2026-11-15',
        currency: 'USD',
        exchange_rate: 1,
        subtotal: exp.total,
        tax_amount: '0.00',
        total: exp.total,
        total_base: exp.total,
        distribution: 'ALIQUOT',
        status: exp.status,
        approved_by: admin?.id ?? null,
        approved_at: new Date(),
        created_by: admin?.id ?? null,
      });
    }
  }

  // 2. Documentos simulados en Bandeja (Excel + PDF + Cuarentena)
  const demoDocs = [
    {
      storageKey: `${condo.id}/demo/factura-ascensores-nov.xlsx`,
      name: 'factura-ascensores-nov.xlsx',
      mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      docKind: 'EXPENSE_INVOICE',
      status: 'PENDING_REVIEW',
      confidence: '0.960',
      parsedData: {
        invoiceNumber: 'FAC-2026-4412',
        issueDate: '2026-11-25',
        supplierName: 'Elevadores Andinos C.A.',
        description: 'Mantenimiento correctivo motor Torre A',
        total: '480.00',
        currency: 'USD',
      },
      personId: supplier?.id ?? null,
      unitId: null,
    },
    {
      storageKey: `${condo.id}/demo/comprobante-pago-TA-01-01.pdf`,
      name: 'comprobante-pago-TA-01-01.pdf',
      mime: 'application/pdf',
      docKind: 'PAYMENT_PROOF',
      status: 'PENDING_REVIEW',
      confidence: '1.000',
      parsedData: {
        reference: 'TRF-88442211',
        paidAt: '2026-11-28',
        unitCode: 'TA-01-01',
        amount: '105.00',
        currency: 'USD',
      },
      personId: firstOwner?.id ?? null,
      unitId: firstUnit?.id ?? null,
    },
    {
      storageKey: `${condo.id}/demo/remitente-desconocido.pdf`,
      name: 'factura-no-verificada.pdf',
      mime: 'application/pdf',
      docKind: 'EXPENSE_INVOICE',
      status: 'QUARANTINED',
      confidence: '0.450',
      parsedData: {
        note: 'Correo recibido de remitente externo no registrado en el CRM (bloqueado en cuarentena por seguridad).',
      },
      personId: null,
      unitId: null,
    },
  ];

  for (const d of demoDocs) {
    let file = await knex('files').where({ storage_key: d.storageKey }).first();
    if (!file) {
      [file] = await knex('files')
        .insert({
          condominium_id: condo.id,
          storage_key: d.storageKey,
          original_name: d.name,
          mime_type: d.mime,
          size_bytes: 24576,
          sha256: crypto.createHash('sha256').update(d.storageKey).digest('hex'),
          av_status: 'CLEAN',
          uploaded_by: admin?.id ?? null,
        })
        .returning('*');
    }

    const existsDoc = await knex('inbound_documents')
      .where({ condominium_id: condo.id, file_id: file.id })
      .first();
    if (!existsDoc) {
      await knex('inbound_documents').insert({
        condominium_id: condo.id,
        file_id: file.id,
        doc_kind: d.docKind,
        status: d.status,
        parsed_data: JSON.stringify(d.parsedData),
        confidence: d.confidence,
        parse_errors: JSON.stringify([]),
        person_id: d.personId,
        unit_id: d.unitId,
      });
    }
  }

  // 3. Pago reportado de prueba listo para probar "Verificar FIFO"
  if (firstUnit) {
    const payExists = await knex('payments')
      .where({ condominium_id: condo.id, number: 'PAG-2026-900001' })
      .first();
    if (!payExists) {
      await knex('payments').insert({
        condominium_id: condo.id,
        number: 'PAG-2026-900001',
        unit_id: firstUnit.id,
        payer_person_id: firstOwner?.id ?? null,
        method: 'TRANSFER',
        bank_reference: 'TRF-DEMO-900001',
        paid_at: '2026-11-29',
        currency: 'USD',
        exchange_rate: 1,
        amount: '95.00',
        amount_base: '95.00',
        status: 'REPORTED',
      });
    }
  }

  // 4. Avisos comunitarios
  const demoNotices = [
    {
      title: 'Mantenimiento programado de ascensores — Sábado 08:00 a 12:00',
      body: 'Se realizará mantenimiento preventivo en el ascensor par de Torre A. Agradecemos tomar previsiones.',
    },
    {
      title: 'Asamblea ordinaria de propietarios — Cierre anual',
      body: 'Se convoca a todos los propietarios a la asamblea ordinaria en el salón de usos múltiples para presentar el balance y presupuestos 2027.',
    },
  ];
  for (const n of demoNotices) {
    const exists = await knex('announcements')
      .where({ condominium_id: condo.id, title: n.title })
      .first();
    if (!exists) {
      await knex('announcements').insert({
        condominium_id: condo.id,
        title: n.title,
        body: n.body,
        published_at: new Date(),
        pinned: true,
        created_by: admin?.id ?? null,
      });
    }
  }
}
