import type { Knex } from 'knex';

/**
 * Fase 5 — Morosidad / Cuentas por Cobrar con Histórico + Envíos de Correo a Propietarios
 * - `email_dispatches`: cola auditable de correos enviados (recibos, estados de cuenta, avisos de mora)
 * - `delinquency_snapshots`: foto histórica periódica de morosidad por unidad en USD y Bs. (tasa BCV)
 * - `delinquency_events`: bitácora inmutable de gestiones de cobranza (avisos, promesas de pago, regularización)
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('email_dispatches', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id').notNullable().references('id').inTable('condominiums').onDelete('CASCADE');
    t.uuid('unit_id').nullable().references('id').inTable('units').onDelete('SET NULL');
    t.uuid('person_id').nullable().references('id').inTable('people').onDelete('SET NULL');
    t.uuid('billing_period_id').nullable().references('id').inTable('billing_periods').onDelete('SET NULL');
    t.string('recipient_email', 255).notNullable();
    t.string('recipient_name', 255).nullable();
    t.string('template_type', 40).notNullable(); // RECEIPT | ACCOUNT_STATEMENT | DELINQUENCY_NOTICE | OWNER_INVITE | PASSWORD_RESET
    t.string('subject', 255).notNullable();
    t.string('status', 20).notNullable().defaultTo('QUEUED'); // QUEUED | SENT | FAILED
    t.integer('attempts').notNullable().defaultTo(0);
    t.string('provider_message_id', 255).nullable();
    t.text('error_message').nullable();
    t.jsonb('payload').notNullable().defaultTo('{}');
    t.timestamp('sent_at', { useTz: true }).nullable();
    t.uuid('created_by').nullable().references('id').inTable('users').onDelete('SET NULL');
    t.timestamps(true, true);

    t.index(['condominium_id', 'created_at'], 'idx_email_dispatches_condo_created');
    t.index(['condominium_id', 'unit_id'], 'idx_email_dispatches_unit');
    t.index(['condominium_id', 'status'], 'idx_email_dispatches_status');
  });

  await knex.schema.createTable('delinquency_snapshots', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id').notNullable().references('id').inTable('condominiums').onDelete('CASCADE');
    t.uuid('unit_id').notNullable().references('id').inTable('units').onDelete('CASCADE');
    t.uuid('owner_person_id').nullable().references('id').inTable('people').onDelete('SET NULL');
    t.date('snapshot_date').notNullable();
    t.decimal('total_due_usd', 14, 2).notNullable().defaultTo(0);
    t.decimal('bcv_rate', 14, 4).notNullable().defaultTo(0);
    t.decimal('total_due_ves', 18, 2).notNullable().defaultTo(0);
    t.integer('overdue_charges_count').notNullable().defaultTo(0);
    t.date('oldest_due_date').nullable();
    t.integer('days_overdue').notNullable().defaultTo(0);
    t.string('aging_bucket', 20).notNullable().defaultTo('CURRENT'); // CURRENT | 1_30 | 31_60 | 61_90 | 90_PLUS
    t.uuid('created_by').nullable().references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    t.unique(['condominium_id', 'unit_id', 'snapshot_date'], {
      indexName: 'uq_delinquency_snapshot_unit_date',
    });
    t.index(['condominium_id', 'snapshot_date'], 'idx_delinquency_snapshots_date');
    t.index(['condominium_id', 'aging_bucket'], 'idx_delinquency_snapshots_bucket');
  });

  await knex.schema.createTable('delinquency_events', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id').notNullable().references('id').inTable('condominiums').onDelete('CASCADE');
    t.uuid('unit_id').notNullable().references('id').inTable('units').onDelete('CASCADE');
    t.uuid('person_id').nullable().references('id').inTable('people').onDelete('SET NULL');
    t.string('event_type', 40).notNullable(); // ENTERED_DELINQUENCY | REMINDER_SENT | PAYMENT_PROMISE | PARTIAL_PAYMENT | REGULARIZED | NOTE
    t.decimal('amount_usd', 14, 2).notNullable().defaultTo(0);
    t.decimal('bcv_rate', 14, 4).notNullable().defaultTo(0);
    t.decimal('amount_ves', 18, 2).notNullable().defaultTo(0);
    t.date('promise_date').nullable();
    t.text('notes').nullable();
    t.uuid('email_dispatch_id').nullable().references('id').inTable('email_dispatches').onDelete('SET NULL');
    t.uuid('created_by').nullable().references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    t.index(['condominium_id', 'unit_id', 'created_at'], 'idx_delinquency_events_unit');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('delinquency_events');
  await knex.schema.dropTableIfExists('delinquency_snapshots');
  await knex.schema.dropTableIfExists('email_dispatches');
}
