import { AgingBucket, Decimal, roundMoney } from '@condo/shared';

export function computeDaysOverdue(dueDate: string | Date, referenceDate: Date = new Date()): number {
  const due = typeof dueDate === 'string' ? new Date(`${dueDate.slice(0, 10)}T00:00:00Z`) : dueDate;
  const refUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate(),
  );
  const dueUtc = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
  const diffDays = Math.floor((refUtc - dueUtc) / 86_400_000);
  return Math.max(0, diffDays);
}

export function classifyAgingBucket(daysOverdue: number, totalDueUsd: number): AgingBucket {
  if (totalDueUsd <= 0 || daysOverdue <= 0) return AgingBucket.CURRENT;
  if (daysOverdue <= 30) return AgingBucket.DAYS_1_30;
  if (daysOverdue <= 60) return AgingBucket.DAYS_31_60;
  if (daysOverdue <= 90) return AgingBucket.DAYS_61_90;
  return AgingBucket.DAYS_90_PLUS;
}

export function convertUsdToVes(amountUsd: string | number | Decimal, bcvRate: number): string {
  const usd = new Decimal(amountUsd || 0);
  const rate = new Decimal(bcvRate || 0);
  return roundMoney(usd.mul(rate)).toFixed(2);
}
