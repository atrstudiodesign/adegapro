import { expect, test } from 'bun:test';
import { ACTIVATION_END, ACTIVATION_START, ACTIVATION_WHATSAPP, isActivationOpen } from '../src/components/auth/activationOffer';

test('takes requests only during the campaign day in Brasilia', () => {
  expect(new Date(ACTIVATION_START).toISOString()).toBe('2026-12-11T03:00:00.000Z');
  expect(new Date(ACTIVATION_END).toISOString()).toBe('2026-12-12T03:00:00.000Z');
  expect(isActivationOpen(ACTIVATION_START - 1)).toBe(false);
  expect(isActivationOpen(ACTIVATION_START)).toBe(true);
  expect(isActivationOpen(ACTIVATION_END - 1)).toBe(true);
  expect(isActivationOpen(ACTIVATION_END)).toBe(false);
});
test('contact link opens the official commercial number without a checkout', () => {
  const url = new URL(ACTIVATION_WHATSAPP);
  expect(url.hostname).toBe('wa.me');
  expect(url.pathname).toBe('/5511939026928');
  expect(url.searchParams.get('text')).toContain('Adega Pro');
});
