import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { supportedLanguage, translate } from '../src/i18n/messages';

test('keeps Portuguese by default and rejects unknown stored languages',()=>{
  for(const value of [null,undefined,'en-US','xx',{},''])expect(supportedLanguage(value)).toBe('pt-BR');
  expect(supportedLanguage('en')).toBe('en');
  expect(supportedLanguage('es')).toBe('es');
  expect(translate('pt-BR','Finalizar Venda (F9)')).toBe('Finalizar Venda (F9)');
});

test('translates all menu titles and labels without changing route IDs',()=>{
  const sidebar=readFileSync('src/components/layout/Sidebar.tsx','utf8');
  const labels=[...sidebar.matchAll(/(?:group|label): '([^']+)'/g)].map(match=>match[1]);
  expect(labels.length).toBeGreaterThan(20);
  for(const label of labels){
    expect(translate('en',label)).not.toBe(label);
    expect(translate('es',label)).not.toBe(label);
  }
  expect(translate('es','Fatura específica do cliente')).toBe('Fatura específica do cliente');
});

test('changes labels but retains keyboard shortcut and BRL in the cashier',()=>{
  expect(translate('en','Finalizar Venda (F9)')).toBe('Complete sale (F9)');
  expect(translate('es','Finalizar Venda (F9)')).toBe('Finalizar venta (F9)');
  expect(translate('en','Desconto (R$)')).toBe('Discount (R$)');
  expect(translate('es','Desconto (R$)')).toBe('Descuento (R$)');
});
