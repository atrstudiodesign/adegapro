// The store's market, not the operator's language, defines transaction currency.
// International profiles are available for preview/isolated builds. The existing
// production edition is Brazil; do not infer a store's market from the browser.
export const marketMoneyProfiles = {
  BR: { locale: 'pt-BR', currency: 'BRL' },
  PT: { locale: 'pt-PT', currency: 'EUR' },
  AO: { locale: 'pt-AO', currency: 'AOA' },
} as const;

export type Market = keyof typeof marketMoneyProfiles;

const formatters = new Map<Market, Intl.NumberFormat>();

export function marketMoneyFormatter(market: Market): Intl.NumberFormat {
  const cached = formatters.get(market);
  if (cached) return cached;
  const { locale, currency } = marketMoneyProfiles[market];
  const formatter = new Intl.NumberFormat(locale, { style: 'currency', currency });
  formatters.set(market, formatter);
  return formatter;
}

export function formatMarketMoney(amount: number, market: Market): string {
  return marketMoneyFormatter(market).format(amount);
}

export const formatBrazilMoney = (amount: number) => formatMarketMoney(amount, 'BR');

export const operatingCurrencies = ['BRL', 'EUR', 'USD'] as const;
export type OperatingCurrency = typeof operatingCurrencies[number];
export function isOperatingCurrency(value: unknown): value is OperatingCurrency {
  return value === 'BRL' || value === 'EUR' || value === 'USD';
}

const usdFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', currencyDisplay: 'code' });
export function formatOperatingMoney(amount: number, currency: OperatingCurrency): string {
  if (currency === 'EUR') return formatMarketMoney(amount, 'PT');
  if (currency === 'USD') return usdFormatter.format(amount);
  return formatBrazilMoney(amount);
}
