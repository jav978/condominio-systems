import bcrypt from 'bcryptjs';
import type { Knex } from 'knex';

/**
 * Carga la data inicial real de CONDOMINIO EDIFICIO RESIDENCIAS ARACAY:
 * - Datos legales y bancarios reales (RIF J-00319467-0, 100% Banco, Fondo de Reserva 25%)
 * - Branding con el logo oficial (/logos/residencias-aracay.jpg)
 * - Usuario administrador dedicado (admin.aracay@gmail.com) + acceso multi-condominio para admin.torrenegrin@gmail.com
 * - Apartamento 2-D (GLENDA T. ALZURÚ V., C.I. 10.786.129, alícuota 0.027863 = 2.7863%)
 * - Gastos comunes reales de Octubre 2026 (US$ 457.67 + 25% Fondo de Reserva US$ 114.42 = US$ 572.09)
 */
export async function seed(knex: Knex): Promise<void> {
  let condo = await knex('condominiums').where({ slug: 'residencias-aracay' }).first();
  if (!condo) {
    [condo] = await knex('condominiums')
      .insert({
        name: 'CONDOMINIO EDIFICIO RESIDENCIAS ARACAY',
        slug: 'residencias-aracay',
        type: 'RESIDENTIAL',
        tax_id: 'J-00319467-0',
        address: 'AV. LOS ILUSTRES, URB. LAS ACACIAS',
        city: 'CARACAS',
        country: 'Venezuela',
        base_currency: 'USD',
        is_active: true,
      })
      .returning('*');
  } else {
    [condo] = await knex('condominiums')
      .where({ id: condo.id })
      .update({
        name: 'CONDOMINIO EDIFICIO RESIDENCIAS ARACAY',
        type: 'RESIDENTIAL',
        tax_id: 'J-00319467-0',
        address: 'AV. LOS ILUSTRES, URB. LAS ACACIAS',
        city: 'CARACAS',
        country: 'Venezuela',
        base_currency: 'USD',
        is_active: true,
      })
      .returning('*');
  }

  // Configuración bancaria y financiera (Fondo de Reserva 25%)
  const bankConfig = {
    bank: '100% Banco',
    accountNumber: '0156-0030-6802-0229-7439',
    beneficiary: 'EDIFICIO RESIDENCIAS ARACAY',
    taxId: 'J-00319467-0',
    paymentEmail: 'residenciasaracay@gmail.com',
    dueDays: 10,
    reservePct: 25,
    ivaPct: 16,
    bcvNote:
      'Monto en divisas (US$) pagadero a la tasa oficial del Banco Central de Venezuela en Bs. a la fecha de pago.',
  };

  await knex('settings')
    .insert({
      condominium_id: condo.id,
      key: 'bank_account',
      value: JSON.stringify(bankConfig),
      is_public: true,
    })
    .onConflict(['condominium_id', 'key'])
    .merge({ value: JSON.stringify(bankConfig), is_public: true });

  // Branding oficial del condominio
  const brandingConfig = {
    logoUrl: '/logos/residencias-aracay.jpg',
    primaryColor: '#1B3253',
    accentColor: '#BA8F55',
    unitLabel: 'APARTAMENTO',
  };

  await knex('settings')
    .insert({
      condominium_id: condo.id,
      key: 'branding',
      value: JSON.stringify(brandingConfig),
      is_public: true,
    })
    .onConflict(['condominium_id', 'key'])
    .merge({ value: JSON.stringify(brandingConfig), is_public: true });

  // Usuario administrador de Residencias Aracay
  let adminAracay = await knex('users').where({ email: 'admin.aracay@gmail.com' }).first();
  if (!adminAracay) {
    const passwordHash = await bcrypt.hash('Condo2026!', 12);
    [adminAracay] = await knex('users')
      .insert({
        email: 'admin.aracay@gmail.com',
        password_hash: passwordHash,
        first_name: 'Administración',
        last_name: 'Residencias Aracay',
        is_super_admin: false,
        is_active: true,
      })
      .returning('*');
  }

  await knex('memberships')
    .insert({
      user_id: adminAracay.id,
      condominium_id: condo.id,
      role: 'ADMIN',
      is_active: true,
    })
    .onConflict(['user_id', 'condominium_id'])
    .merge({ role: 'ADMIN', is_active: true });

  // También otorgar acceso multi-condominio al admin principal si existe
  const mainAdmin = await knex('users').where({ email: 'admin.torrenegrin@gmail.com' }).first();
  if (mainAdmin) {
    await knex('memberships')
      .insert({
        user_id: mainAdmin.id,
        condominium_id: condo.id,
        role: 'ADMIN',
        is_active: true,
      })
      .onConflict(['user_id', 'condominium_id'])
      .merge({ role: 'ADMIN', is_active: true });
  }

  // Edificio principal
  let building = await knex('buildings').where({ condominium_id: condo.id, code: 'ARA' }).first();
  if (!building) {
    [building] = await knex('buildings')
      .insert({
        condominium_id: condo.id,
        name: 'Edificio Residencias Aracay',
        code: 'ARA',
        floors: 10,
      })
      .returning('*');
  }

  // Apartamento de ejemplo real: 2-D (alícuota 0.027863 => 2.786300 %)
  let apto2D = await knex('units').where({ condominium_id: condo.id, code: '2-D' }).first();
  if (!apto2D) {
    [apto2D] = await knex('units')
      .insert({
        condominium_id: condo.id,
        building_id: building.id,
        code: '2-D',
        floor: '2',
        type: 'APARTMENT',
        aliquot: '2.786300',
        is_active: true,
        notes: JSON.stringify({ nonCommonOverdue: 0, nonCommonWater: 0, nonCommonOther: 0 }),
      })
      .returning('*');
  }

  // Propietaria real: GLENDA T. ALZURÚ V.
  let owner = await knex('people')
    .where({ condominium_id: condo.id, document_type: 'V', document_number: '10.786.129' })
    .first();
  if (!owner) {
    [owner] = await knex('people')
      .insert({
        condominium_id: condo.id,
        kind: 'NATURAL',
        first_name: 'GLENDA T.',
        last_name: 'ALZURÚ V.',
        document_type: 'V',
        document_number: '10.786.129',
        is_supplier: false,
      })
      .returning('*');
  }

  const existingEmail = await knex('person_emails')
    .where({ person_id: owner.id, email: 'glenda.alzuru@gmail.com' })
    .first();
  if (!existingEmail) {
    await knex('person_emails').insert({
      condominium_id: condo.id,
      person_id: owner.id,
      email: 'glenda.alzuru@gmail.com',
      is_primary: true,
      is_verified: true,
    });
  }

  const existingLink = await knex('unit_memberships')
    .where({ unit_id: apto2D.id, person_id: owner.id, role: 'OWNER' })
    .first();
  if (!existingLink) {
    await knex('unit_memberships').insert({
      condominium_id: condo.id,
      unit_id: apto2D.id,
      person_id: owner.id,
      role: 'OWNER',
        is_billing_contact: true,
    });
  }

  // Período de facturación de referencia: Octubre 2026 (Reserva 25%)
  let period = await knex('billing_periods')
    .where({ condominium_id: condo.id, year: 2026, month: 10 })
    .first();
  if (!period) {
    [period] = await knex('billing_periods')
      .insert({
        condominium_id: condo.id,
        year: 2026,
        month: 10,
        label: 'OCTUBRE 2026',
        issue_date: '2026-10-01',
        due_date: '2026-10-15',
        reserve_pct: 25,
        status: 'OPEN',
        total_expenses: '457.67',
        total_charged: '572.09',
      })
      .returning('*');
  }

  // Gastos comunes reales de Octubre 2026 (US$ 457.67)
  const aracayExpenses = [
    { number: 'ARA-2026-10-001', description: 'GESTIÓN DE RECURSOS HUMANOS', total: '10.00' },
    { number: 'ARA-2026-10-002', description: 'BOMBILLOS ESCALERAS Y SÓTANO', total: '19.71' },
    { number: 'ARA-2026-10-003', description: 'SERVICIO DE LIMPIEZA', total: '224.77' },
    { number: 'ARA-2026-10-004', description: 'CORPOELEC PERÍODO FACTURADO EN: 10-2026', total: '95.36' },
    { number: 'ARA-2026-10-005', description: 'HIDROCAPITAL PERÍODO FACTURADO EN: 10-2026', total: '45.20' },
    { number: 'ARA-2026-10-006', description: 'HONORARIOS ADMINISTRACIÓN', total: '53.99' },
    { number: 'ARA-2026-10-007', description: 'IVA 16.00%', total: '8.64' },
  ];

  for (const exp of aracayExpenses) {
    const exists = await knex('expenses')
      .where({ condominium_id: condo.id, number: exp.number })
      .first();
    if (!exists) {
      await knex('expenses').insert({
        condominium_id: condo.id,
        number: exp.number,
        description: exp.description,
        issue_date: '2026-10-01',
        currency: 'USD',
        exchange_rate: '1.000000',
        subtotal: exp.total,
        tax_amount: '0.00',
        total: exp.total,
        total_base: exp.total,
        distribution: 'ALIQUOT',
        status: 'APPROVED',
        created_by: adminAracay.id,
        approved_by: adminAracay.id,
      });
    }
  }
}
