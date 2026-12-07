import { useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Globe2, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../i18n/Language';
import { isDesktopRuntime } from '../../services/desktopWindows';
import { marketUrl, readMarketQuotes, sourceUrl } from '../../services/publicFxQuotes.js';

const updateMs = 60_000;
const oldQuoteMs = 15 * 60_000;
type Quote = { base: string; target: string; rate: number; variation: number | null; quotedAt: string | null };
type Snapshot = { mode: 'market' | 'daily'; source: string; sourceUrl: string; fetchedAt: string; referenceDate: string | null; quotes: Quote[] };

const words = {
  pt: { title: 'Cotações mundiais', subtitle: 'Câmbio de referência · não converte vendas, preços nem pagamentos.', loading: 'Consultando cotações…', unavailable: 'Cotações indisponíveis no momento.', refresh: 'Atualizar cotações', every: 'Consulta automática a cada minuto', at: 'Cotação', asOf: 'Referência diária de', source: 'Fonte', cached: 'Última leitura disponível. A atualização falhou.', old: 'Cotação anterior', delay: 'As cotações podem estar atrasadas ou refletir o último pregão.', buy: 'Preço de venda da moeda' },
  en: { title: 'World exchange rates', subtitle: 'Reference exchange rates · sales, prices and payments are not converted.', loading: 'Loading exchange rates…', unavailable: 'Exchange rates are temporarily unavailable.', refresh: 'Refresh exchange rates', every: 'Checks for updates every minute', at: 'Quoted', asOf: 'Daily reference for', source: 'Source', cached: 'Last available reading. The refresh failed.', old: 'Previous quote', delay: 'Rates may be delayed or reflect the last trading session.', buy: 'Ask price' },
  es: { title: 'Cotizaciones mundiales', subtitle: 'Tipos de cambio de referencia · no se convierten ventas, precios ni pagos.', loading: 'Consultando cotizaciones…', unavailable: 'Las cotizaciones no están disponibles en este momento.', refresh: 'Actualizar cotizaciones', every: 'Consulta automática cada minuto', at: 'Cotización', asOf: 'Referencia diaria del', source: 'Fuente', cached: 'Última lectura disponible. La actualización falló.', old: 'Cotización anterior', delay: 'Las cotizaciones pueden estar retrasadas o corresponder a la última sesión.', buy: 'Precio de venta de la moneda' },
};

export function ExchangeRatesFeed() {
  const { language } = useLanguage();
  const l = words[language === 'pt-BR' ? 'pt' : language];
  const [data, setData] = useState<Snapshot | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [checkedAt, setCheckedAt] = useState(0);

  useEffect(() => {
    let active = true;
    let request: AbortController | undefined;
    const load = async () => {
      request?.abort();
      const ctrl = request = new AbortController();
      setBusy(true);
      const timer = window.setTimeout(() => ctrl.abort(), 16_000);
      try {
        const path = isDesktopRuntime() ? 'https://adegapro.vercel.app/api/exchange-rates' : '/api/exchange-rates';
        const res = await fetch(path, { signal: ctrl.signal, credentials: 'omit', headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error('unavailable');
        let next: Snapshot = await res.json();
        if (!Array.isArray(next.quotes) || !next.quotes.length) throw new Error('empty');
        // Some hosting locations cannot reach the public upstream. Its documented
        // keyless endpoint also accepts ordinary browser requests without credentials.
        // Keep the identified daily fallback when the public quote cannot be read.
        if (next.mode === 'daily') {
          if (active && request === ctrl) { setData(next); setFailed(false); }
          try {
            const direct = await fetch(marketUrl, { credentials: 'omit', referrerPolicy: 'no-referrer',
              signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(6500)]) });
            if (direct.ok) {
              const quotes = readMarketQuotes(await direct.json());
              if (quotes.length >= next.quotes.length) next = { mode: 'market', source: 'AwesomeAPI',
                sourceUrl, fetchedAt: new Date().toISOString(), referenceDate: null, quotes };
            }
          } catch { /* retain the dated daily reference */ }
        }
        if (active && request === ctrl) { setData(next); setFailed(false); }
      } catch {
        if (active && request === ctrl) setFailed(true);
      } finally {
        window.clearTimeout(timer);
        if (active && request === ctrl) { setBusy(false); setCheckedAt(Date.now()); }
      }
    };
    void load();
    const interval = window.setInterval(() => { if (!document.hidden) void load(); }, updateMs);
    const onVisibility = () => { if (!document.hidden) void load(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      request?.abort();
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refresh]);

  const formatDate = (stamp: string) => new Intl.DateTimeFormat(language, {
    dateStyle: 'short', timeStyle: 'short',
  }).format(new Date(stamp));
  const formatDaily = (date: string) => new Intl.DateTimeFormat(language, {
    dateStyle: 'short', timeZone: 'UTC',
  }).format(new Date(date + 'T00:00:00Z'));

  return <section className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 sm:p-5" aria-label={l.title}>
    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 className="flex items-center gap-2 text-base font-black"><Globe2 size={18} className="text-amber-400"/>{l.title}</h2>
        <p className="mt-1 text-xs text-neutral-400">{l.subtitle}</p>
      </div>
      <button type="button" onClick={() => setRefresh(x => x + 1)} disabled={busy}
        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-neutral-700 px-3 text-xs font-bold disabled:opacity-50">
        <RefreshCw size={14} className={busy ? 'animate-spin' : ''}/>{l.refresh}
      </button>
    </div>
    {!data ? <p role="status" className="py-4 text-sm text-neutral-300">{busy ? l.loading : l.unavailable}</p> : <>
      {failed && <p role="status" className="mb-3 text-xs text-amber-300">{l.cached}</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-9">
        {data.quotes.map(q => {
          const rate = new Intl.NumberFormat(language, {
            style: 'currency', currency: q.target, currencyDisplay: 'narrowSymbol', minimumFractionDigits: 4, maximumFractionDigits: 6,
          }).format(q.rate);
          const old = q.quotedAt && checkedAt - Date.parse(q.quotedAt) > oldQuoteMs;
          const variation = q.variation === null ? null : new Intl.NumberFormat(language, {
            style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero',
          }).format(q.variation / 100);
          return <div key={q.base + q.target} className="min-w-0 rounded-xl border border-neutral-800 bg-neutral-950/70 p-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-400">{q.base}/{q.target}</p>
            <p className="mt-1 break-words text-sm font-black tabular-nums" title={data.mode === 'market' ? l.buy : undefined}>{rate}</p>
            {variation !== null && <p className={`mt-1 flex items-center gap-1 text-xs ${q.variation! > 0 ? 'text-emerald-300' : q.variation! < 0 ? 'text-rose-300' : 'text-neutral-400'}`}>
              {q.variation! > 0 ? <ArrowUpRight size={12}/> : q.variation! < 0 ? <ArrowDownRight size={12}/> : null}{variation}
            </p>}
            {q.quotedAt && <p className={`mt-1 text-[10px] ${old ? 'text-amber-300' : 'text-neutral-400'}`}>
              {old ? l.old : l.at}: <time dateTime={q.quotedAt}>{formatDate(q.quotedAt)}</time>
            </p>}
          </div>;
        })}
      </div>
      <p className="mt-3 text-[11px] text-neutral-400">
        {l.source}: <a className="text-amber-300 underline underline-offset-2" href={data.sourceUrl} target="_blank" rel="noreferrer">{data.source}</a>
        {' · '}{data.mode === 'daily' && data.referenceDate ? `${l.asOf} ${formatDaily(data.referenceDate)}.` : `${l.every}. ${l.delay}`}
      </p>
    </>}
  </section>;
}
