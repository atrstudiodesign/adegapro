import { formatOperatingMoney, type OperatingCurrency } from '../i18n/marketMoney';

export const regularPlanPrices = { monthly: 149, setup: 990, installment: 400, installments: 2 } as const;
type ForeignCurrency = Exclude<OperatingCurrency, 'BRL'>;
export type PlanReference = { brlPerUnit: number; dated: string; daily: boolean };
export type PlanReferences = Partial<Record<ForeignCurrency, PlanReference>>;

const maxAgeMs = 7 * 86_400_000; // Allow weekends and holidays; always show the source date.
const validFreshStamp = (stamp: string, now: number) => {
  const at = Date.parse(stamp);
  return Number.isFinite(at) && at <= now + 120_000 && now - at <= maxAgeMs;
};

export function readPlanReferences(payload: unknown, now = Date.now()): PlanReferences {
  if (!payload || typeof payload !== 'object') return {};
  const { mode, quotes, referenceDate } = payload as { mode?: unknown; quotes?: unknown; referenceDate?: unknown };
  if ((mode !== 'market' && mode !== 'daily') || !Array.isArray(quotes)) return {};
  const daily = mode === 'daily';
  if (daily && (typeof referenceDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(referenceDate)
    || !validFreshStamp(referenceDate + 'T00:00:00Z', now)
    || new Date(referenceDate + 'T00:00:00Z').toISOString().slice(0, 10) !== referenceDate)) return {};
  const result: PlanReferences = {};
  for (const row of quotes) {
    if (!row || typeof row !== 'object' || (row.base !== 'EUR' && row.base !== 'USD') || row.target !== 'BRL'
      || typeof row.rate !== 'number' || !Number.isFinite(row.rate) || row.rate <= 0) continue;
    const dated = daily ? referenceDate : row.quotedAt;
    if (typeof dated !== 'string' || (!daily && !validFreshStamp(dated, now))) continue;
    const base: ForeignCurrency = row.base;
    result[base] = { brlPerUnit: row.rate, dated, daily };
  }
  return result;
}

export function formatPlanPrice(brl: number, currency: OperatingCurrency, rates: PlanReferences): string {
  if (currency === 'BRL') return formatOperatingMoney(brl, 'BRL');
  const rate = rates[currency]?.brlPerUnit;
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) return formatOperatingMoney(brl, 'BRL');
  return formatOperatingMoney(brl / rate, currency);
}
