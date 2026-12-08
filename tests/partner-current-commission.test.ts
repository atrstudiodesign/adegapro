import { expect, test } from 'bun:test';
import { calculatePartnerCommission, COMMISSION_PLANS } from '../src/components/partner/PartnerCommissionPolicy';
test('R$ 349 generates one fixed commission only on the full receipt', () => {
  expect(calculatePartnerCommission('CUSTOM349', 349)).toBe(75);
  expect(calculatePartnerCommission('CUSTOM349', 348.99)).toBe(0);
  expect(calculatePartnerCommission('CUSTOM349', 74.5)).toBe(0);
  expect(COMMISSION_PLANS.find(plan=>plan.id==='CUSTOM349')?.type).toBe('PERSONALIZADO');
});
test('existing prices and commission rules do not change', () => {
  expect(calculatePartnerCommission('CUSTOM495',495)).toBe(150);
  expect(calculatePartnerCommission('CUSTOM990',990)).toBe(250);
  expect(calculatePartnerCommission('CUSTOM800',800)).toBe(200);
  expect(calculatePartnerCommission('MONTHLY149',149)).toBe(49);
  expect(calculatePartnerCommission('MONTHLY7490',74.9)).toBe(30);
});
