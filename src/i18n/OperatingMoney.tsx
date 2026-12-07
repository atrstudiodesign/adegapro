import { createContext, useContext, type ReactNode } from 'react';
import { formatOperatingMoney, type OperatingCurrency } from './marketMoney';

const OperatingMoneyContext = createContext<OperatingCurrency>('BRL');

export function OperatingMoneyProvider({currency, children}: {currency: OperatingCurrency; children: ReactNode}) {
  return <OperatingMoneyContext.Provider value={currency}>{children}</OperatingMoneyContext.Provider>;
}

export function useOperatingMoney() {
  const currency = useContext(OperatingMoneyContext);
  const currencyLabel = currency === 'BRL' ? 'R$' : currency;
  return { currency, currencyLabel, formatMoney: (value: unknown) => formatOperatingMoney(Number(value || 0), currency) };
}
