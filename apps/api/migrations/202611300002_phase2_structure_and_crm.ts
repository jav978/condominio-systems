import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // 1. buildings (Torres / Bloques)
  await knex.schema.createTable('buildings', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.string('name', 120).notNullable();
    t.string('code', 32).notNullable();
    t.integer('floors').notNullable().defaultTo(1);
    t.timestamps(true, true);

    t.unique(['condominium_id', 'code'], { indexName: 'uq_buildings_condo_code' });
    t.index(['condominium_id'], 'idx_buildings_condo');
  });

  // 2. units (Apartamentos, Oficinas, Locales, Estacionamientos, Maleteros)
  await knex.schema.createTable('units', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.uuid('building_id').references('id').inTable('buildings').onDelete('SET NULL');
    t.string('code', 40).notNullable();
    t.string('floor', 20);
    t.string('type', 24)
      .notNullable()
      .defaultTo('APARTMENT')
      .checkIn(['APARTMENT', 'OFFICE', 'COMMERCIAL_UNIT', 'PARKING', 'STORAGE', 'OTHER']);
    t.decimal('area_m2', 10, 2);
    t.decimal('aliquot', 9, 6).notNullable().defaultTo(0);
    t.boolean('is_active').notNullable().defaultTo(true);
    t.text('notes');
    t.timestamps(true, true);

    t.unique(['condominium_id', 'code'], { indexName: 'uq_units_condo_code' });
    t.index(['condominium_id', 'building_id'], 'idx_units_condo_building');
  });

  // 3. people (CRM: Propietarios, Inquilinos, Proveedores, Autorizados)
  await knex.schema.createTable('people', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.uuid('user_id').references('id').inTable('users').onDelete('SET NULL');
    t.string('kind', 16).notNullable().defaultTo('NATURAL').checkIn(['NATURAL', 'LEGAL']);
    t.string('first_name', 120);
    t.string('last_name', 120);
    t.string('company_name', 180);
    t.string('document_type', 20);
    t.string('document_number', 60);
    t.string('phone', 40);
    t.string('mobile', 40);
    t.text('address');
    t.boolean('is_supplier').notNullable().defaultTo(false);
    t.specificType('tags', 'text[]').notNullable().defaultTo(knex.raw("ARRAY[]::text[]"));
    t.text('notes');
    t.timestamp('deleted_at', { useTz: true });
    t.timestamps(true, true);

    t.index(['condominium_id', 'is_supplier'], 'idx_people_condo_supplier');
  });

  // Unicidad parcial de documento para personas activas
  await knex.raw(`
    CREATE UNIQUE INDEX uq_people_condo_doc
    ON people (condominium_id, document_type, document_number)
    WHERE deleted_at IS NULL AND document_number IS NOT NULL;
  `);

  // Índice GIN trigram para búsqueda rápida por nombre o razón social
  await knex.raw(`
    CREATE INDEX idx_people_name_trgm
    ON people USING gin (
      (coalesce(first_name, '') || ' ' || coalesce(last_name, '') || ' ' || coalesce(company_name, '')) gin_trgm_ops
    );
  `);

  // 4. person_emails (correos múltiples usados para identificar remitentes de facturas)
  await knex.schema.createTable('person_emails', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.uuid('person_id').notNullable().references('id').inTable('people').onDelete('CASCADE');
    t.specificType('email', 'citext').notNullable();
    t.boolean('is_primary').notNullable().defaultTo(false);
    t.boolean('is_verified').notNullable().defaultTo(true);
    t.timestamp('verified_at', { useTz: true });
    t.timestamps(true, true);

    t.unique(['condominium_id', 'email'], { indexName: 'uq_person_emails_condo_email' });
    t.index(['person_id'], 'idx_person_emails_person');
  });

  // 5. unit_memberships (Relación Unidad <-> Persona con rol y vigencia)
  await knex.schema.createTable('unit_memberships', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.uuid('unit_id').notNullable().references('id').inTable('units').onDelete('CASCADE');
    t.uuid('person_id').notNullable().references('id').inTable('people').onDelete('CASCADE');
    t.string('role', 24)
      .notNullable()
      .defaultTo('OWNER')
      .checkIn(['OWNER', 'CO_OWNER', 'TENANT', 'AUTHORIZED']);
    t.decimal('ownership_pct', 5, 2).notNullable().defaultTo(100);
    t.boolean('is_billing_contact').notNullable().defaultTo(false);
    t.date('start_date').notNullable().defaultTo(knex.fn.now());
    t.date('end_date');
    t.timestamps(true, true);

    t.index(['condominium_id', 'unit_id'], 'idx_unit_memberships_unit');
    t.index(['condominium_id', 'person_id'], 'idx_unit_memberships_person');
  });

  // Índice parcial de relaciones vigentes
  await knex.raw(`
    CREATE INDEX idx_unit_memberships_active
    ON unit_memberships (condominium_id, unit_id, person_id)
    WHERE end_date IS NULL;
  `);

  // 6. crm_interactions (Bitácora de interacciones CRM)
  await knex.schema.createTable('crm_interactions', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.uuid('person_id').notNullable().references('id').inTable('people').onDelete('CASCADE');
    t.uuid('unit_id').references('id').inTable('units').onDelete('SET NULL');
    t.string('type', 20)
      .notNullable()
      .defaultTo('NOTE')
      .checkIn(['CALL', 'EMAIL', 'MEETING', 'NOTE', 'WHATSAPP']);
    t.string('subject', 200).notNullable();
    t.text('body');
    t.timestamp('follow_up_at', { useTz: true });
    t.string('status', 16).notNullable().defaultTo('OPEN').checkIn(['OPEN', 'DONE']);
    t.uuid('created_by').references('id').inTable('users').onDelete('SET NULL');
    t.timestamps(true, true);

    t.index(['condominium_id', 'person_id', 'created_at'], 'idx_crm_interactions_person');
    t.index(['condominium_id', 'status', 'follow_up_at'], 'idx_crm_interactions_followup');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('crm_interactions');
  await knex.schema.dropTableIfExists('unit_memberships');
  await knex.schema.dropTableIfExists('person_emails');
  await knex.schema.dropTableIfExists('people');
  await knex.schema.dropTableIfExists('units');
  await knex.schema.dropTableIfExists('buildings');
}
