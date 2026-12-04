import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // 1. funds
  await knex.schema.createTable('funds', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.string('name', 100).notNullable();
    t.string('code', 32).notNullable();
    t.boolean('is_default').notNullable().defaultTo(false);
    t.timestamps(true, true);

    t.unique(['condominium_id', 'code'], { indexName: 'uq_funds_condo_code' });
  });

  // 2. expense_categories
  await knex.schema.createTable('expense_categories', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.string('name', 120).notNullable();
    t.string('code', 32).notNullable();
    t.uuid('parent_id').references('id').inTable('expense_categories').onDelete('SET NULL');
    t.string('distribution_default', 16)
      .notNullable()
      .defaultTo('ALIQUOT')
      .checkIn(['ALIQUOT', 'EQUAL', 'FIXED', 'NONE']);
    t.timestamps(true, true);

    t.unique(['condominium_id', 'code'], { indexName: 'uq_exp_cat_condo_code' });
  });

  // 3. billing_periods
  await knex.schema.createTable('billing_periods', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.integer('year').notNullable();
    t.integer('month').notNullable().checkBetween([1, 12]);
    t.string('label', 60).notNullable();
    t.date('issue_date').notNullable();
    t.date('due_date').notNullable();
    t.string('status', 20)
      .notNullable()
      .defaultTo('OPEN')
      .checkIn(['OPEN', 'PREVIEWED', 'ISSUED', 'CLOSED']);
    t.decimal('total_expenses', 14, 2).notNullable().defaultTo(0);
    t.decimal('total_charged', 14, 2).notNullable().defaultTo(0);
    t.decimal('reserve_pct', 5, 2).notNullable().defaultTo(0);
    t.jsonb('late_fee_rule').defaultTo('{}');
    t.uuid('issued_by').references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('issued_at', { useTz: true });
    t.timestamp('closed_at', { useTz: true });
    t.timestamps(true, true);

    t.unique(['condominium_id', 'year', 'month'], { indexName: 'uq_billing_periods_ym' });
  });

  // 4. expenses
  await knex.schema.createTable('expenses', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.string('number', 40).notNullable();
    t.uuid('supplier_id').references('id').inTable('people').onDelete('SET NULL');
    t.string('supplier_invoice_number', 80);
    t.uuid('category_id').references('id').inTable('expense_categories').onDelete('SET NULL');
    t.uuid('fund_id').references('id').inTable('funds').onDelete('SET NULL');
    t.text('description').notNullable();
    t.date('issue_date').notNullable();
    t.date('due_date');
    t.string('currency', 3).notNullable().defaultTo('USD');
    t.decimal('exchange_rate', 18, 6).notNullable().defaultTo(1);
    t.decimal('subtotal', 14, 2).notNullable().defaultTo(0);
    t.decimal('tax_amount', 14, 2).notNullable().defaultTo(0);
    t.decimal('total', 14, 2).notNullable();
    t.decimal('total_base', 14, 2).notNullable();
    t.string('distribution', 16)
      .notNullable()
      .defaultTo('ALIQUOT')
      .checkIn(['ALIQUOT', 'EQUAL', 'FIXED', 'NONE']);
    t.string('status', 24)
      .notNullable()
      .defaultTo('DRAFT')
      .checkIn(['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'BILLED', 'VOID']);
    t.uuid('approved_by').references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('approved_at', { useTz: true });
    t.uuid('billing_period_id').references('id').inTable('billing_periods').onDelete('SET NULL');
    t.uuid('source_document_id').references('id').inTable('inbound_documents').onDelete('SET NULL');
    t.uuid('attachment_file_id').references('id').inTable('files').onDelete('SET NULL');
    t.uuid('created_by').references('id').inTable('users').onDelete('SET NULL');
    t.timestamps(true, true);

    t.unique(['condominium_id', 'number'], { indexName: 'uq_expenses_condo_number' });
    t.index(['condominium_id', 'status', 'issue_date'], 'idx_expenses_status_date');
  });

  await knex.raw(`
    CREATE UNIQUE INDEX uq_expenses_supplier_inv
    ON expenses (condominium_id, supplier_id, supplier_invoice_number)
    WHERE supplier_id IS NOT NULL AND supplier_invoice_number IS NOT NULL AND status <> 'VOID';
  `);

  // 5. charges (Cuotas / Recibos por unidad)
  await knex.schema.createTable('charges', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.string('number', 40).notNullable();
    t.uuid('billing_period_id').references('id').inTable('billing_periods').onDelete('SET NULL');
    t.uuid('unit_id').notNullable().references('id').inTable('units').onDelete('RESTRICT');
    t.string('type', 20)
      .notNullable()
      .defaultTo('ORDINARY')
      .checkIn(['ORDINARY', 'EXTRAORDINARY', 'LATE_FEE', 'ADJUSTMENT', 'OTHER']);
    t.string('description', 255).notNullable();
    t.decimal('aliquot_applied', 9, 6).notNullable().defaultTo(0);
    t.decimal('amount', 14, 2).notNullable();
    t.decimal('amount_paid', 14, 2).notNullable().defaultTo(0);
    t.specificType('balance', 'numeric(14,2) GENERATED ALWAYS AS (amount - amount_paid) STORED');
    t.date('due_date').notNullable();
    t.string('status', 16)
      .notNullable()
      .defaultTo('PENDING')
      .checkIn(['PENDING', 'PARTIAL', 'PAID', 'OVERDUE', 'VOID']);
    t.uuid('pdf_file_id').references('id').inTable('files').onDelete('SET NULL');
    t.timestamps(true, true);

    t.unique(['condominium_id', 'number'], { indexName: 'uq_charges_condo_number' });
    t.index(['condominium_id', 'unit_id', 'status', 'due_date'], 'idx_charges_unit_status');
  });

  // 6. charge_lines (Desglose del recibo por gasto)
  await knex.schema.createTable('charge_lines', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('charge_id').notNullable().references('id').inTable('charges').onDelete('CASCADE');
    t.uuid('expense_id').references('id').inTable('expenses').onDelete('SET NULL');
    t.string('description', 255).notNullable();
    t.decimal('amount', 14, 2).notNullable();
  });

  // 7. payments
  await knex.schema.createTable('payments', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.string('number', 40).notNullable();
    t.uuid('unit_id').notNullable().references('id').inTable('units').onDelete('RESTRICT');
    t.uuid('payer_person_id').references('id').inTable('people').onDelete('SET NULL');
    t.string('method', 24)
      .notNullable()
      .checkIn(['TRANSFER', 'DEPOSIT', 'CASH', 'CARD', 'MOBILE_PAYMENT', 'CHECK', 'OTHER']);
    t.string('bank_reference', 120);
    t.date('paid_at').notNullable();
    t.string('currency', 3).notNullable().defaultTo('USD');
    t.decimal('exchange_rate', 18, 6).notNullable().defaultTo(1);
    t.decimal('amount', 14, 2).notNullable();
    t.decimal('amount_base', 14, 2).notNullable();
    t.string('status', 16)
      .notNullable()
      .defaultTo('REPORTED')
      .checkIn(['REPORTED', 'VERIFIED', 'REJECTED', 'VOID']);
    t.uuid('proof_file_id').references('id').inTable('files').onDelete('SET NULL');
    t.uuid('source_document_id').references('id').inTable('inbound_documents').onDelete('SET NULL');
    t.uuid('verified_by').references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('verified_at', { useTz: true });
    t.text('reject_reason');
    t.timestamps(true, true);

    t.unique(['condominium_id', 'number'], { indexName: 'uq_payments_condo_number' });
    t.index(['condominium_id', 'status', 'paid_at'], 'idx_payments_status_date');
  });

  await knex.raw(`
    CREATE UNIQUE INDEX uq_payments_bank_ref
    ON payments (condominium_id, method, bank_reference)
    WHERE bank_reference IS NOT NULL AND status <> 'VOID' AND status <> 'REJECTED';
  `);

  // 8. payment_allocations
  await knex.schema.createTable('payment_allocations', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('payment_id').notNullable().references('id').inTable('payments').onDelete('RESTRICT');
    t.uuid('charge_id').notNullable().references('id').inTable('charges').onDelete('RESTRICT');
    t.decimal('amount', 14, 2).notNullable();
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    t.index(['payment_id'], 'idx_alloc_payment');
    t.index(['charge_id'], 'idx_alloc_charge');
  });

  // 9. ledger_entries (Libro auxiliar append-only)
  await knex.schema.createTable('ledger_entries', (t) => {
    t.bigIncrements('id').primary();
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('RESTRICT');
    t.uuid('unit_id').notNullable().references('id').inTable('units').onDelete('RESTRICT');
    t.date('entry_date').notNullable();
    t.string('type', 24)
      .notNullable()
      .checkIn(['CHARGE', 'PAYMENT', 'LATE_FEE', 'ADJUSTMENT', 'REVERSAL', 'CREDIT_BALANCE']);
    t.string('ref_entity', 40).notNullable();
    t.uuid('ref_id').notNullable();
    t.decimal('debit', 14, 2).notNullable().defaultTo(0);
    t.decimal('credit', 14, 2).notNullable().defaultTo(0);
    t.string('description', 255).notNullable();
    t.uuid('created_by').references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    t.index(['condominium_id', 'unit_id', 'entry_date'], 'idx_ledger_unit_date');
  });

  await knex.raw(`
    CREATE OR REPLACE FUNCTION prevent_ledger_mutation()
    RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'ledger_entries is append-only: % is not allowed', TG_OP;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_ledger_entries_immutable
    BEFORE UPDATE OR DELETE ON ledger_entries
    FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();
  `);

  // 10. exchange_rates
  await knex.schema.createTable('exchange_rates', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.date('date').notNullable();
    t.string('from_currency', 3).notNullable();
    t.string('to_currency', 3).notNullable();
    t.decimal('rate', 18, 6).notNullable();
    t.string('source', 60);
    t.timestamps(true, true);

    t.unique(['condominium_id', 'date', 'from_currency', 'to_currency'], {
      indexName: 'uq_exchange_rates_day',
    });
  });

  // 11. reports
  await knex.schema.createTable('reports', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.string('type', 32)
      .notNullable()
      .checkIn(['ACCOUNT_STATEMENT', 'EXPENSE_LIST', 'DELINQUENCY', 'COLLECTION', 'PERIOD_CLOSE']);
    t.string('format', 8).notNullable().checkIn(['PDF', 'XLSX']);
    t.jsonb('filters').notNullable().defaultTo('{}');
    t.string('status', 16)
      .notNullable()
      .defaultTo('QUEUED')
      .checkIn(['QUEUED', 'RUNNING', 'READY', 'FAILED']);
    t.uuid('file_id').references('id').inTable('files').onDelete('SET NULL');
    t.text('error');
    t.uuid('requested_by').references('id').inTable('users').onDelete('SET NULL');
    t.timestamp('expires_at', { useTz: true });
    t.timestamps(true, true);

    t.index(['condominium_id', 'created_at'], 'idx_reports_condo_created');
  });

  // 12. announcements (Avisos)
  await knex.schema.createTable('announcements', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('condominium_id')
      .notNullable()
      .references('id')
      .inTable('condominiums')
      .onDelete('CASCADE');
    t.string('title', 200).notNullable();
    t.text('body').notNullable();
    t.jsonb('audience').notNullable().defaultTo('{}');
    t.specificType('channels', 'text[]').notNullable().defaultTo(knex.raw("ARRAY['IN_APP']::text[]"));
    t.timestamp('published_at', { useTz: true });
    t.timestamp('expires_at', { useTz: true });
    t.boolean('pinned').notNullable().defaultTo(false);
    t.uuid('created_by').references('id').inTable('users').onDelete('SET NULL');
    t.timestamps(true, true);

    t.index(['condominium_id', 'published_at'], 'idx_announcements_condo_pub');
  });

  // --- Vistas SQL para reportes y dashboard ---
  await knex.raw(`
    CREATE OR REPLACE VIEW v_unit_balances AS
    SELECT
      u.condominium_id,
      u.id AS unit_id,
      u.code AS unit_code,
      u.aliquot,
      COALESCE(SUM(le.debit - le.credit), 0)::numeric(14,2) AS balance,
      MIN(c.due_date) FILTER (WHERE c.status IN ('PENDING', 'PARTIAL', 'OVERDUE') AND c.balance > 0) AS oldest_unpaid_due_date
    FROM units u
    LEFT JOIN ledger_entries le ON le.unit_id = u.id
    LEFT JOIN charges c ON c.unit_id = u.id
    WHERE u.is_active = true
    GROUP BY u.condominium_id, u.id, u.code, u.aliquot;

    CREATE OR REPLACE VIEW v_delinquency_aging AS
    SELECT
      c.condominium_id,
      c.unit_id,
      u.code AS unit_code,
      COALESCE(SUM(c.balance) FILTER (WHERE CURRENT_DATE - c.due_date BETWEEN 1 AND 30), 0)::numeric(14,2) AS days_1_30,
      COALESCE(SUM(c.balance) FILTER (WHERE CURRENT_DATE - c.due_date BETWEEN 31 AND 60), 0)::numeric(14,2) AS days_31_60,
      COALESCE(SUM(c.balance) FILTER (WHERE CURRENT_DATE - c.due_date BETWEEN 61 AND 90), 0)::numeric(14,2) AS days_61_90,
      COALESCE(SUM(c.balance) FILTER (WHERE CURRENT_DATE - c.due_date > 90), 0)::numeric(14,2) AS days_over_90,
      COALESCE(SUM(c.balance) FILTER (WHERE c.due_date < CURRENT_DATE), 0)::numeric(14,2) AS total_overdue
    FROM charges c
    JOIN units u ON u.id = c.unit_id
    WHERE c.status IN ('PENDING', 'PARTIAL', 'OVERDUE') AND c.balance > 0
    GROUP BY c.condominium_id, c.unit_id, u.code;

    CREATE OR REPLACE VIEW v_period_summary AS
    SELECT
      bp.condominium_id,
      bp.id AS billing_period_id,
      bp.label,
      bp.year,
      bp.month,
      bp.status,
      bp.total_expenses,
      COALESCE(SUM(c.amount), 0)::numeric(14,2) AS total_charged,
      COALESCE(SUM(c.amount_paid), 0)::numeric(14,2) AS total_collected,
      CASE
        WHEN COALESCE(SUM(c.amount), 0) = 0 THEN 0
        ELSE ROUND((COALESCE(SUM(c.amount_paid), 0) / SUM(c.amount)) * 100, 2)
      END AS collection_pct
    FROM billing_periods bp
    LEFT JOIN charges c ON c.billing_period_id = bp.id AND c.status <> 'VOID'
    GROUP BY bp.condominium_id, bp.id, bp.label, bp.year, bp.month, bp.status, bp.total_expenses;

    CREATE OR REPLACE VIEW v_dashboard_kpis AS
    SELECT
      c.id AS condominium_id,
      COALESCE((
        SELECT SUM(p.amount_base)
        FROM payments p
        WHERE p.condominium_id = c.id
          AND p.status = 'VERIFIED'
          AND date_trunc('month', p.paid_at) = date_trunc('month', CURRENT_DATE)
      ), 0)::numeric(14,2) AS month_collected,
      COALESCE((
        SELECT SUM(ch.balance)
        FROM charges ch
        WHERE ch.condominium_id = c.id
          AND ch.status IN ('PENDING', 'PARTIAL', 'OVERDUE')
          AND ch.due_date < CURRENT_DATE
      ), 0)::numeric(14,2) AS total_overdue,
      (
        SELECT COUNT(*)::int
        FROM inbound_documents d
        WHERE d.condominium_id = c.id
          AND d.status IN ('PENDING_REVIEW', 'PARSED', 'QUARANTINED')
      ) AS pending_documents,
      (
        SELECT COUNT(*)::int
        FROM payments p
        WHERE p.condominium_id = c.id
          AND p.status = 'REPORTED'
      ) AS pending_payments
    FROM condominiums c;
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP VIEW IF EXISTS v_dashboard_kpis');
  await knex.raw('DROP VIEW IF EXISTS v_period_summary');
  await knex.raw('DROP VIEW IF EXISTS v_delinquency_aging');
  await knex.raw('DROP VIEW IF EXISTS v_unit_balances');
  await knex.raw('DROP TRIGGER IF EXISTS trg_ledger_entries_immutable ON ledger_entries');
  await knex.raw('DROP FUNCTION IF EXISTS prevent_ledger_mutation()');
  await knex.schema.dropTableIfExists('announcements');
  await knex.schema.dropTableIfExists('reports');
  await knex.schema.dropTableIfExists('exchange_rates');
  await knex.schema.dropTableIfExists('ledger_entries');
  await knex.schema.dropTableIfExists('payment_allocations');
  await knex.schema.dropTableIfExists('payments');
  await knex.schema.dropTableIfExists('charge_lines');
  await knex.schema.dropTableIfExists('charges');
  await knex.schema.dropTableIfExists('expenses');
  await knex.schema.dropTableIfExists('billing_periods');
  await knex.schema.dropTableIfExists('expense_categories');
  await knex.schema.dropTableIfExists('funds');
}
