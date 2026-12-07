import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import handler, { readDailyQuotes, readMarketQuotes } from '../api/exchange-rates.js';

describe('FX quote contract', () => {
  const epoch = Date.parse('2026-12-07T11:00:00Z');
  const sample = { code: 'USD', codein: 'BRL', ask: '5.0003', pctChange: '-0.25', timestamp: String(epoch / 1000) };

  it('uses ask, percentage and the provider timestamp, without interpreting local time', () => {
    assert.deepEqual(readMarketQuotes({ USDBRL: sample }, epoch), [
      { base: 'USD', target: 'BRL', rate: 5.0003, variation: -0.25, quotedAt: '2026-12-07T11:00:00.000Z' },
    ]);
  });

  it('rejects missing, invalid, mismatched and future values, but preserves prior quotes', () => {
    for (const update of [{ ask: '' }, { ask: 0 }, { ask: -5 }, { code: 'CAD' }, { timestamp: '9999999999' }]) {
      assert.equal(readMarketQuotes({ USDBRL: { ...sample, ...update } }, epoch).length, 0);
    }
    assert.equal(readMarketQuotes({ USDBRL: sample }, epoch + 86400000).length, 1);
  });

  it('calculates fallback rates as ratios, with no invented timestamp or percentage', () => {
    const rows = readDailyQuotes({ base: 'EUR', date: '2026-12-04', rates: { BRL: 6, USD: 1.2, JPY: 150 } }, epoch);
    assert.deepEqual(rows.find(q => q.base === 'USD'), { base: 'USD', target: 'BRL', rate: 5, variation: null, quotedAt: null });
    assert.equal(rows.find(q => q.base === 'JPY').rate, 0.04);
    assert.equal(readDailyQuotes({ base: 'EUR', date: '2026-02-30', rates: { BRL: 6, USD: 1.2 } }, epoch).length, 0);
  });

  it('keeps the endpoint read-only', async () => {
    const headers = {};
    const res = { code: null, setHeader(k, v) { headers[k] = v; }, status(code) { this.code = code; return this; }, json(body) { return body; } };
    assert.deepEqual(await handler({ method: 'POST' }, res), { error: 'method_not_allowed' });
    assert.equal(res.code, 405);
    assert.equal(headers.Allow, 'GET');
  });
});
