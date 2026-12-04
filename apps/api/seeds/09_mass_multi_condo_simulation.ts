import bcrypt from 'bcryptjs';
import type { Knex } from 'knex';

/**
 * Simulación Masiva Multi-Condominio (Fase 5):
 * - 16 condominios venezolanos (Edificio Residencias Aracay + 15 edificios adicionales)
 * - 93 unidades/apartamentos con propietarios, C.I., teléfonos y correos (48 en Residencias Aracay = 100.000000% alícuota)
 * - 6 períodos históricos (Mayo–Octubre 2026) con Fondo de Reserva 25% y tasas BCV históricas
 * - Concurrencia financiera completa:
 *   · 24 apartamentos al día (PAID, USD y Bs. BCV)
 *   ·  7 apartamentos con abono parcial (PARTIAL)
 *   ·  7 morosos tempranos (1–30 días)
 *   ·  5 morosos medios (31–60 días)
 *   ·  5 morosos crónicos (61–90+ días) con eventos y correos de cobranza
 *   ·  6 pagos reportados (REPORTED) pendientes de verificación FIFO
 *   ·  3 cortes históricos en `delinquency_snapshots`
 */
export async function seed(knex: Knex): Promise<void> {
  // Asegurar admin principal de Aracay
  let admin = await knex('users').where({ email: 'admin.aracay@gmail.com' }).first();
  if (!admin) {
    const hash = await bcrypt.hash('Condo2026!', 12);
    [admin] = await knex('users')
      .insert({
        email: 'admin.aracay@gmail.com',
        password_hash: hash,
        first_name: 'Administración',
        last_name: 'Residencias Aracay',
        is_super_admin: false,
        is_active: true,
      })
      .returning('*');
  }
  const extraAdmin = await knex('users').where({ email: 'admin.torrenegrin@gmail.com' }).first();

  // 1. Catálogo de 16 condominios
  const condoCatalog = [
    { slug: 'residencias-aracay', name: 'CONDOMINIO EDIFICIO RESIDENCIAS ARACAY', taxId: 'J-00319467-0', address: 'AV. LOS ILUSTRES, URB. LAS ACACIAS', city: 'CARACAS', reservePct: 25 },
    { slug: 'res-parque-avila', name: 'RESIDENCIAS PARQUE ÁVILA', taxId: 'J-30112233-1', address: 'Av. Francisco de Miranda, Los Palos Grandes', city: 'Caracas', reservePct: 15 },
    { slug: 'res-mirador-este', name: 'EDIFICIO MIRADOR DEL ESTE', taxId: 'J-30223344-2', address: 'Urb. El Marqués, Calle Araguaney', city: 'Caracas', reservePct: 20 },
    { slug: 'res-san-roman', name: 'CONJUNTO RESIDENCIAL SAN ROMÁN', taxId: 'J-30334455-3', address: 'Calle Chivacoa, Urb. San Román', city: 'Caracas', reservePct: 15 },
    { slug: 'res-la-castellana', name: 'TORRE RESIDENCIAL LA CASTELLANA', taxId: 'J-30445566-4', address: 'Av. Mohedano, La Castellana', city: 'Caracas', reservePct: 10 },
    { slug: 'res-altamira-sur', name: 'RESIDENCIAS ALTAMIRA SUR', taxId: 'J-30556677-5', address: 'Transversal 4, Altamira', city: 'Caracas', reservePct: 15 },
    { slug: 'res-las-mercedes', name: 'EDIFICIO LAS MERCEDES PLAZA', taxId: 'J-30667788-6', address: 'Av. Principal de Las Mercedes', city: 'Caracas', reservePct: 20 },
    { slug: 'res-chacao-norte', name: 'RESIDENCIAS CHACAO NORTE', taxId: 'J-30778899-7', address: 'Av. Libertador, Chacao', city: 'Caracas', reservePct: 10 },
    { slug: 'res-santa-fe', name: 'CONJUNTO SANTA FE REAL', taxId: 'J-30889900-8', address: 'Av. José María Vargas, Santa Fe', city: 'Caracas', reservePct: 15 },
    { slug: 'res-el-cafetal', name: 'RESIDENCIAS EL CAFETAL', taxId: 'J-30990011-9', address: 'Blvd. Raúl Leoni, El Cafetal', city: 'Caracas', reservePct: 20 },
    { slug: 'res-bello-monte', name: 'EDIFICIO COLINAS DE BELLO MONTE', taxId: 'J-31001122-0', address: 'Av. Beethoven, Bello Monte', city: 'Caracas', reservePct: 15 },
    { slug: 'res-la-florida', name: 'RESIDENCIAS LA FLORIDA', taxId: 'J-31112233-1', address: 'Av. Los Samanes, La Florida', city: 'Caracas', reservePct: 10 },
    { slug: 'res-el-paraiso', name: 'TORRE EL PARAÍSO REAL', taxId: 'J-31223344-2', address: 'Av. Páez, El Paraíso', city: 'Caracas', reservePct: 25 },
    { slug: 'res-valle-arriba', name: 'RESIDENCIAS VALLE ARRIBA', taxId: 'J-31334455-3', address: 'Calle La Guairita, Valle Arriba', city: 'Caracas', reservePct: 15 },
    { slug: 'res-los-chorros', name: 'CONJUNTO LOS CHORROS', taxId: 'J-31445566-4', address: 'Av. Rosario, Los Chorros', city: 'Caracas', reservePct: 20 },
    { slug: 'res-prados-este', name: 'RESIDENCIAS PRADOS DEL ESTE', taxId: 'J-31556677-5', address: 'Av. Principal, Prados del Este', city: 'Caracas', reservePct: 15 },
  ];

  const firstNames = [
    'Carlos', 'María', 'José', 'Ana', 'Luis', 'Carmen', 'Miguel', 'Elena',
    'Pedro', 'Sofía', 'Andrés', 'Patricia', 'Jorge', 'Lucía', 'Ricardo', 'Gabriela',
    'Fernando', 'Valeria', 'Héctor', 'Beatriz', 'Rafael', 'Daniela', 'Eduardo', 'Laura',
  ];
  const lastNames = [
    'Mendoza', 'Rodríguez', 'González', 'Hernández', 'Pérez', 'Martínez', 'Gómez', 'Díaz',
    'Ramírez', 'Torres', 'Vargas', 'Castillo', 'Rojas', 'Silva', 'Moreno', 'Navarro',
    'Suárez', 'Delgado', 'Herrera', 'Medina', 'Romero', 'Salazar', 'Briceño', 'Urdaneta',
  ];

  const bcvRates = [
    { date: '2026-05-01', rate: 39.8 },
    { date: '2026-06-01', rate: 40.65 },
    { date: '2026-07-01', rate: 41.4 },
    { date: '2026-08-01', rate: 42.35 },
    { date: '2026-09-01', rate: 43.9 },
    { date: '2026-10-01', rate: 45.25 },
    { date: '2026-11-15', rate: 46.1 },
  ];

  let aracayCondoId = '';

  for (let cIdx = 0; cIdx < condoCatalog.length; cIdx++) {
    const def = condoCatalog[cIdx]!;
    let condo = await knex('condominiums').where({ slug: def.slug }).first();
    if (!condo) {
      [condo] = await knex('condominiums')
        .insert({
          name: def.name,
          slug: def.slug,
          type: 'RESIDENTIAL',
          tax_id: def.taxId,
          address: def.address,
          city: def.city,
          country: 'Venezuela',
          base_currency: 'USD',
          is_active: true,
        })
        .returning('*');
    }

    if (def.slug === 'residencias-aracay') aracayCondoId = condo.id;

    // Membresías de administradores
    for (const u of [admin, extraAdmin].filter(Boolean)) {
      await knex('memberships')
        .insert({
          user_id: u.id,
          condominium_id: condo.id,
          role: 'ADMIN',
          is_active: true,
        })
        .onConflict(['user_id', 'condominium_id'])
        .merge({ role: 'ADMIN', is_active: true });
    }

    // Tasas BCV históricas
    for (const r of bcvRates) {
      await knex('exchange_rates')
        .insert({
          condominium_id: condo.id,
          date: r.date,
          from_currency: 'USD',
          to_currency: 'VES',
          rate: r.rate,
          source: 'BCV (Oficial)',
        })
        .onConflict(['condominium_id', 'date', 'from_currency', 'to_currency'])
        .merge({ rate: r.rate });
    }

    // Para los otros 15 condominios: crear 3 apartamentos + 1 período + 1 cuota c/u (45 unidades extra)
    if (def.slug !== 'residencias-aracay') {
      let bld = await knex('buildings').where({ condominium_id: condo.id, code: 'T1' }).first();
      if (!bld) {
        [bld] = await knex('buildings')
          .insert({ condominium_id: condo.id, name: `Torre Principal ${def.name.slice(0, 20)}`, code: 'T1', floors: 6 })
          .returning('*');
      }

      const sampleUnits = [
        { code: '1-A', floor: '1', aliquot: '33.333400', status: 'PAID' },
        { code: '2-A', floor: '2', aliquot: '33.333300', status: 'PARTIAL' },
        { code: '3-A', floor: '3', aliquot: '33.333300', status: 'OVERDUE' },
      ];

      let period = await knex('billing_periods').where({ condominium_id: condo.id, year: 2026, month: 10 }).first();
      if (!period) {
        [period] = await knex('billing_periods')
          .insert({
            condominium_id: condo.id,
            year: 2026,
            month: 10,
            label: 'OCTUBRE 2026',
            issue_date: '2026-10-01',
            due_date: '2026-10-15',
            reserve_pct: def.reservePct,
            status: 'ISSUED',
            total_expenses: '450.00',
            total_charged: '540.00',
            issued_by: admin.id,
            issued_at: new Date('2026-10-01T12:00:00Z'),
          })
          .returning('*');
      }

      for (let uIdx = 0; uIdx < sampleUnits.length; uIdx++) {
        const su = sampleUnits[uIdx]!;
        let unit = await knex('units').where({ condominium_id: condo.id, code: su.code }).first();
        if (!unit) {
          [unit] = await knex('units')
            .insert({
              condominium_id: condo.id,
              building_id: bld.id,
              code: su.code,
              floor: su.floor,
              type: 'APARTMENT',
              aliquot: su.aliquot,
              is_active: true,
            })
            .returning('*');
        }

        const fn = firstNames[(cIdx * 3 + uIdx) % firstNames.length]!;
        const ln = lastNames[(cIdx * 5 + uIdx) % lastNames.length]!;
        const docNum = `${11000000 + cIdx * 1000 + uIdx * 37}`;
        let person = await knex('people')
          .where({ condominium_id: condo.id, document_type: 'V', document_number: docNum })
          .first();
        if (!person) {
          [person] = await knex('people')
            .insert({
              condominium_id: condo.id,
              kind: 'NATURAL',
              first_name: fn,
              last_name: ln,
              document_type: 'V',
              document_number: docNum,
              mobile: `+58 414-${String(2000000 + cIdx * 1000 + uIdx).slice(0, 7)}`,
              is_supplier: false,
            })
            .returning('*');
          await knex('person_emails').insert({
            condominium_id: condo.id,
            person_id: person.id,
            email: `${fn.toLowerCase()}.${ln.toLowerCase()}.${cIdx}${uIdx}@demo-condo.ve`,
            is_primary: true,
            is_verified: true,
          });
          await knex('unit_memberships').insert({
            condominium_id: condo.id,
            unit_id: unit.id,
            person_id: person.id,
            role: 'OWNER',
        is_billing_contact: true,
          });
        }

        const chNum = `REC-2026-10-${su.code}`;
        const existingCh = await knex('charges').where({ condominium_id: condo.id, number: chNum }).first();
        if (!existingCh) {
          const amount = 180.0;
          const paid = su.status === 'PAID' ? 180.0 : su.status === 'PARTIAL' ? 90.0 : 0.0;
          const [charge] = await knex('charges')
            .insert({
              condominium_id: condo.id,
              number: chNum,
              billing_period_id: period.id,
              unit_id: unit.id,
              type: 'ORDINARY',
              description: 'Cuota ordinaria — OCTUBRE 2026',
              aliquot_applied: su.aliquot,
              amount: amount.toFixed(2),
              amount_paid: paid.toFixed(2),
              due_date: '2026-10-15',
              status: su.status,
            })
            .returning('*');

          await knex('ledger_entries').insert({
            condominium_id: condo.id,
            unit_id: unit.id,
            entry_date: '2026-10-01',
            type: 'CHARGE',
            ref_entity: 'charges',
            ref_id: charge.id,
            debit: amount.toFixed(2),
            credit: '0.00',
            description: `Emisión ${chNum}`,
            created_by: admin.id,
          });

          if (paid > 0) {
            const payNum = `PAG-2026-10-${su.code}`;
            const [pay] = await knex('payments')
              .insert({
                condominium_id: condo.id,
                number: payNum,
                unit_id: unit.id,
                payer_person_id: person.id,
                method: uIdx % 2 === 0 ? 'TRANSFER' : 'MOBILE_PAYMENT',
                bank_reference: `REF-${cIdx}${uIdx}-202610`,
                paid_at: '2026-10-12',
                currency: 'USD',
                exchange_rate: '1.000000',
                amount: paid.toFixed(2),
                amount_base: paid.toFixed(2),
                status: 'VERIFIED',
                verified_by: admin.id,
                verified_at: new Date('2026-10-12T15:00:00Z'),
              })
              .returning('*');
            await knex('payment_allocations').insert({
              payment_id: pay.id,
              charge_id: charge.id,
              amount: paid.toFixed(2),
            });
            await knex('ledger_entries').insert({
              condominium_id: condo.id,
              unit_id: unit.id,
              entry_date: '2026-10-12',
              type: 'PAYMENT',
              ref_entity: 'payments',
              ref_id: pay.id,
              debit: '0.00',
              credit: paid.toFixed(2),
              description: `Pago ${payNum}`,
              created_by: admin.id,
            });
          }
        }
      }
    }
  }

  // =========================================================================
  // 2. SIMULACIÓN PROFUNDA EN EDIFICIO RESIDENCIAS ARACAY (48 APARTAMENTOS)
  // =========================================================================
  if (!aracayCondoId) return;

  let aracayBld = await knex('buildings').where({ condominium_id: aracayCondoId, code: 'ARA' }).first();
  if (!aracayBld) {
    [aracayBld] = await knex('buildings')
      .insert({ condominium_id: aracayCondoId, name: 'Edificio Residencias Aracay', code: 'ARA', floors: 12 })
      .returning('*');
  }

  // 48 apartamentos (Pisos 1..12, Letras A, B, C, D). 2-D mantiene 2.786300%, el resto suma exacto 100.000000%
  const letters = ['A', 'B', 'C', 'D'];
  const unitList: Array<{ code: string; floor: string; aliquot: string; profile: string }> = [];
  const remainingAliquot = 100 - 2.7863; // 97.2137 entre 47 apartamentos
  const baseAliquot = Math.floor((remainingAliquot / 47) * 1_000_000) / 1_000_000; // 2.068376
  let distributed = 2.7863;
  let non2DCount = 0;

  for (let floor = 1; floor <= 12; floor++) {
    for (const letter of letters) {
      const code = `${floor}-${letter}`;
      const idx = unitList.length;
      let aliquotStr: string;
      if (code === '2-D') {
        aliquotStr = '2.786300';
      } else {
        non2DCount++;
        if (non2DCount === 47) {
          aliquotStr = (100 - distributed).toFixed(6);
        } else {
          aliquotStr = baseAliquot.toFixed(6);
          distributed += baseAliquot;
        }
      }

      // Perfiles de pago realistas (48 aptos)
      let profile = 'PAID';
      if (idx >= 24 && idx < 31) profile = 'PARTIAL';        // 7 abonos parciales
      else if (idx >= 31 && idx < 38) profile = 'MORA_30';   // 7 mora 1-30d (deben Oct)
      else if (idx >= 38 && idx < 43) profile = 'MORA_60';   // 5 mora 31-60d (deben Sep-Oct)
      else if (idx >= 43) profile = 'MORA_90';               // 5 morosos crónicos (deben Jul-Oct)

      unitList.push({ code, floor: String(floor), aliquot: aliquotStr, profile });
    }
  }

  const unitRecords: Array<{ id: string; code: string; aliquot: number; profile: string; personId: string; ownerName: string; email: string }> = [];

  for (let i = 0; i < unitList.length; i++) {
    const u = unitList[i]!;
    let unit = await knex('units').where({ condominium_id: aracayCondoId, code: u.code }).first();
    if (!unit) {
      [unit] = await knex('units')
        .insert({
          condominium_id: aracayCondoId,
          building_id: aracayBld.id,
          code: u.code,
          floor: u.floor,
          type: 'APARTMENT',
          aliquot: u.aliquot,
          is_active: true,
        })
        .returning('*');
    } else {
      [unit] = await knex('units')
        .where({ id: unit.id })
        .update({ aliquot: u.aliquot, is_active: true })
        .returning('*');
    }

    let person: any;
    let email: string;
    if (u.code === '2-D') {
      person = await knex('people')
        .where({ condominium_id: aracayCondoId, document_number: '10.786.129' })
        .first();
      if (!person) {
        [person] = await knex('people')
          .insert({
            condominium_id: aracayCondoId,
            kind: 'NATURAL',
            first_name: 'GLENDA T.',
            last_name: 'ALZURÚ V.',
            document_type: 'V',
            document_number: '10.786.129',
            mobile: '+58 414-9012345',
            is_supplier: false,
          })
          .returning('*');
      }
      email = 'glenda.alzuru@gmail.com';
    } else {
      const fn = firstNames[i % firstNames.length]!;
      const ln = lastNames[(i * 3 + 2) % lastNames.length]!;
      const doc = `${12000000 + i * 19731}`;
      person = await knex('people')
        .where({ condominium_id: aracayCondoId, document_type: 'V', document_number: doc })
        .first();
      if (!person) {
        [person] = await knex('people')
          .insert({
            condominium_id: aracayCondoId,
            kind: 'NATURAL',
            first_name: fn,
            last_name: ln,
            document_type: 'V',
            document_number: doc,
            mobile: `+58 412-${String(3100000 + i * 733).slice(0, 7)}`,
            is_supplier: false,
          })
          .returning('*');
      }
      email = `apto.${u.code.toLowerCase()}@residenciasaracay.ve`;
    }

    const hasEmail = await knex('person_emails').where({ person_id: person.id, email }).first();
    if (!hasEmail) {
      await knex('person_emails').insert({
        condominium_id: aracayCondoId,
        person_id: person.id,
        email,
        is_primary: true,
        is_verified: true,
      });
    }

    const hasLink = await knex('unit_memberships').where({ unit_id: unit.id, person_id: person.id }).first();
    if (!hasLink) {
      await knex('unit_memberships').insert({
        condominium_id: aracayCondoId,
        unit_id: unit.id,
        person_id: person.id,
        role: 'OWNER',
        is_billing_contact: true,
      });
    }

    unitRecords.push({
      id: unit.id,
      code: u.code,
      aliquot: Number(u.aliquot),
      profile: u.profile,
      personId: person.id,
      ownerName: `${person.first_name ?? ''} ${person.last_name ?? ''}`.trim(),
      email,
    });
  }

  // 6 períodos históricos (Mayo–Octubre 2026) con Fondo de Reserva 25%
  const periodsDef = [
    { year: 2026, month: 5, label: 'MAYO 2026', issue: '2026-05-01', due: '2026-05-15', expenses: 412.5, total: 515.63, rate: 39.8 },
    { year: 2026, month: 6, label: 'JUNIO 2026', issue: '2026-06-01', due: '2026-06-15', expenses: 438.2, total: 547.75, rate: 40.65 },
    { year: 2026, month: 7, label: 'JULIO 2026', issue: '2026-07-01', due: '2026-07-15', expenses: 425.0, total: 531.25, rate: 41.4 },
    { year: 2026, month: 8, label: 'AGOSTO 2026', issue: '2026-08-01', due: '2026-08-15', expenses: 465.8, total: 582.25, rate: 42.35 },
    { year: 2026, month: 9, label: 'SEPTIEMBRE 2026', issue: '2026-09-01', due: '2026-09-15', expenses: 448.1, total: 560.13, rate: 43.9 },
    { year: 2026, month: 10, label: 'OCTUBRE 2026', issue: '2026-10-01', due: '2026-10-15', expenses: 457.67, total: 572.09, rate: 45.25 },
  ];

  for (let pIdx = 0; pIdx < periodsDef.length; pIdx++) {
    const pd = periodsDef[pIdx]!;
    let period = await knex('billing_periods')
      .where({ condominium_id: aracayCondoId, year: pd.year, month: pd.month })
      .first();
    if (!period) {
      [period] = await knex('billing_periods')
        .insert({
          condominium_id: aracayCondoId,
          year: pd.year,
          month: pd.month,
          label: pd.label,
          issue_date: pd.issue,
          due_date: pd.due,
          reserve_pct: 25,
          status: pd.month < 10 ? 'CLOSED' : 'ISSUED',
          total_expenses: pd.expenses.toFixed(2),
          total_charged: pd.total.toFixed(2),
          issued_by: admin.id,
          issued_at: new Date(`${pd.issue}T12:00:00Z`),
        })
        .returning('*');
    } else if (period.status === 'OPEN') {
      [period] = await knex('billing_periods')
        .where({ id: period.id })
        .update({ status: 'ISSUED', issued_by: admin.id, issued_at: new Date(`${pd.issue}T12:00:00Z`) })
        .returning('*');
    }

    for (let uIdx = 0; uIdx < unitRecords.length; uIdx++) {
      const u = unitRecords[uIdx]!;
      const chargeNum = `ARA-${pd.year}-${String(pd.month).padStart(2, '0')}-${u.code}`;
      const existingCharge = await knex('charges')
        .where({ condominium_id: aracayCondoId, number: chargeNum })
        .first();
      if (existingCharge) continue;

      const chargeAmt = Number(((pd.total * u.aliquot) / 100).toFixed(2));
      let paidAmt = chargeAmt;
      let status: 'PAID' | 'PARTIAL' | 'OVERDUE' = 'PAID';

      if (u.profile === 'PARTIAL' && pd.month === 10) {
        paidAmt = Number((chargeAmt * 0.5).toFixed(2));
        status = 'PARTIAL';
      } else if (u.profile === 'MORA_30' && pd.month === 10) {
        paidAmt = 0;
        status = 'OVERDUE';
      } else if (u.profile === 'MORA_60' && pd.month >= 9) {
        paidAmt = 0;
        status = 'OVERDUE';
      } else if (u.profile === 'MORA_90' && pd.month >= 7) {
        paidAmt = 0;
        status = 'OVERDUE';
      }

      const [charge] = await knex('charges')
        .insert({
          condominium_id: aracayCondoId,
          number: chargeNum,
          billing_period_id: period.id,
          unit_id: u.id,
          type: 'ORDINARY',
          description: `Cuota ordinaria — ${pd.label}`,
          aliquot_applied: u.aliquot.toFixed(6),
          amount: chargeAmt.toFixed(2),
          amount_paid: paidAmt.toFixed(2),
          due_date: pd.due,
          status,
        })
        .returning('*');

      await knex('ledger_entries').insert({
        condominium_id: aracayCondoId,
        unit_id: u.id,
        entry_date: pd.issue,
        type: 'CHARGE',
        ref_entity: 'charges',
        ref_id: charge.id,
        debit: chargeAmt.toFixed(2),
        credit: '0.00',
        description: `Emisión ${chargeNum} (${pd.label})`,
        created_by: admin.id,
      });

      if (paidAmt > 0) {
        const payNum = `PAG-${pd.year}-${String(pd.month).padStart(2, '0')}-${u.code}`;
        const paidInVes = (uIdx + pIdx) % 2 === 1;
        const payCurrency = paidInVes ? 'VES' : 'USD';
        const payRate = paidInVes ? pd.rate : 1;
        const rawAmount = paidInVes ? Number((paidAmt * pd.rate).toFixed(2)) : paidAmt;
        const payDate = `${pd.year}-${String(pd.month).padStart(2, '0')}-${String(5 + (uIdx % 9)).padStart(2, '0')}`;

        const [pay] = await knex('payments')
          .insert({
            condominium_id: aracayCondoId,
            number: payNum,
            unit_id: u.id,
            payer_person_id: u.personId,
            method: paidInVes ? 'MOBILE_PAYMENT' : 'TRANSFER',
            bank_reference: `100B-${pd.year}${pd.month}-${uIdx + 100}`,
            paid_at: payDate,
            currency: payCurrency,
            exchange_rate: payRate.toFixed(6),
            amount: rawAmount.toFixed(2),
            amount_base: paidAmt.toFixed(2),
            status: 'VERIFIED',
            verified_by: admin.id,
            verified_at: new Date(`${payDate}T16:00:00Z`),
          })
          .returning('*');

        await knex('payment_allocations').insert({
          payment_id: pay.id,
          charge_id: charge.id,
          amount: paidAmt.toFixed(2),
        });

        await knex('ledger_entries').insert({
          condominium_id: aracayCondoId,
          unit_id: u.id,
          entry_date: payDate,
          type: 'PAYMENT',
          ref_entity: 'payments',
          ref_id: pay.id,
          debit: '0.00',
          credit: paidAmt.toFixed(2),
          description: `Pago ${payNum} (${payCurrency})`,
          created_by: admin.id,
        });
      }
    }
  }

  // 6 pagos reportados pendientes de verificación FIFO (REPORTED)
  const pendingPayers = unitRecords.filter((u) => u.profile === 'MORA_30').slice(0, 6);
  for (let i = 0; i < pendingPayers.length; i++) {
    const u = pendingPayers[i]!;
    const payNum = `REP-2026-11-${u.code}`;
    const exists = await knex('payments').where({ condominium_id: aracayCondoId, number: payNum }).first();
    if (!exists) {
      const usd = Number(((572.09 * u.aliquot) / 100).toFixed(2));
      const ves = Number((usd * 46.1).toFixed(2));
      await knex('payments').insert({
        condominium_id: aracayCondoId,
        number: payNum,
        unit_id: u.id,
        payer_person_id: u.personId,
        method: i % 2 === 0 ? 'MOBILE_PAYMENT' : 'TRANSFER',
        bank_reference: `REP100B-202611-${i + 501}`,
        paid_at: '2026-11-14',
        currency: 'VES',
        exchange_rate: '46.100000',
        amount: ves.toFixed(2),
        amount_base: usd.toFixed(2),
        status: 'REPORTED',
      });
    }
  }

  // Fotos históricas de morosidad (Agosto, Septiembre, Octubre) + Eventos en morosos crónicos
  const chronicUnits = unitRecords.filter((u) => u.profile === 'MORA_90' || u.profile === 'MORA_60');
  const snapshotDates = [
    { date: '2026-08-31', rate: 42.35, mult: 1.0, days: 16, bucket: '1_30' },
    { date: '2026-09-30', rate: 43.9, mult: 2.0, days: 46, bucket: '31_60' },
    { date: '2026-10-31', rate: 45.25, mult: 3.0, days: 77, bucket: '61_90' },
  ];

  for (const u of chronicUnits) {
    const monthlyUsd = (572.09 * u.aliquot) / 100;
    for (const s of snapshotDates) {
      const dueUsd = Number((monthlyUsd * s.mult).toFixed(2));
      const dueVes = Number((dueUsd * s.rate).toFixed(2));
      await knex('delinquency_snapshots')
        .insert({
          condominium_id: aracayCondoId,
          unit_id: u.id,
          owner_person_id: u.personId,
          snapshot_date: s.date,
          total_due_usd: dueUsd.toFixed(2),
          bcv_rate: s.rate.toFixed(4),
          total_due_ves: dueVes.toFixed(2),
          overdue_charges_count: Math.round(s.mult),
          oldest_due_date: '2026-07-15',
          days_overdue: s.days,
          aging_bucket: s.bucket,
          created_by: admin.id,
        })
        .onConflict(['condominium_id', 'unit_id', 'snapshot_date'])
        .merge({ total_due_usd: dueUsd.toFixed(2), total_due_ves: dueVes.toFixed(2) });
    }

    const existingEv = await knex('delinquency_events')
      .where({ condominium_id: aracayCondoId, unit_id: u.id })
      .first();
    if (!existingEv) {
      const dueUsd = Number((monthlyUsd * 3).toFixed(2));
      await knex('delinquency_events').insert([
        {
          condominium_id: aracayCondoId,
          unit_id: u.id,
          person_id: u.personId,
          event_type: 'ENTERED_DELINQUENCY',
          amount_usd: dueUsd.toFixed(2),
          bcv_rate: '45.2500',
          amount_ves: (dueUsd * 45.25).toFixed(2),
          notes: 'Acumulación de 3 recibos vencidos.',
          created_by: admin.id,
        },
        {
          condominium_id: aracayCondoId,
          unit_id: u.id,
          person_id: u.personId,
          event_type: 'PAYMENT_PROMISE',
          amount_usd: dueUsd.toFixed(2),
          bcv_rate: '46.1000',
          amount_ves: (dueUsd * 46.1).toFixed(2),
          promise_date: '2026-12-10',
          notes: 'Propietario acordó cancelar en dos partes vía 100% Banco.',
          created_by: admin.id,
        },
      ]);
    }
  }
}
