import { describe, expect, test } from 'bun:test';
import { marketPrice, parseMarketRates, loyaltyMonthlyBRL, loyaltyTotalBRL } from '../src/services/indicativeMarketPrice';
import { operatingCurrencies } from '../src/i18n/marketMoney';
const now=Date.parse('2026-12-27T02:00:00Z');
const fixture={base:'BRL',kind:'indicative_midpoint',asOf:'2026-12-24',source:'Banco Central do Brasil · câmbio de fechamento',sourceUrl:'https://www4.bcb.gov.br/Download/fechamento/20261224.csv',rates:{BRL:1,EUR:.16,USD:.19,AOA:150}};
describe('câmbio indicativo independente',()=>{
  test('fixture converte BRL por multiplicação',()=>{
    const result=parseMarketRates(fixture,now)!; expect(result).not.toBeNull();
    expect(marketPrice(loyaltyMonthlyBRL,'EUR',result)).toContain('4,78');
    expect(marketPrice(loyaltyMonthlyBRL,'USD',result)).toContain('5.68');
    expect(marketPrice(loyaltyTotalBRL,'USD',result)).toContain('68.17');
    expect(marketPrice(149,'AOA',result)).toMatch(/22[\s. ]350/);
  });
  test('falha fechada, fonte e data verificadas',()=>{
    for (const value of [null,{...fixture,base:'EUR'},{...fixture,kind:'manual'},{...fixture,asOf:'2026-12-30'},{...fixture,asOf:'2026-12-12'},{...fixture,sourceUrl:'https://example.com'},{...fixture,rates:{...fixture.rates,AOA:0}},{...fixture,rates:{...fixture.rates,EUR:'0.16'}},{...fixture,rates:{...fixture.rates,BRL:2}}]) expect(parseMarketRates(value,now)).toBeNull();
    expect(marketPrice(loyaltyMonthlyBRL,'AOA',null)).toContain('29,90');
    expect(marketPrice(loyaltyMonthlyBRL,'AOA',null)).toContain('R$');
    expect(operatingCurrencies).not.toContain('AOA' as never);
  });
});
