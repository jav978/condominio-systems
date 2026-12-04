import { BadRequest } from '@feathersjs/errors';
import { roundMoney } from '@condo/shared';
import type { CondoHookContext } from '../types.js';

function assertValidAmount(raw: unknown, fieldLabel: string, allowNegative = false) {
  if (raw === undefined || raw === null || raw === '') {
    throw new BadRequest(`${fieldLabel} es obligatorio.`);
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    throw new BadRequest(`${fieldLabel} debe ser un número válido.`);
  }
  if (!allowNegative && num <= 0) {
    throw new BadRequest(`${fieldLabel} debe ser mayor a 0.`);
  }
  if (allowNegative && num === 0) {
    throw new BadRequest(`${fieldLabel} no puede ser 0.`);
  }
  roundMoney(String(raw));
}

export function validateExpenseInput(context: CondoHookContext) {
  const data = context.data as Record<string, any>;
  if (!data) return context;

  const desc = String(data.description ?? '').trim();
  if (desc.length < 3) {
    throw new BadRequest('La descripción del gasto debe tener al menos 3 caracteres.');
  }
  data.description = desc;

  const allowNegative = Boolean(data.is_credit) || data.distribution === 'CREDIT';
  assertValidAmount(data.total, 'El monto total del gasto', allowNegative);
  delete data.is_credit;
  if (data.distribution === 'CREDIT') {
    data.distribution = 'ALIQUOT';
  }

  if (data.issue_date && data.due_date && new Date(data.due_date) < new Date(data.issue_date)) {
    throw new BadRequest('La fecha de vencimiento no puede ser anterior a la fecha de emisión.');
  }
  return context;
}

export function validateBillingPeriodInput(context: CondoHookContext) {
  const data = context.data as Record<string, any>;
  if (!data) return context;

  const label = String(data.label ?? '').trim();
  if (label.length < 3) {
    throw new BadRequest('La etiqueta del período debe tener al menos 3 caracteres.');
  }
  const year = Number(data.year);
  const month = Number(data.month);
  if (!Number.isInteger(year) || year < 2020 || year > 2100) {
    throw new BadRequest('El año del período debe estar entre 2020 y 2100.');
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new BadRequest('El mes del período debe estar entre 1 y 12.');
  }
  const reserve = Number(data.reserve_pct ?? 0);
  if (Number.isNaN(reserve) || reserve < 0 || reserve > 50) {
    throw new BadRequest('El porcentaje de fondo de reserva debe estar entre 0 % y 50 %.');
  }
  if (data.issue_date && data.due_date && new Date(data.due_date) < new Date(data.issue_date)) {
    throw new BadRequest('La fecha de vencimiento del período no puede ser anterior a la emisión.');
  }
  return context;
}

export function validateAnnouncementInput(context: CondoHookContext) {
  const data = context.data as Record<string, any>;
  if (!data) return context;

  if (String(data.title ?? '').trim().length < 3) {
    throw new BadRequest('El título del aviso debe tener al menos 3 caracteres.');
  }
  if (String(data.body ?? '').trim().length < 5) {
    throw new BadRequest('El contenido del aviso debe tener al menos 5 caracteres.');
  }
  return context;
}
