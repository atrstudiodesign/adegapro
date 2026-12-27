import { useEffect, useState } from 'react';
import { indicativeMarketCurrencies, marketRatesEndpoint, parseMarketRates, marketPrice, loyaltyMonthlyBRL, loyaltyTotalBRL, type MarketCurrency, type MarketRates } from '../../services/indicativeMarketPrice';
import { regularPlanPrices } from '../../services/planPriceReference';

const labels: Record<MarketCurrency,string> = { BRL:'Real brasileiro', EUR:'Euro', USD:'Dólar americano', AOA:'Kwanza angolano' };

// Presentation-only selection. Never writes checkout, tenant, operating currency or registration.
export function IndicativeMarketPrices({ promotionAvailable = true }: { promotionAvailable?: boolean }) {
  const [currency, setCurrency] = useState<MarketCurrency>('BRL');
  const [quotes, setQuotes] = useState<MarketRates | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setQuotes(null);
    if (currency === 'BRL') { setLoading(false); return; }
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    const timer = window.setTimeout(() => controller.abort(), 10_000);
    fetch(marketRatesEndpoint,{signal:controller.signal,credentials:'omit',headers:{Accept:'application/json'},cache:'no-store'})
      .then(async response => response.ok ? parseMarketRates(await response.json()) : null)
      .then(result => { if (active) setQuotes(result); })
      .catch(() => { if (active) setQuotes(null); })
      .finally(() => { if (active) setLoading(false); window.clearTimeout(timer); });
    return () => { active=false; controller.abort(); window.clearTimeout(timer); };
  }, [currency]);
  const price = (value:number) => marketPrice(value,currency,quotes);
  return <section className="mt-8 rounded-2xl border border-neutral-700 bg-neutral-900/60 p-5 sm:p-6 space-y-4" aria-label="Referência internacional de preços">
    <div className="flex flex-wrap gap-3 items-center justify-between">
      <h3 className="text-lg font-black">Referência internacional de preços</h3>
      <label className="flex flex-wrap items-center gap-2 text-sm text-neutral-200">Moeda de referência
        <select value={currency} onChange={event => {const next=event.target.value as MarketCurrency; if(indicativeMarketCurrencies.includes(next)){setQuotes(null);setCurrency(next);}}} className="min-h-11 rounded-xl border border-neutral-700 bg-neutral-950 px-3">
          {indicativeMarketCurrencies.map(code=><option key={code} value={code}>{code} · {labels[code]}</option>)}
        </select>
      </label>
    </div>
    <div className="grid sm:grid-cols-2 gap-3">
      {promotionAvailable && <div className="rounded-xl border border-amber-500/30 p-4"><p className="text-sm text-amber-200">Oferta · fidelidade de 12 meses</p><p className="text-2xl font-black">{price(loyaltyMonthlyBRL)}<span className="text-sm">/mês</span></p><p className="text-sm text-neutral-300">12 mensalidades: {price(loyaltyTotalBRL)} no total</p><p className="text-xs text-neutral-400 mt-2">Base contratual: R$ 29,90/mês, total R$ 358,80.</p></div>}
      <div className="rounded-xl border border-neutral-700 p-4"><p className="text-sm text-neutral-300">Plano regular</p><p className="text-2xl font-black">{price(regularPlanPrices.monthly)}<span className="text-sm">/mês</span></p><p className="text-xs text-neutral-400 mt-2">Base: R$ 149/mês.</p></div>
    </div>
    <p className="text-sm text-neutral-300" role="status">{currency==='BRL' ? 'Preços em reais.' : quotes ? <>Estimativa indicativa, referência de <time dateTime={quotes.asOf}>{quotes.asOf.split('-').reverse().join('/')}</time>. Fonte: <a href={quotes.sourceUrl} target="_blank" rel="noreferrer" className="underline underline-offset-4">{quotes.source}</a>.</> : loading ? 'Consultando câmbio; exibindo apenas reais.' : 'Cotação indisponível; exibindo apenas reais.'} Não define moeda, forma de pagamento ou valor final de cobrança internacional. A contratação depende de confirmação comercial.</p>
  </section>;
}
