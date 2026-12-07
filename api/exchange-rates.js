const pairs = [
  ['USD', 'BRL'], ['EUR', 'BRL'], ['EUR', 'USD'], ['GBP', 'BRL'], ['JPY', 'BRL'],
  ['CHF', 'BRL'], ['CAD', 'BRL'], ['AUD', 'BRL'], ['CNY', 'BRL'],
];
const marketUrl = 'https://economia.awesomeapi.com.br/json/last/' + pairs.map(p => p.join('-')).join(',');
const dailyUrl = 'https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD,BRL,GBP,JPY,CHF,CAD,AUD,CNY';
const sourceUrl = 'https://docs.awesomeapi.com.br/api-de-moedas';
const dailySourceUrl = 'https://frankfurter.dev/v1/';
const number = (x) => (typeof x === 'number' || (typeof x === 'string' && x.trim())) ? Number(x) : NaN;
const positive = (x) => Number.isFinite(x) && x > 0;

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

export function readDailyQuotes(data, now = Date.now()) {
  const stamp = typeof data?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.date)
    ? Date.parse(data.date + 'T00:00:00Z') : NaN;
  if (data?.base !== 'EUR' || !Number.isFinite(stamp) || stamp > now
    || new Date(stamp).toISOString().slice(0, 10) !== data.date) return [];
  return pairs.flatMap(([base, target]) => {
    const from = base === 'EUR' ? 1 : number(data.rates?.[base]);
    const to = target === 'EUR' ? 1 : number(data.rates?.[target]);
    const rate = to / from;
    if (!positive(from) || !positive(to) || !positive(rate)) return [];
    return [{ base, target, rate, variation: null, quotedAt: null }];
  });
}

async function readJson(url, headers = {}) {
  const res = await fetch(url, { headers: { Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(3500) });
  if (!res.ok) throw new Error('provider_unavailable');
  return res.json();
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  // This endpoint serves only public market data, with no user or store fields.
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  try {
    const key = process.env.AWESOME_FX_API_KEY?.trim();
    const quotes = readMarketQuotes(await readJson(marketUrl, key ? { 'x-api-key': key } : {}));
    if (!quotes.some(q => q.base === 'USD' && q.target === 'BRL') || !quotes.some(q => q.base === 'EUR' && q.target === 'BRL')) {
      throw new Error('missing_core_quotes');
    }
    res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=55, stale-while-revalidate=25');
    return res.status(200).json({ mode: 'market', source: 'AwesomeAPI', sourceUrl,
      fetchedAt: new Date().toISOString(), referenceDate: null, quotes });
  } catch {
    try {
      const data = await readJson(dailyUrl);
      const quotes = readDailyQuotes(data);
      if (!quotes.some(q => q.base === 'USD' && q.target === 'BRL') || !quotes.some(q => q.base === 'EUR' && q.target === 'BRL')) {
        throw new Error('missing_reference_quotes');
      }
      res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=55, stale-while-revalidate=25');
      return res.status(200).json({ mode: 'daily', source: 'Frankfurter', sourceUrl: dailySourceUrl,
        fetchedAt: new Date().toISOString(), referenceDate: data.date, quotes });
    } catch {
      return res.status(503).json({ error: 'exchange_rates_unavailable' });
    }
  }
}
