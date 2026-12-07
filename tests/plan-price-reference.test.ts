import { expect, test } from 'bun:test';
import { formatPlanPrice, readPlanReferences, regularPlanPrices } from '../src/services/planPriceReference';

const now = Date.parse('2026-12-07T11:00:00Z');
const referenceDate = '2026-12-04';
const quotes = [
  { base: 'EUR', target: 'BRL', rate: 6, quotedAt: '2026-12-07T10:59:00Z' },
  { base: 'USD', target: 'BRL', rate: 5, quotedAt: '2026-12-07T10:59:02Z' },
  { base: 'EUR', target: 'USD', rate: 1.2, quotedAt: '2026-12-07T10:59:02Z' },
];

test('uses the inverse of BRL per unit to convert plan price, never just replacing the symbol', () => {
  const rates = readPlanReferences({ mode: 'market', quotes }, now);
  expect(formatPlanPrice(regularPlanPrices.monthly, 'BRL', rates)).toMatch(/R\$\s*149,00/);
  expect(formatPlanPrice(regularPlanPrices.monthly, 'USD', rates)).toMatch(/USD\s*29\.80/);
  expect(formatPlanPrice(regularPlanPrices.monthly, 'EUR', rates)).toMatch(/24,83\s*€/);
  expect(formatPlanPrice(regularPlanPrices.setup, 'EUR', rates)).toMatch(/165,00\s*€/);
  expect(formatPlanPrice(regularPlanPrices.installment, 'USD', rates)).toMatch(/USD\s*80\.00/);
});

test('uses the dated daily fallback without inventing a quote time or changing the BRL price', () => {
  const rates = readPlanReferences({ mode: 'daily', referenceDate, quotes }, now);
  expect(rates.EUR).toEqual({ brlPerUnit: 6, dated: referenceDate, daily: true });
  expect(formatPlanPrice(149, 'EUR', rates)).toMatch(/24,83\s*€/);
  expect(formatPlanPrice(149, 'BRL', rates)).toMatch(/R\$\s*149,00/);
});

test('falls back explicitly to BRL on invalid, expired or missing FX data', () => {
  const expired = readPlanReferences({ mode: 'daily', referenceDate: '2026-11-20', quotes }, now);
  const invalid = readPlanReferences({ mode: 'market', quotes: [{ ...quotes[0], rate: 0 }, { ...quotes[1], quotedAt: '2030-01-01' }] }, now);
  expect(expired).toEqual({});
  expect(invalid).toEqual({});
  expect(formatPlanPrice(149, 'EUR', expired)).toMatch(/R\$\s*149,00/);
  expect(formatPlanPrice(149, 'USD', invalid)).toMatch(/R\$\s*149,00/);
});
