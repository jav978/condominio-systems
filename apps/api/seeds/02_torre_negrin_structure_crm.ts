import type { Knex } from 'knex';

export async function seed(knex: Knex): Promise<void> {
  const condo = await knex('condominiums').where({ slug: 'torre-negrin' }).first();
  if (!condo) return;

  // 1. Torres A y B (10 pisos cada una)
  const buildingDefs = [
    { name: 'Torre A', code: 'TA', floors: 10 },
    { name: 'Torre B', code: 'TB', floors: 10 },
  ];

  const buildingsByCode = new Map<string, string>();
  for (const b of buildingDefs) {
    let row = await knex('buildings')
      .where({ condominium_id: condo.id, code: b.code })
      .first();
    if (!row) {
      [row] = await knex('buildings')
        .insert({ condominium_id: condo.id, ...b })
        .returning('*');
    }
    buildingsByCode.set(b.code, row.id);
  }

  // 2. 40 unidades (20 por torre, 2 por piso) con alícuota 2.500000 % -> suma exacta 100.000000 %
  const firstNames = [
    'Ana', 'Luis', 'María', 'José', 'Elena', 'Pedro', 'Sofía', 'Diego', 'Lucía', 'Miguel',
  ];
  const lastNames = [
    'García', 'Rodríguez', 'Martínez', 'López', 'González', 'Pérez', 'Sánchez', 'Ramírez', 'Torres', 'Flores',
  ];

  let unitIndex = 0;
  for (const towerCode of ['TA', 'TB']) {
    const buildingId = buildingsByCode.get(towerCode)!;
    for (let floor = 1; floor <= 10; floor++) {
      for (let apt = 1; apt <= 2; apt++) {
        unitIndex++;
        const floorStr = String(floor).padStart(2, '0');
        const aptStr = String(apt).padStart(2, '0');
        const unitCode = `${towerCode}-${floorStr}-${aptStr}`;

        let unit = await knex('units')
          .where({ condominium_id: condo.id, code: unitCode })
          .first();
        if (!unit) {
          [unit] = await knex('units')
            .insert({
              condominium_id: condo.id,
              building_id: buildingId,
              code: unitCode,
              floor: floorStr,
              type: 'APARTMENT',
              area_m2: '95.00',
              aliquot: '2.500000',
              is_active: true,
            })
            .returning('*');
        }

        // Propietario de demostración para cada unidad
        const docNumber = `V-${10000000 + unitIndex}`;
        let person = await knex('people')
          .where({ condominium_id: condo.id, document_type: 'V', document_number: docNumber })
          .first();

        if (!person) {
          [person] = await knex('people')
            .insert({
              condominium_id: condo.id,
              kind: 'NATURAL',
              first_name: firstNames[(unitIndex - 1) % firstNames.length],
              last_name: lastNames[Math.floor((unitIndex - 1) / 4) % lastNames.length],
              document_type: 'V',
              document_number: docNumber,
              mobile: `+58-412-555${String(unitIndex).padStart(4, '0')}`,
              is_supplier: false,
              tags: ['propietario', towerCode.toLowerCase()],
            })
            .returning('*');
        }

        const email = `propietario${String(unitIndex).padStart(2, '0')}@example.test`;
        await knex('person_emails')
          .insert({
            condominium_id: condo.id,
            person_id: person.id,
            email,
            is_primary: true,
            is_verified: true,
            verified_at: new Date(),
          })
          .onConflict(['condominium_id', 'email'])
          .ignore();

        const existingMembership = await knex('unit_memberships')
          .where({ condominium_id: condo.id, unit_id: unit.id, person_id: person.id })
          .first();

        if (!existingMembership) {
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
    }
  }

  // 3. Proveedores frecuentes del condominio
  const suppliers = [
    { company: 'Elevadores Andinos C.A.', doc: 'J-30111222-1', email: 'facturacion@elevadores.example.test' },
    { company: 'Servicios Eléctricos Torre C.A.', doc: 'J-30222333-2', email: 'cobranza@electricos.example.test' },
    { company: 'Aguas y Bombas del Centro C.A.', doc: 'J-30333444-3', email: 'facturas@aguasbombas.example.test' },
    { company: 'Seguridad Integral 24/7 C.A.', doc: 'J-30444555-4', email: 'admin@seguridad247.example.test' },
    { company: 'Mantenimiento Verde Jardines C.A.', doc: 'J-30555666-5', email: 'pagos@verdejardines.example.test' },
    { company: 'Limpieza Corporativa Express C.A.', doc: 'J-30666777-6', email: 'facturacion@limpieza.example.test' },
  ];

  for (const s of suppliers) {
    let supplier = await knex('people')
      .where({ condominium_id: condo.id, document_type: 'J', document_number: s.doc })
      .first();
    if (!supplier) {
      [supplier] = await knex('people')
        .insert({
          condominium_id: condo.id,
          kind: 'LEGAL',
          company_name: s.company,
          document_type: 'J',
          document_number: s.doc,
          is_supplier: true,
          tags: ['proveedor'],
        })
        .returning('*');
    }

    await knex('person_emails')
      .insert({
        condominium_id: condo.id,
        person_id: supplier.id,
        email: s.email,
        is_primary: true,
        is_verified: true,
        verified_at: new Date(),
      })
      .onConflict(['condominium_id', 'email'])
      .ignore();
  }
}
