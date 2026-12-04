import type { Knex } from 'knex';

export async function seed(knex: Knex): Promise<void> {
  const condo = await knex('condominiums').where({ slug: 'torre-negrin' }).first();
  if (!condo) return;

  // 1. Fondos por defecto
  const funds = [
    { name: 'Fondo Operativo', code: 'OPER', is_default: true },
    { name: 'Fondo de Reserva', code: 'RESV', is_default: false },
    { name: 'Fondo Extraordinario', code: 'EXTR', is_default: false },
  ];
  for (const f of funds) {
    await knex('funds')
      .insert({ condominium_id: condo.id, ...f })
      .onConflict(['condominium_id', 'code'])
      .ignore();
  }

  // 2. Categorías de gasto
  const categories = [
    { name: 'Mantenimiento de Ascensores', code: 'ASC', distribution_default: 'ALIQUOT' },
    { name: 'Electricidad Áreas Comunes', code: 'ELEC', distribution_default: 'ALIQUOT' },
    { name: 'Agua y Bombas', code: 'AGUA', distribution_default: 'ALIQUOT' },
    { name: 'Vigilancia y Seguridad', code: 'SEG', distribution_default: 'ALIQUOT' },
    { name: 'Jardinería y Áreas Verdes', code: 'JARD', distribution_default: 'ALIQUOT' },
    { name: 'Limpieza y Suministros', code: 'LIMP', distribution_default: 'ALIQUOT' },
    { name: 'Honorarios de Administración', code: 'ADM', distribution_default: 'ALIQUOT' },
  ];
  for (const c of categories) {
    await knex('expense_categories')
      .insert({ condominium_id: condo.id, ...c })
      .onConflict(['condominium_id', 'code'])
      .ignore();
  }
}
