import { useEffect, useState } from 'react';
import { useLanguage } from '../../i18n/Language';
import { formatPlanPrice, readPlanReferences, type PlanReferences } from '../../services/planPriceReference';
import type { OperatingCurrency } from '../../i18n/marketMoney';
import { isDesktopRuntime } from '../../services/desktopWindows';

const localeCopy = {
  'pt-BR': { currency: 'Moeda dos preços', estimated: 'Valores estimados. A ATR Studio confirma o preço final e a moeda da cobrança antes da contratação.', pending: 'Consultando o câmbio. Por enquanto, os valores são exibidos em reais.', missing: 'Cotação indisponível. Os valores são exibidos em reais.', reference: 'Cotação de referência' },
  en: { currency: 'Price currency', estimated: 'Estimated amounts. ATR Studio confirms the final price and billing currency before you subscribe.', pending: 'Checking exchange rates. Prices are shown in Brazilian reais for now.', missing: 'Exchange rates unavailable. Prices are shown in Brazilian reais.', reference: 'Reference rate' },
  es: { currency: 'Moneda de los precios', estimated: 'Importes estimados. ATR Studio confirma el precio final y la moneda del cobro antes de la contratación.', pending: 'Consultando el tipo de cambio. Por ahora, los precios se muestran en reales brasileños.', missing: 'Cotización no disponible. Los precios se muestran en reales brasileños.', reference: 'Tipo de cambio de referencia' },
};

export function usePlanCurrencyReference(currency: OperatingCurrency, enabled: boolean) {
  const foreign = enabled && currency !== 'BRL';
  const [rates, setRates] = useState<PlanReferences>({});
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!foreign) return;
    let active = true;
    const ctrl = new AbortController();
    const id = window.setTimeout(() => ctrl.abort(), 12_000);
    setLoading(true);
    setRates({});
    const path = isDesktopRuntime() ? 'https://adegapro.vercel.app/api/exchange-rates' : '/api/exchange-rates';
    fetch(path, { signal: ctrl.signal, credentials: 'omit', headers: { Accept: 'application/json' } })
      .then(async res => {
        if (!res.ok) return;
        const next = readPlanReferences(await res.json());
        if (active && !ctrl.signal.aborted) setRates(next);
      })
      .catch(() => { /* Preserve the real-price fallback. */ })
      .finally(() => { if (active) setLoading(false); window.clearTimeout(id); });
    return () => { active = false; ctrl.abort(); window.clearTimeout(id); };
  }, [foreign]);
  return { rates, loading, price: (brl: number) => formatPlanPrice(brl, currency, rates) };
}

export function PlanCurrencyReference({ currency, rates, loading }:
  { currency: OperatingCurrency; rates: PlanReferences; loading: boolean }) {
  const { language } = useLanguage();
  if (currency === 'BRL') return null;
  const s = localeCopy[language];
  const ref = rates[currency];
  if (!ref) return <p role="status" className="text-xs text-amber-200">{loading ? s.pending : s.missing}</p>;
  const date = ref.daily ? new Date(ref.dated + 'T00:00:00Z') : new Date(ref.dated);
  const when = new Intl.DateTimeFormat(language, ref.daily
    ? { dateStyle: 'short', timeZone: 'UTC' }
    : { dateStyle: 'short', timeStyle: 'short' }).format(date);
  return <p role="status" className="text-xs text-neutral-300">
    {s.estimated}{' '}{s.reference}: <time dateTime={ref.dated}>{when}</time>.
  </p>;
}

export function planCurrencyLabel(language: keyof typeof localeCopy) { return localeCopy[language].currency; }
