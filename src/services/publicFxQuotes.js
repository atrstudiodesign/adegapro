// Pure parsing logic shared by the feed endpoint and its public browser fallback.
export const pairs = [
  ['USD', 'BRL'], ['EUR', 'BRL'], ['EUR', 'USD'], ['GBP', 'BRL'], ['JPY', 'BRL'],
  ['CHF', 'BRL'], ['CAD', 'BRL'], ['AUD', 'BRL'], ['CNY', 'BRL'],
];
export const marketUrl = 'https://economia.awesomeapi.com.br/json/last/' + pairs.map(p => p.join('-')).join(',');
export const sourceUrl = 'https://docs.awesomeapi.com.br/api-de-moedas';
export const number = (x) => (typeof x === 'number' || (typeof x === 'string' && x.trim())) ? Number(x) : NaN;
export const positive = (x) => Number.isFinite(x) && x > 0;

export function readMarketQuotes(data, now = Date.now()) {
  return pairs.flatMap(([base, target]) => {
    const row = data?.[base + target];
    const rate = number(row?.ask);
    const variation = number(row?.pctChange);
    const timestamp = number(row?.timestamp) * 1000;
    if (row?.code !== base || row?.codein !== target || !positive(rate)
      || !positive(timestamp) || timestamp > now + 2 * 60_000) return [];
    return [{ base, target, rate, variation: Number.isFinite(variation) ? variation : null,
      quotedAt: new Date(timestamp).toISOString() }];
  });
}
