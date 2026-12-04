import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // 1. mail_accounts (Cuentas IMAP por condominio o compartida por alias +slug)
  await knex.schema.createTable('mail_accounts', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id').references('id').inTable('condominiums').onDelete('CASCADE');
    t.string('host', 160).notNullable();
    t.integer('port').notNullable().defaultTo(993);
    t.boolean('secure').notNullable().defaultTo(true);
    t.string('username', 180).notNullable();
    t.text('password_enc').notNullable();
    t.string('mailbox', 80).notNullable().defaultTo('INBOX');
    t.bigInteger('last_uid').notNullable().defaultTo(0);
    t.bigInteger('uid_validity');
    t.boolean('is_active').notNullable().defaultTo(true);
    t.timestamp('last_polled_at', { useTz: true });
    t.text('last_error');
    t.timestamps(true, true);

    t.index(['condominium_id', 'is_active'], 'idx_mail_accounts_condo');
  });

  // 2. inbound_emails (Correos recibidos — idempotentes por message_id)
  await knex.schema.createTable('inbound_emails', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.uuid('mail_account_id').references('id').inTable('mail_accounts').onDelete('SET NULL');
    t.string('message_id', 255).notNullable();
    t.specificType('from_email', 'citext').notNullable();
    t.string('from_name', 180);
    t.string('to_email', 255).notNullable();
    t.string('subject', 500);
    t.timestamp('received_at', { useTz: true }).notNullable();
    t.uuid('person_id').references('id').inTable('people').onDelete('SET NULL');
    t.jsonb('auth_results').defaultTo('{}');
    t.string('status', 24)
      .notNullable()
      .defaultTo('RECEIVED')
      .checkIn(['RECEIVED', 'PROCESSED', 'QUARANTINED', 'IGNORED', 'FAILED']);
    t.uuid('raw_file_id').references('id').inTable('files').onDelete('SET NULL');
    t.text('error');
    t.timestamps(true, true);

    t.unique(['condominium_id', 'message_id'], { indexName: 'uq_inbound_emails_condo_msgid' });
    t.index(['condominium_id', 'status', 'received_at'], 'idx_inbound_emails_status');
  });

  // 3. import_templates (Plantillas de mapeo de columnas Excel/CSV y reglas PDF)
  await knex.schema.createTable('import_templates', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.string('name', 140).notNullable();
    t.string('doc_kind', 32)
      .notNullable()
      .checkIn(['EXPENSE_INVOICE', 'PAYMENT_PROOF', 'UNITS', 'PEOPLE']);
    t.string('file_type', 16).notNullable().checkIn(['XLSX', 'CSV', 'PDF']);
    t.string('sheet_name', 100);
    t.integer('header_row').notNullable().defaultTo(1);
    t.jsonb('column_map').notNullable().defaultTo('{}');
    t.jsonb('pdf_rules').notNullable().defaultTo('{}');
    t.jsonb('match_rules').notNullable().defaultTo('{}');
    t.boolean('is_default').notNullable().defaultTo(false);
    t.timestamps(true, true);

    t.index(['condominium_id', 'doc_kind', 'file_type'], 'idx_import_templates_lookup');
  });

  // 4. inbound_documents (Bandeja de revisión humana de adjuntos Excel/PDF)
  await knex.schema.createTable('inbound_documents', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.uuid('inbound_email_id').references('id').inTable('inbound_emails').onDelete('SET NULL');
    t.uuid('file_id').notNullable().references('id').inTable('files').onDelete('RESTRICT');
    t.uuid('template_id').references('id').inTable('import_templates').onDelete('SET NULL');
    t.string('doc_kind', 32)
      .notNullable()
      .defaultTo('EXPENSE_INVOICE')
      .checkIn(['EXPENSE_INVOICE', 'PAYMENT_PROOF', 'UNITS', 'PEOPLE']);
    t.string('status', 24)
      .notNullable()
      .defaultTo('PENDING_PARSE')
      .checkIn([
        'PENDING_PARSE',
        'PARSED',
        'PENDING_REVIEW',
        'APPROVED',
        'REJECTED',
        'FAILED',
        'QUARANTINED',
      ]);
    t.jsonb('parsed_data').defaultTo('{}');
    t.decimal('confidence', 4, 3).defaultTo(0);
    t.jsonb('parse_errors').defaultTo('[]');
    t.uuid('person_id').references('id').inTable('people').onDelete('SET NULL');
    t.uuid('unit_id').references('id').inTable('units').onDelete('SET NULL');
    t.uuid('reviewed_by').references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('reviewed_at', { useTz: true });
    t.text('reject_reason');
    t.string('result_entity', 32);
    t.uuid('result_id');
    t.integer('attempts').notNullable().defaultTo(0);
    t.timestamps(true, true);

    t.unique(['condominium_id', 'file_id'], { indexName: 'uq_inbound_docs_condo_file' });
    t.index(['condominium_id', 'status', 'created_at'], 'idx_inbound_docs_inbox');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('inbound_documents');
  await knex.schema.dropTableIfExists('import_templates');
  await knex.schema.dropTableIfExists('inbound_emails');
  await knex.schema.dropTableIfExists('mail_accounts');
}
