export const indicativeMarketCurrencies = ['BRL', 'EUR', 'USD', 'AOA'] as const;
export type MarketCurrency = typeof indicativeMarketCurrencies[number];
export type MarketRates = { asOf: string; source: string; sourceUrl: string; rates: Record<MarketCurrency, number> };
export const marketRatesEndpoint = 'https://saas.atrstudio.com.br/api/fx-rates';
export const loyaltyMonthlyBRL = 29.90;
export const loyaltyTotalBRL = 358.80;
export const parseMarketRates = (value: unknown, now = Date.now()): MarketRates | null => {
  if (!value || typeof value !== 'object') return null;
  const q = value as Record<string, unknown>;
  if (q.base !== 'BRL' || q.kind !== 'indicative_midpoint' || typeof q.asOf !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(q.asOf)) return null;
  const date = Date.parse(q.asOf + 'T00:00:00Z');
  if (!Number.isFinite(date) || date > now || now-date > 7*86_400_000 || new Date(date).toISOString().slice(0,10) !== q.asOf) return null;
  if (q.source !== 'Banco Central do Brasil · câmbio de fechamento' || q.sourceUrl !== 'https://www4.bcb.gov.br/Download/fechamento/' + q.asOf.replace(/-/g,'') + '.csv') return null;
  if (!q.rates || typeof q.rates !== 'object') return null;
  const input = q.rates as Record<string, unknown>;
  const rates = {} as Record<MarketCurrency, number>;
  for (const currency of indicativeMarketCurrencies) {
    const n = input[currency];
    if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0 || (currency === 'BRL' && n !== 1) || (currency !== 'BRL' && n > 1e6)) return null;
    rates[currency] = n;
  }
  return { asOf:q.asOf, source:q.source, sourceUrl:q.sourceUrl as string, rates };
};
export function marketPrice(brl: number, currency: MarketCurrency, quotes: MarketRates | null): string {
  const code = quotes ? currency : 'BRL';
  const locales: Record<MarketCurrency,string> = { BRL:'pt-BR', EUR:'pt-PT', USD:'en-US', AOA:'pt-AO' };
  const converted = brl * (quotes ? quotes.rates[code] : 1);
  return new Intl.NumberFormat(locales[code],{style:'currency',currency:code}).format(converted);
}
