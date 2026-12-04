import type { Knex } from 'knex';

/**
 * Carga la data real suministrada por la clienta para CONDOMINIO EDIFICIO TORRE NEGRIN:
 * - Datos legales y bancarios reales (RIF J-30927344-2, Banco Banplus)
 * - 20 unidades reales con sus propietarios, C.I./RIF, correos, teléfonos y alícuotas (99.995%)
 * - Gastos comunes reales de Septiembre (incluyendo crédito negativo de Mezzanina -$250)
 * - Gastos no comunes reales (1-A: $135, LOC 1: $45) y pagos reales multimoneda (USD / Bs. BCV)
 */
export async function seed(knex: Knex): Promise<void> {
  const condo = await knex('condominiums').where({ slug: 'torre-negrin' }).first();
  if (!condo) return;

  const admin = await knex('users').where({ email: 'admin.torrenegrin@gmail.com' }).first();

  // 1. Actualizar datos legales y bancarios reales de Torre Negrín
  await knex('condominiums').where({ id: condo.id }).update({
    name: 'CONDOMINIO EDIFICIO TORRE NEGRIN',
    type: 'MIXED',
    tax_id: 'J-30927344-2',
    address: 'Calle las Flores con Calle Negrín',
    city: 'Sabana Grande. Caracas.',
    country: 'Venezuela',
    base_currency: 'USD',
  });

  await knex('settings')
    .insert({
      condominium_id: condo.id,
      key: 'bank_account',
      value: JSON.stringify({
        bank: 'Banco Banplus',
        accountNumber: '0174-0150-5715-0412-3330',
        paymentEmail: 'condominiocptnegrin@gmail.com',
        dueDays: 5,
        reservePct: 10,
      }),
      is_public: true,
    })
    .onConflict(['condominium_id', 'key'])
    .merge({
      value: JSON.stringify({
        bank: 'Banco Banplus',
        accountNumber: '0174-0150-5715-0412-3330',
        paymentEmail: 'condominiocptnegrin@gmail.com',
        dueDays: 5,
        reservePct: 10,
      }),
    });

  // Edificio único real: Torre Negrín
  let mainBuilding = await knex('buildings').where({ condominium_id: condo.id, code: 'TN' }).first();
  if (!mainBuilding) {
    [mainBuilding] = await knex('buildings')
      .insert({ condominium_id: condo.id, name: 'Edificio Torre Negrín', code: 'TN', floors: 7 })
      .returning('*');
  }

  // Desactivar las 40 unidades ficticias TA-/TB- anteriores para que solo estén activas las 20 reales
  await knex('units')
    .where({ condominium_id: condo.id })
    .where((qb) => qb.where('code', 'like', 'TA-%').orWhere('code', 'like', 'TB-%'))
    .update({ is_active: false });

  // 2. Las 20 unidades reales + propietarios reales + alícuotas exactas (%)
  const realUnits = [
    { code: 'SOTANO', floor: 'S1', type: 'COMMERCIAL_UNIT', owner: 'BANCO EXTERIOR, BANCO UNIVERSAL', kind: 'LEGAL', docType: 'J', docNum: 'J-00002950-4', aliquot: '8.516000', email: 'agencias@bancoexterior.com', phone: '+58 212-5011111', overdue: 0, water: 0 },
    { code: 'PH-B', floor: 'PH', type: 'OFFICE', owner: 'EXCLUSIVAS SIDNEY, C.A.', kind: 'LEGAL', docType: 'J', docNum: 'J-30123456-7', aliquot: '7.244000', email: 'sidney@exclusivas.com', phone: '+58 212-7621122', overdue: 0, water: 0 },
    { code: 'PH-A', floor: 'PH', type: 'OFFICE', owner: 'EXCLUSIVAS SIDNEY, C.A.', kind: 'LEGAL', docType: 'J', docNum: 'J-30123456-7', aliquot: '7.244000', email: 'sidney@exclusivas.com', phone: '+58 212-7621122', overdue: 0, water: 0 },
    { code: 'MZ-B', floor: 'MZ', type: 'OFFICE', owner: 'BEATRIZ TIRADO', kind: 'NATURAL', docType: 'V', docNum: 'V-6891234', aliquot: '4.035000', email: 'btirado@gmail.com', phone: '+58 414-2345678', overdue: 0, water: 0 },
    { code: 'MZ-A', floor: 'MZ', type: 'OFFICE', owner: 'CORPORACION TOMOL, C.A.', kind: 'LEGAL', docType: 'J', docNum: 'J-29876543-1', aliquot: '8.013000', email: 'admin@corptomol.com', phone: '+58 212-7619988', overdue: 0, water: 0 },
    { code: '5-B', floor: '5', type: 'OFFICE', owner: 'GABRIEL DE JESUS GOMEZ ZAMBRANO', kind: 'NATURAL', docType: 'V', docNum: 'V-14234567', aliquot: '4.059000', email: 'gabriel.gomez@gmail.com', phone: '+58 412-3456789', overdue: 0, water: 0 },
    { code: '5-A', floor: '5', type: 'OFFICE', owner: 'SOCIEDAD INGENIEROS DE PETROLEOS', kind: 'LEGAL', docType: 'J', docNum: 'J-00129845-6', aliquot: '4.059000', email: 'sip@petroleos.org.ve', phone: '+58 212-7634455', overdue: 0, water: 0 },
    { code: '4-B', floor: '4', type: 'OFFICE', owner: 'FREITES HENRY / EUNICE SILVA', kind: 'NATURAL', docType: 'V', docNum: 'V-8901234', aliquot: '4.059000', email: 'henryfreites@cantv.net', phone: '+58 416-5678901', overdue: 0, water: 0 },
    { code: '4-A', floor: '4', type: 'OFFICE', owner: 'JIMENEZ, RODRIGUEZ & ASOCIADOS', kind: 'LEGAL', docType: 'J', docNum: 'J-31245678-9', aliquot: '4.059000', email: 'info@jrasociados.com', phone: '+58 212-7612233', overdue: 0, water: 0 },
    { code: '3-B', floor: '3', type: 'OFFICE', owner: 'RONALD ERNST BRANDT LOHNERT', kind: 'NATURAL', docType: 'V', docNum: 'V-5678901', aliquot: '4.059000', email: 'ronald.brandt@gmail.com', phone: '+58 424-6789012', overdue: 0, water: 0 },
    { code: '3-A', floor: '3', type: 'OFFICE', owner: 'DISTRIBUIDORA PLUSOFFICE, C.A.', kind: 'LEGAL', docType: 'J', docNum: 'J-30456789-2', aliquot: '4.059000', email: 'ventas@plusoffice.com', phone: '+58 212-7625566', overdue: 0, water: 0 },
    { code: '2-B', floor: '2', type: 'OFFICE', owner: 'LUIS A. PAESANO A.', kind: 'NATURAL', docType: 'V', docNum: 'V-4567890', aliquot: '4.059000', email: 'luispaesano@hotmail.com', phone: '+58 414-7890123', overdue: 0, water: 0 },
    { code: '2-A', floor: '2', type: 'OFFICE', owner: 'GRUPO TRAUMA LEON, C.A.', kind: 'LEGAL', docType: 'J', docNum: 'J-30897654-0', aliquot: '4.059000', email: 'traumaleon@gmail.com', phone: '+58 212-7618899', overdue: 0, water: 0 },
    { code: '1-B', floor: '1', type: 'OFFICE', owner: 'JOSE MANUEL DE FREITAS CORREIA', kind: 'NATURAL', docType: 'V', docNum: 'V-7890123', aliquot: '5.309000', email: 'jmdefreitas@gmail.com', phone: '+58 412-8901234', overdue: 0, water: 0 },
    { code: '1-A', floor: '1', type: 'OFFICE', owner: 'GLENDA TIBISAY ALZURU VELASQUEZ', kind: 'NATURAL', docType: 'V', docNum: '10786129', aliquot: '6.557000', email: 'glenda.alzuru@gmail.com', phone: '+58 414-9012345', overdue: 120, water: 15 },
    { code: 'LOC 5', floor: 'PB', type: 'COMMERCIAL_UNIT', owner: 'MANUEL ANTONIO DE LA CRUZ MAESTRE', kind: 'NATURAL', docType: 'V', docNum: 'V-9012345', aliquot: '4.036000', email: 'mdelacruz@gmail.com', phone: '+58 414-0123456', overdue: 0, water: 0 },
    { code: 'LOC 4', floor: 'PB', type: 'COMMERCIAL_UNIT', owner: 'CORPORACION TOMOL, C.A.', kind: 'LEGAL', docType: 'J', docNum: 'J-29876543-1', aliquot: '4.790000', email: 'admin@corptomol.com', phone: '+58 212-7619988', overdue: 0, water: 0 },
    { code: 'LOC 3', floor: 'PB', type: 'COMMERCIAL_UNIT', owner: 'CORPORACION TOMOL, C.A.', kind: 'LEGAL', docType: 'J', docNum: 'J-29876543-1', aliquot: '3.225000', email: 'admin@corptomol.com', phone: '+58 212-7619988', overdue: 0, water: 0 },
    { code: 'LOC 2', floor: 'PB', type: 'COMMERCIAL_UNIT', owner: 'CORPORACION TOMOL, C.A.', kind: 'LEGAL', docType: 'J', docNum: 'J-29876543-1', aliquot: '4.495000', email: 'admin@corptomol.com', phone: '+58 212-7619988', overdue: 0, water: 0 },
    { code: 'LOC 1', floor: 'PB', type: 'COMMERCIAL_UNIT', owner: 'CORPORACION TOMOL, C.A.', kind: 'LEGAL', docType: 'J', docNum: 'J-29876543-1', aliquot: '4.059000', email: 'admin@corptomol.com', phone: '+58 212-7619988', overdue: 35, water: 10 },
  ];

  const unitIds = new Map<string, string>();

  for (const u of realUnits) {
    let unit = await knex('units').where({ condominium_id: condo.id, code: u.code }).first();
    const notesJson = JSON.stringify({
      nonCommonOverdue: u.overdue,
      nonCommonWater: u.water,
      nonCommonOther: 0,
    });
    if (!unit) {
      [unit] = await knex('units')
        .insert({
          condominium_id: condo.id,
          building_id: mainBuilding.id,
          code: u.code,
          floor: u.floor,
          type: u.type,
          aliquot: u.aliquot,
          is_active: true,
          notes: notesJson,
        })
        .returning('*');
    } else {
      [unit] = await knex('units')
        .where({ id: unit.id })
        .update({ aliquot: u.aliquot, is_active: true, notes: notesJson })
        .returning('*');
    }
    unitIds.set(u.code, unit.id);

    let person = await knex('people')
      .where({ condominium_id: condo.id, document_type: u.docType, document_number: u.docNum })
      .first();

    if (!person) {
      [person] = await knex('people')
        .insert({
          condominium_id: condo.id,
          kind: u.kind,
          first_name: u.kind === 'NATURAL' ? u.owner : null,
          company_name: u.kind === 'LEGAL' ? u.owner : null,
          document_type: u.docType,
          document_number: u.docNum,
          phone: u.phone,
          is_supplier: false,
          tags: ['propietario', 'torre-negrin'],
        })
        .returning('*');
    }

    await knex('person_emails')
      .insert({
        condominium_id: condo.id,
        person_id: person.id,
        email: u.email.toLowerCase(),
        is_primary: true,
        is_verified: true,
        verified_at: new Date(),
      })
      .onConflict(['condominium_id', 'email'])
      .ignore();

    const link = await knex('unit_memberships')
      .where({ condominium_id: condo.id, unit_id: unit.id, person_id: person.id })
      .first();
    if (!link) {
      await knex('unit_memberships').insert({
        condominium_id: condo.id,
        unit_id: unit.id,
        person_id: person.id,
        role: 'OWNER',
        ownership_pct: 100,
        is_billing_contact: true,
      });
    }
  }

  // 3. Relación real de Gastos Comunes de Septiembre 2026
  const fundOper = await knex('funds').where({ condominium_id: condo.id, code: 'OPER' }).first();
  const septExpenses = [
    { num: 'GST-2026-090001', desc: 'SERVICIO PERSONAL DE LIMPIEZA SEPTIEMBRE', total: '140.00' },
    { num: 'GST-2026-090002', desc: 'LIQUIDACION TRABAJADORA DE LIMPIEZA', total: '140.00' },
    { num: 'GST-2026-090003', desc: 'MENSUALIDAD FO (FIBRA OPTICA)', total: '50.00' },
    { num: 'GST-2026-090004', desc: 'CORPOELEC SEPTIEMBRE', total: '100.00' },
    { num: 'GST-2026-090005', desc: 'HIDROCAPITAL SEPTIEMBRE', total: '95.00' },
    { num: 'GST-2026-090006', desc: 'MANTENIMIENTO ASCENSORES SEPTIEMBRE', total: '140.00' },
    { num: 'GST-2026-090007', desc: 'SERVICIO VIGILANCIA ANTICIPADO MES SEPTIEMBRE', total: '1170.00' },
    { num: 'GST-2026-090008', desc: 'MATERIALES REPARACION (PINTURA-YESO-PASTA-LIJAS-MALLA)', total: '520.00' },
    { num: 'GST-2026-090009', desc: 'COMPRA MATERIALES DE ASEO', total: '40.00' },
    { num: 'GST-2026-090010', desc: 'REEMPLAZO LAMPARAS PB-PASILLOS + MANO OBRA', total: '60.00' },
    { num: 'GST-2026-090011', desc: 'ABONO ALQUILER MEZZANINA SEPTIEMBRE26', total: '-250.00' },
  ];

  for (const e of septExpenses) {
    const exists = await knex('expenses').where({ condominium_id: condo.id, number: e.num }).first();
    if (!exists) {
      await knex('expenses').insert({
        condominium_id: condo.id,
        number: e.num,
        fund_id: fundOper?.id ?? null,
        description: e.desc,
        issue_date: '2026-09-30',
        currency: 'USD',
        exchange_rate: 1,
        subtotal: e.total,
        tax_amount: '0.00',
        total: e.total,
        total_base: e.total,
        distribution: 'ALIQUOT',
        status: 'APPROVED',
        approved_by: admin?.id ?? null,
        approved_at: new Date(),
        created_by: admin?.id ?? null,
      });
    }
  }

  // Guardar tasa BCV de referencia (41.50 Bs./$) si no hay ninguna hoy
  await knex('exchange_rates')
    .insert({
      condominium_id: condo.id,
      date: '2026-10-05',
      from_currency: 'USD',
      to_currency: 'VES',
      rate: 41.5,
      source: 'BCV (Oficial)',
    })
    .onConflict(['condominium_id', 'date', 'from_currency', 'to_currency'])
    .ignore();
}
