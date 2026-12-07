import { expect, test } from 'bun:test';
import { formatOperatingMoney, isOperatingCurrency, operatingCurrencies, type OperatingCurrency } from '../src/i18n/marketMoney';

test('operational currencies are BRL, EUR and USD, independent of other market previews', () => {
  expect(operatingCurrencies).toEqual(['BRL','EUR','USD']);
  expect(operatingCurrencies.every(isOperatingCurrency)).toBeTrue();
  expect(isOperatingCurrency('AOA')).toBeFalse();
  expect(isOperatingCurrency('en')).toBeFalse();
  expect(isOperatingCurrency(null)).toBeFalse();
});

test('financial amounts use the tenant currency without conversion', () => {
  const cases: [OperatingCurrency, string, RegExp][] = [
    ['BRL','pt-BR',/R\$/],
    ['EUR','pt-PT',/€/],
    ['USD','en-US',/USD/],
  ];
  for (const [currency, locale, unit] of cases) {
    const amount=125.40;
    const expected=new Intl.NumberFormat(locale,{style:'currency',currency,currencyDisplay:currency==='USD'?'code':'symbol'}).format(amount);
    const formatted=formatOperatingMoney(amount,currency);
    expect(formatted).toBe(expected);
    expect(formatted).toMatch(unit);
    expect(formatted).toMatch(/125[.,]40/);
  }
});
