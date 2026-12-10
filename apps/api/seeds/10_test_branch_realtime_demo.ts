import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import type { Knex } from 'knex';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

export async function seed(knex: Knex): Promise<void> {
  const aracay = await knex('condominiums').where({ slug: 'residencias-aracay' }).first();
  if (!aracay) return;

  const rounds = 10;
  const demoPassword = process.env.SEED_DEMO_PASSWORD ?? 'Condo2026!';
  const demoHash = await bcrypt.hash(demoPassword, rounds);

  const superEmail = process.env.SEED_SUPERADMIN_EMAIL ?? 'superadmin@condominio.local';
  const superPassword = process.env.SEED_SUPERADMIN_PASSWORD ?? 'ChangeMe123!';
  const superHash = await bcrypt.hash(superPassword, rounds);

  // 1. Asegurar Superadministrador desbloqueado y activo
  const superUser = await knex('users').where({ email: superEmail }).first();
  if (superUser) {
    await knex('users').where({ id: superUser.id }).update({
      password_hash: superHash,
      is_super_admin: true,
      is_active: true,
      failed_login_count: 0,
      locked_until: null,
    });
  }

  // 2. Roles de demostración para Residencias Aracay (BOARD, STAFF, OWNER)
  const aracayDemoUsers: Array<{
    email: string;
    firstName: string;
    lastName: string;
    role: 'BOARD' | 'STAFF' | 'OWNER';
  }> = [
    {
      email: 'junta.aracay@gmail.com',
      firstName: 'Marta',
      lastName: 'Rojas (Tesorera)',
      role: 'BOARD',
    },
    {
      email: 'operador.aracay@gmail.com',
      firstName: 'José',
      lastName: 'Morales (Operaciones)',
      role: 'STAFF',
    },
    {
      email: 'propietario.aracay@gmail.com',
      firstName: 'Glenda T.',
      lastName: 'Alzurú V.',
      role: 'OWNER',
    },
  ];

  for (const def of aracayDemoUsers) {
    let u = await knex('users').where({ email: def.email }).first();
    if (!u) {
      [u] = await knex('users')
        .insert({
          email: def.email,
          password_hash: demoHash,
          first_name: def.firstName,
          last_name: def.lastName,
          is_super_admin: false,
          is_active: true,
          email_verified_at: new Date(),
        })
        .returning('*');
    } else {
      [u] = await knex('users')
        .where({ id: u.id })
        .update({
          password_hash: demoHash,
          is_active: true,
          failed_login_count: 0,
          locked_until: null,
        })
        .returning('*');
    }

    const mem = await knex('memberships')
      .where({ user_id: u.id, condominium_id: aracay.id })
      .first();
    if (!mem) {
      await knex('memberships').insert({
        user_id: u.id,
        condominium_id: aracay.id,
        role: def.role,
        is_active: true,
      });
    } else {
      await knex('memberships').where({ id: mem.id }).update({ role: def.role, is_active: true });
    }
  }

  const adminAracay = await knex('users').where({ email: 'admin.aracay@gmail.com' }).first();
  if (adminAracay) {
    await knex('users').where({ id: adminAracay.id }).update({
      password_hash: demoHash,
      failed_login_count: 0,
      locked_until: null,
    });
  }
  const unit2D =
    (await knex('units').where({ condominium_id: aracay.id, code: '2-D' }).first()) ??
    (await knex('units').where({ condominium_id: aracay.id }).first());
  const ownerGlenda =
    (await knex('people')
      .where({ condominium_id: aracay.id, document_number: '10.786.129' })
      .first()) ??
    (await knex('people').where({ condominium_id: aracay.id, is_supplier: false }).first());

  // Vincular usuario propietario.aracay@gmail.com con la ficha CRM de Glenda Alzurú si aplica
  const ownerUser = await knex('users').where({ email: 'propietario.aracay@gmail.com' }).first();
  if (ownerGlenda && ownerUser && !ownerGlenda.user_id) {
    await knex('people').where({ id: ownerGlenda.id }).update({ user_id: ownerUser.id });
  }

  // 3. Documentos entrantes en tiempo real para Bandeja de Residencias Aracay
  const aracayDocs = [
    {
      storageKey: `${aracay.id}/demo/corpoelec-aracay-dic-2026.pdf`,
      name: 'corpoelec-aracay-dic-2026.pdf',
      mime: 'application/pdf',
      docKind: 'EXPENSE_INVOICE',
      status: 'PENDING_REVIEW',
      confidence: '0.980',
      parsedData: {
        invoiceNumber: 'CORP-2026-12084',
        issueDate: '2026-12-05',
        supplierName: 'CORPOELEC — Áreas Comunes y Sótano',
        description: 'Servicio eléctrico áreas comunes período 12-2026',
        total: '98.40',
        currency: 'USD',
      },
      personId: null,
      unitId: null,
    },
    {
      storageKey: `${aracay.id}/demo/hidrocapital-aracay-dic-2026.xlsx`,
      name: 'hidrocapital-aracay-dic-2026.xlsx',
      mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      docKind: 'EXPENSE_INVOICE',
      status: 'PENDING_REVIEW',
      confidence: '0.950',
      parsedData: {
        invoiceNumber: 'HID-2026-8831',
        issueDate: '2026-12-06',
        supplierName: 'HIDROCAPITAL',
        description: 'Suministro de agua potable Residencias Aracay',
        total: '47.50',
        currency: 'USD',
      },
      personId: null,
      unitId: null,
    },
    {
      storageKey: `${aracay.id}/demo/pago-movil-apto-2D-dic.pdf`,
      name: 'pago-movil-apto-2D-dic.pdf',
      mime: 'application/pdf',
      docKind: 'PAYMENT_PROOF',
      status: 'PENDING_REVIEW',
      confidence: '1.000',
      parsedData: {
        reference: 'PM-0102-994812',
        paidAt: '2026-12-08',
        unitCode: unit2D?.code ?? '2-D',
        payerName: 'GLENDA T. ALZURÚ V.',
        bank: '0102 - Banco de Venezuela',
        amount: '15.94',
        currency: 'USD',
      },
      personId: ownerGlenda?.id ?? null,
      unitId: unit2D?.id ?? null,
    },
    {
      storageKey: `${aracay.id}/demo/adjunto-remitente-externo.pdf`,
      name: 'presupuesto-no-solicitado.pdf',
      mime: 'application/pdf',
      docKind: 'EXPENSE_INVOICE',
      status: 'QUARANTINED',
      confidence: '0.410',
      parsedData: {
        note: 'Remitente externo desconocido no registrado en el directorio CRM (retenido en cuarentena preventiva).',
        senderEmail: 'ventas.externas@proveedor-desconocido.com',
      },
      personId: null,
      unitId: null,
    },
  ];

  for (const d of aracayDocs) {
    let file = await knex('files').where({ storage_key: d.storageKey }).first();
    if (!file) {
      [file] = await knex('files')
        .insert({
          condominium_id: aracay.id,
          storage_key: d.storageKey,
          original_name: d.name,
          mime_type: d.mime,
          size_bytes: 28672,
          sha256: crypto.createHash('sha256').update(d.storageKey).digest('hex'),
          av_status: 'CLEAN',
          uploaded_by: adminAracay?.id ?? null,
        })
        .returning('*');
    }

    const existsDoc = await knex('inbound_documents')
      .where({ condominium_id: aracay.id, file_id: file.id })
      .first();
    if (!existsDoc) {
      await knex('inbound_documents').insert({
        condominium_id: aracay.id,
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

  // 4. Pagos reportados pendientes de verificación FIFO en Residencias Aracay
  if (unit2D) {
    const reportedPayments = [
      {
        number: 'PAG-ARA-900001',
        method: 'MOBILE_PAYMENT',
        ref: 'PM-0102-994812',
        amount: '15.94',
        paidAt: '2026-12-08',
      },
      {
        number: 'PAG-ARA-900002',
        method: 'TRANSFER',
        ref: 'TRF-0134-773190',
        amount: '31.88',
        paidAt: '2026-12-09',
      },
    ];
    for (const rp of reportedPayments) {
      const exists = await knex('payments')
        .where({ condominium_id: aracay.id, number: rp.number })
        .first();
      if (!exists) {
        await knex('payments').insert({
          condominium_id: aracay.id,
          number: rp.number,
          unit_id: unit2D.id,
          payer_person_id: ownerGlenda?.id ?? null,
          method: rp.method,
          bank_reference: rp.ref,
          paid_at: rp.paidAt,
          currency: 'USD',
          exchange_rate: 1,
          amount: rp.amount,
          amount_base: rp.amount,
          status: 'REPORTED',
        });
      }
    }
  }

  // 5. Avisos oficiales de Residencias Aracay
  const aracayNotices = [
    {
      title: 'Relación de gastos emitida — Recibos con QR Pago Móvil disponibles',
      body: 'Ya se encuentra publicada la relación de gastos comunes y Fondo de Reserva (25%). Pueden descargar su recibo en PDF con código QR para los 25 bancos SUDEBAN desde el Portal del Propietario.',
      pinned: true,
    },
    {
      title: 'Mantenimiento preventivo de bombas e hidroneumático — Sábado 8:00 a.m.',
      body: 'Informamos a los vecinos de Residencias Aracay que este sábado de 8:00 a.m. a 11:30 a.m. se realizará limpieza y calibración del sistema hidroneumático.',
      pinned: true,
    },
    {
      title: 'Convocatoria a Junta de Condominio — Revisión de cierre trimestral',
      body: 'Se invita a los miembros de la Junta y propietarios interesados a revisar la bitácora de auditoría y conciliación bancaria en el salón de planta baja.',
      pinned: false,
    },
  ];

  for (const n of aracayNotices) {
    const exists = await knex('announcements')
      .where({ condominium_id: aracay.id, title: n.title })
      .first();
    if (!exists) {
      await knex('announcements').insert({
        condominium_id: aracay.id,
        title: n.title,
        body: n.body,
        published_at: new Date(),
        pinned: n.pinned,
        created_by: adminAracay?.id ?? null,
      });
    }
  }

  // 6. Interacciones CRM de ejemplo en Residencias Aracay
  if (ownerGlenda) {
    const existingCrm = await knex('crm_interactions')
      .where({ condominium_id: aracay.id, person_id: ownerGlenda.id })
      .first();
    if (!existingCrm) {
      await knex('crm_interactions').insert([
        {
          condominium_id: aracay.id,
          person_id: ownerGlenda.id,
          unit_id: unit2D?.id ?? null,
          type: 'EMAIL',
          subject: 'Envío de comprobante Pago Móvil Apto 2-D',
          body: 'Propietaria remitió comprobante PM-0102-994812 por US$ 15.94 al buzón inteligente.',
          status: 'DONE',
          created_by: adminAracay?.id ?? null,
        },
        {
          condominium_id: aracay.id,
          person_id: ownerGlenda.id,
          unit_id: unit2D?.id ?? null,
          type: 'WHATSAPP',
          subject: 'Confirmación de recepción en Bandeja',
          body: 'Se confirmó recepción automática y paso a conciliación FIFO.',
          status: 'OPEN',
          created_by: adminAracay?.id ?? null,
        },
      ]);
    }
  }

  // 7. Factura de NOVIEMBRE 2026 pendiente (US$ 15.94) para Glenda Alzurú (Apto 2-D) — Prueba de Pago en Efectivo
  let novPeriod = await knex('billing_periods')
    .where({ condominium_id: aracay.id, year: 2026, month: 11 })
    .first();
  if (!novPeriod) {
    [novPeriod] = await knex('billing_periods')
      .insert({
        condominium_id: aracay.id,
        year: 2026,
        month: 11,
        label: 'NOVIEMBRE 2026',
        issue_date: '2026-11-09',
        due_date: '2026-11-15',
        reserve_pct: 25,
        status: 'ISSUED',
        total_expenses: '457.67',
        total_charged: '572.09',
      })
      .returning('*');
  }

  if (unit2D && novPeriod) {
    const existingNov2D = await knex('charges')
      .where({ condominium_id: aracay.id, number: 'ARA-2026-11-2-D' })
      .first();
    if (!existingNov2D) {
      await knex('charges').insert({
        condominium_id: aracay.id,
        billing_period_id: novPeriod.id,
        unit_id: unit2D.id,
        type: 'ORDINARY',
        number: 'ARA-2026-11-2-D',
        description: 'Cuota ordinaria — NOVIEMBRE 2026 ',
        aliquot_applied: unit2D.aliquot ?? '2.786300',
        due_date: '2026-11-15',
        amount: '15.94',
        amount_paid: '0.00',
        status: 'OVERDUE',
      });
    }
  }

  // 8. Segundo Propietario de Prueba (vecino.aracay@gmail.com · Apto 8-D) — Prueba de Transferencia / Pago Móvil con Capture
  const unit8D = await knex('units').where({ condominium_id: aracay.id, code: '8-D' }).first();
  if (unit8D) {
    let vecinoUser = await knex('users').where({ email: 'vecino.aracay@gmail.com' }).first();
    if (!vecinoUser) {
      [vecinoUser] = await knex('users')
        .insert({
          email: 'vecino.aracay@gmail.com',
          password_hash: demoHash,
          first_name: 'Roberto',
          last_name: 'Salazar (Apto 8-D)',
          is_super_admin: false,
          is_active: true,
          email_verified_at: new Date(),
        })
        .returning('*');
    } else {
      [vecinoUser] = await knex('users')
        .where({ id: vecinoUser.id })
        .update({
          password_hash: demoHash,
          is_active: true,
          failed_login_count: 0,
          locked_until: null,
        })
        .returning('*');
    }

    const mem8D = await knex('memberships')
      .where({ user_id: vecinoUser.id, condominium_id: aracay.id })
      .first();
    if (!mem8D) {
      await knex('memberships').insert({
        user_id: vecinoUser.id,
        condominium_id: aracay.id,
        role: 'OWNER',
        is_active: true,
      });
    }

    const owner8DLink = await knex('unit_memberships')
      .where({ condominium_id: aracay.id, unit_id: unit8D.id })
      .first();
    if (owner8DLink) {
      await knex('people').where({ id: owner8DLink.person_id }).update({ user_id: vecinoUser.id });
    } else {
      const [person8D] = await knex('people')
        .insert({
          condominium_id: aracay.id,
          user_id: vecinoUser.id,
          kind: 'NATURAL',
          first_name: 'ROBERTO',
          last_name: 'SALAZAR',
          document_type: 'V',
          document_number: '14.522.890',
          is_supplier: false,
        })
        .returning('*');
      await knex('unit_memberships').insert({
        condominium_id: aracay.id,
        unit_id: unit8D.id,
        person_id: person8D.id,
        role: 'OWNER',
        is_billing_contact: true,
      });
    }

    // Asegurar factura de Noviembre 2026 también para Apto 8-D (US$ 11.83)
    if (novPeriod) {
      const existingNov8D = await knex('charges')
        .where({ condominium_id: aracay.id, number: 'ARA-2026-11-8-D' })
        .first();
      if (!existingNov8D) {
        await knex('charges').insert({
          condominium_id: aracay.id,
          billing_period_id: novPeriod.id,
          unit_id: unit8D.id,
          type: 'ORDINARY',
          number: 'ARA-2026-11-8-D',
          description: 'Cuota ordinaria — NOVIEMBRE 2026 ',
          aliquot_applied: unit8D.aliquot ?? '2.067800',
          due_date: '2026-11-15',
          amount: '11.83',
          amount_paid: '0.00',
          status: 'OVERDUE',
        });
      }
    }
  }

  // 9. Factura de DICIEMBRE 2026 (emitida 2026-12-09 · pendiente) para Glenda (2-D) y Roberto Salazar (8-D)
  let decPeriod = await knex('billing_periods')
    .where({ condominium_id: aracay.id, year: 2026, month: 12 })
    .first();
  if (!decPeriod) {
    [decPeriod] = await knex('billing_periods')
      .insert({
        condominium_id: aracay.id,
        year: 2026,
        month: 12,
        label: 'DICIEMBRE 2026',
        issue_date: '2026-12-09',
        due_date: '2026-12-09',
        reserve_pct: 25,
        status: 'ISSUED',
        total_expenses: '457.67',
        total_charged: '572.09',
      })
      .returning('*');
  }

  if (unit2D && decPeriod) {
    const existingDec2D = await knex('charges')
      .where({ condominium_id: aracay.id, number: 'ARA-2026-12-2-D' })
      .first();
    if (!existingDec2D) {
      await knex('charges').insert({
        condominium_id: aracay.id,
        billing_period_id: decPeriod.id,
        unit_id: unit2D.id,
        type: 'ORDINARY',
        number: 'ARA-2026-12-2-D',
        description: 'Cuota ordinaria — DICIEMBRE 2026',
        aliquot_applied: unit2D.aliquot ?? '2.786300',
        due_date: '2026-12-09',
        amount: '15.94',
        amount_paid: '0.00',
        status: 'PENDING',
      });
    }
  }

  if (unit8D && decPeriod) {
    const existingDec8D = await knex('charges')
      .where({ condominium_id: aracay.id, number: 'ARA-2026-12-8-D' })
      .first();
    if (!existingDec8D) {
      await knex('charges').insert({
        condominium_id: aracay.id,
        billing_period_id: decPeriod.id,
        unit_id: unit8D.id,
        type: 'ORDINARY',
        number: 'ARA-2026-12-8-D',
        description: 'Cuota ordinaria — DICIEMBRE 2026',
        aliquot_applied: unit8D.aliquot ?? '2.067800',
        due_date: '2026-12-09',
        amount: '11.83',
        amount_paid: '0.00',
        status: 'PENDING',
      });
    }
  }
}
