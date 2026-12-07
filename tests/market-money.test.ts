import { expect, test } from 'bun:test';
import { formatBrazilMoney, formatMarketMoney, marketMoneyFormatter, marketMoneyProfiles } from '../src/i18n/marketMoney';
import { translate } from '../src/i18n/messages';

test('each market fixes its currency without converting the amount', () => {
  for (const [market, currency] of [['BR', 'BRL'], ['PT', 'EUR'], ['AO', 'AOA']] as const) {
    const formatter = marketMoneyFormatter(market);
    expect(marketMoneyProfiles[market].currency).toBe(currency);
    expect(formatter.resolvedOptions().currency).toBe(currency);
    const parts = formatter.formatToParts(12.34);
    expect(parts.find(p => p.type === 'integer')?.value).toBe('12');
    expect(parts.find(p => p.type === 'fraction')?.value).toBe('34');
    expect(formatMarketMoney(12.34, market)).toBe(parts.map(p => p.value).join(''));
  }
});

test('Brazil keeps the same currency and amounts after changing screen language', () => {
  const before = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  for (const amount of [0, 12.34, -12345.67]) expect(formatBrazilMoney(amount)).toBe(before.format(amount));
  expect(translate('en', 'Valor recebido')).toBe('Amount received');
  expect(translate('es', 'Valor recebido')).toBe('Importe recibido');
});

test('core operational screens have Portuguese, English and Spanish labels', () => {
  for (const [source, en, es] of [
    ['Contar e fechar caixa', 'Count and close register', 'Contar y cerrar caja'],
    ['Salvar Produto', 'Save product', 'Guardar producto'],
    ['Contagem física', 'Physical count', 'Recuento físico'],
    ['Vendas pagas', 'Paid sales', 'Ventas pagadas'],
    ['Receitas', 'Income', 'Ingresos'],
  ]) {
    expect(translate('pt-BR', source)).toBe(source);
    expect(translate('en', source)).toBe(en);
    expect(translate('es', source)).toBe(es);
  }
});
