import { niceAmount, presetsFor } from "@/components/giftnify/currency/CurrencyPicker";

/** Any ISO currency code (the website offers every currency; see /api/v1/content). */
export type CurrencyCode = string;

export interface Currency {
  code: CurrencyCode;
  symbol: string;
  name: string;
  decimals: number;
  presets: number[];
  /** Units of this currency per 1 USD (refreshed daily on the website). Confirmed server-side before payment. */
  perUsd: number;
}

const make = (code: string, symbol: string, name: string, decimals: number, perUsd: number): Currency =>
  ({ code, symbol, name, decimals, perUsd, presets: presetsFor({ code, symbol, name, per_usd: perUsd, decimals }) });

/** Offline fallback until the website's list arrives. */
export const CURRENCIES: Record<string, Currency> = {
  NGN: { ...make("NGN", "₦", "Nigerian Naira", 0, 1530), presets: [1000, 5000, 10000, 20000, 50000] },
  USD: { ...make("USD", "$", "US Dollar", 2, 1), presets: [10, 25, 50, 100, 250] },
  GBP: make("GBP", "£", "British Pound", 2, 0.75),
  EUR: make("EUR", "€", "Euro", 2, 0.87),
};

/** Every currency the website sent, kept here so formatting works anywhere. */
const registry: Record<string, Currency> = { ...CURRENCIES };
export function registerCurrencies(list: Currency[]) {
  for (const c of list) registry[c.code] = c;
}
export function currencyFor(code: string): Currency {
  return registry[code] ?? make(code, code + " ", code, 2, 1);
}
export function makeCurrency(c: { code: string; symbol: string; name: string; decimals: number; per_usd: number }): Currency {
  const base = make(c.code, c.symbol, c.name, Number(c.decimals) || 0, Number(c.per_usd) || 1);
  return c.code === "NGN" || c.code === "USD" ? { ...base, presets: CURRENCIES[c.code].presets } : base;
}

export const CURRENCY_LIST = Object.values(CURRENCIES);

export function formatMoney(amount: number, code: CurrencyCode, opts: { compact?: boolean } = {}) {
  const c = currencyFor(code);
  const digits = opts.compact || Number.isInteger(amount) ? 0 : c.decimals;
  return c.symbol + amount.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function convert(amount: number, from: CurrencyCode, to: CurrencyCode) {
  return (amount / currencyFor(from).perUsd) * currencyFor(to).perUsd;
}
export { niceAmount };

export const SERVICE_FEE_RATE = 0.02;
export function serviceFee(amount: number, code: CurrencyCode) {
  const fee = amount * SERVICE_FEE_RATE;
  return currencyFor(code).decimals === 0 ? Math.round(fee) : Math.round(fee * 100) / 100;
}
