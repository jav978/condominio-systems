import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Asegurar extensiones requeridas (idempotente)
  await knex.raw('CREATE EXTENSION IF NOT EXISTS pgcrypto');
  await knex.raw('CREATE EXTENSION IF NOT EXISTS citext');
  await knex.raw('CREATE EXTENSION IF NOT EXISTS pg_trgm');

  // 1. condominiums
  await knex.schema.createTable('condominiums', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('name', 160).notNullable();
    t.string('slug', 80).notNullable().unique();
    t.string('type', 24)
      .notNullable()
      .defaultTo('RESIDENTIAL')
      .checkIn(['RESIDENTIAL', 'OFFICE', 'COMMERCIAL', 'MIXED']);
    t.string('tax_id', 60);
    t.text('address');
    t.string('city', 100);
    t.string('country', 80);
    t.string('timezone', 64).notNullable().defaultTo('America/Caracas');
    t.string('base_currency', 3).notNullable().defaultTo('USD');
    t.uuid('logo_file_id');
    t.boolean('is_active').notNullable().defaultTo(true);
    t.timestamps(true, true);
  });

  // 2. users
  await knex.schema.createTable('users', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.specificType('email', 'citext').notNullable().unique();
    t.string('password_hash', 255).notNullable();
    t.string('first_name', 100).notNullable();
    t.string('last_name', 100).notNullable();
    t.string('phone', 40);
    t.boolean('is_super_admin').notNullable().defaultTo(false);
    t.boolean('is_active').notNullable().defaultTo(true);
    t.timestamp('email_verified_at', { useTz: true });
    t.integer('failed_login_count').notNullable().defaultTo(0);
    t.timestamp('locked_until', { useTz: true });
    t.timestamp('last_login_at', { useTz: true });
    t.timestamp('password_changed_at', { useTz: true });
    t.timestamps(true, true);
  });

  // 3. files (almacenamiento en MinIO/S3)
  await knex.schema.createTable('files', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('RESTRICT');
    t.string('storage_key', 512).notNullable().unique();
    t.string('original_name', 255).notNullable();
    t.string('mime_type', 120).notNullable();
    t.bigInteger('size_bytes').notNullable();
    t.string('sha256', 64).notNullable();
    t.string('av_status', 20)
      .notNullable()
      .defaultTo('PENDING')
      .checkIn(['PENDING', 'CLEAN', 'INFECTED', 'SKIPPED']);
    t.uuid('uploaded_by').references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    t.index(['condominium_id', 'sha256'], 'idx_files_condo_sha256');
  });

  // FK diferida de condominiums.logo_file_id -> files.id
  await knex.schema.alterTable('condominiums', (t) => {
    t.foreign('logo_file_id').references('id').inTable('files').onDelete('SET NULL');
  });

  // 4. memberships (RBAC por condominio)
  await knex.schema.createTable('memberships', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.string('role', 24)
      .notNullable()
      .checkIn(['ADMIN', 'BOARD', 'STAFF', 'OWNER', 'RESIDENT']);
    t.boolean('is_active').notNullable().defaultTo(true);
    t.timestamps(true, true);

    t.unique(['user_id', 'condominium_id'], { indexName: 'uq_memberships_user_condo' });
    t.index(['condominium_id', 'role'], 'idx_memberships_condo_role');
  });

  // 5. invitations
  await knex.schema.createTable('invitations', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.specificType('email', 'citext').notNullable();
    t.string('role', 24)
      .notNullable()
      .checkIn(['ADMIN', 'BOARD', 'STAFF', 'OWNER', 'RESIDENT']);
    t.string('token_hash', 128).notNullable().unique();
    t.timestamp('expires_at', { useTz: true }).notNullable();
    t.timestamp('accepted_at', { useTz: true });
    t.uuid('invited_by').references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    t.index(['condominium_id', 'email'], 'idx_invitations_condo_email');
  });

  // 6. settings (clave-valor por condominio)
  await knex.schema.createTable('settings', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.string('key', 100).notNullable();
    t.jsonb('value').notNullable().defaultTo('{}');
    t.boolean('is_public').notNullable().defaultTo(false);
    t.timestamps(true, true);

    t.unique(['condominium_id', 'key'], { indexName: 'uq_settings_condo_key' });
  });

  // 7. sequences (correlativos sin huecos por condominio y año)
  await knex.schema.createTable('sequences', (t) => {
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.string('key', 40).notNullable();
    t.integer('year').notNullable();
    t.bigInteger('last_value').notNullable().defaultTo(0);

    t.primary(['condominium_id', 'key', 'year']);
  });

  // 8. audit_logs (inmutable / append-only)
  await knex.schema.createTable('audit_logs', (t) => {
    t.bigIncrements('id').primary();
    t.uuid('condominium_id').references('id').inTable('condominiums').onDelete('SET NULL');
    t.uuid('user_id').references('id').inTable('users').onDelete('SET NULL');
    t.string('action', 40).notNullable();
    t.string('entity', 60).notNullable();
    t.string('entity_id', 80);
    t.jsonb('before');
    t.jsonb('after');
    t.string('ip', 64);
    t.text('user_agent');
    t.string('request_id', 64);
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    t.index(['condominium_id', 'created_at'], 'idx_audit_condo_created');
    t.index(['entity', 'entity_id'], 'idx_audit_entity');
  });

  // Trigger de inmutabilidad sobre audit_logs
  await knex.raw(`
    CREATE OR REPLACE FUNCTION prevent_audit_logs_mutation()
    RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'audit_logs is append-only: % is not allowed', TG_OP;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_logs_mutation();
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs');
  await knex.raw('DROP FUNCTION IF EXISTS prevent_audit_logs_mutation()');
  await knex.schema.dropTableIfExists('audit_logs');
  await knex.schema.dropTableIfExists('sequences');
  await knex.schema.dropTableIfExists('settings');
  await knex.schema.dropTableIfExists('invitations');
  await knex.schema.dropTableIfExists('memberships');
  await knex.schema.alterTable('condominiums', (t) => {
    t.dropForeign(['logo_file_id']);
  });
  await knex.schema.dropTableIfExists('files');
  await knex.schema.dropTableIfExists('users');
  await knex.schema.dropTableIfExists('condominiums');
}
