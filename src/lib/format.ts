import type { AssetType, CurrencyCode, GoldUnit } from '../types';
import { TROY_OZ_TO_GRAMS } from '../types';

const LOCALE_BY_CURRENCY: Record<CurrencyCode, string> = {
  EUR: 'de-DE',
  USD: 'en-US',
  CHF: 'de-CH',
  GBP: 'en-GB',
};

export function formatMoney(
  value: number | null | undefined,
  currency: CurrencyCode = 'EUR',
  options?: { compact?: boolean; showSign?: boolean; decimals?: number }
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';

  const locale = LOCALE_BY_CURRENCY[currency] || 'de-DE';
  const abs = Math.abs(value);

  if (options?.compact && abs >= 1000) {
    const formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      notation: 'compact',
      maximumFractionDigits: 1,
    });
    const formatted = formatter.format(value);
    if (options.showSign && value > 0) return `+${formatted}`;
    return formatted;
  }

  const decimals = options?.decimals ?? (abs >= 10000 ? 0 : 2);
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const formatted = formatter.format(value);
  if (options?.showSign && value > 0) return `+${formatted}`;
  return formatted;
}

export function formatCurrencyRaw(value: number | null | undefined, currency: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

export function formatPercent(
  value: number | null | undefined,
  options?: { showSign?: boolean; decimals?: number }
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const decimals = options?.decimals ?? 1;
  const sign = options?.showSign && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}%`;
}

export function formatShares(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return '0';
  if (Number.isInteger(value)) return value.toLocaleString('en-US');
  return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

export function formatGoldWeight(weight: number | undefined, unit: GoldUnit = 'g'): string {
  if (weight === undefined || !Number.isFinite(weight)) return '0 g';
  const wStr = Number.isInteger(weight)
    ? weight.toLocaleString('en-US')
    : weight.toLocaleString('en-US', { maximumFractionDigits: 3 });
  if (unit === 'oz') {
    const grams = weight * TROY_OZ_TO_GRAMS;
    return `${wStr} oz (${grams.toFixed(1)} g)`;
  }
  return `${wStr} g`;
}

export function formatDateShort(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatChartDate(dateStr: string, showYear: boolean): string {
  const d = new Date(`${dateStr.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  if (showYear) {
    return d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
  }
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTickerBadge(ticker: string | undefined): string {
  if (!ticker) return '';
  if (ticker === 'XAU_GRAM') return 'GOLD';
  if (ticker.startsWith('FUND:')) {
    return ticker.replace(/^FUND:/, '').split(':')[0];
  }
  return ticker;
}

export const ASSET_TYPE_META: Record<
  AssetType,
  { label: string; shortLabel: string; color: string; bgClass: string; textClass: string }
> = {
  etf: {
    label: 'ETF / Stock',
    shortLabel: 'ETFs',
    color: '#10b981',
    bgClass: 'bg-emerald-500/15',
    textClass: 'text-emerald-400',
  },
  fund: {
    label: 'Fonds / Mutual Fund',
    shortLabel: 'Fonds',
    color: '#a855f7',
    bgClass: 'bg-purple-500/15',
    textClass: 'text-purple-400',
  },
  gold: {
    label: 'Gold (Physical)',
    shortLabel: 'Gold',
    color: '#eab308',
    bgClass: 'bg-yellow-500/15',
    textClass: 'text-yellow-400',
  },
  insurance: {
    label: 'Insurance / Pension',
    shortLabel: 'Insurances',
    color: '#6366f1',
    bgClass: 'bg-indigo-500/15',
    textClass: 'text-indigo-400',
  },
  cash: {
    label: 'Cash / Savings',
    shortLabel: 'Cash',
    color: '#0ea5e9',
    bgClass: 'bg-sky-500/15',
    textClass: 'text-sky-400',
  },
  other: {
    label: 'Other Asset',
    shortLabel: 'Other',
    color: '#f97316',
    bgClass: 'bg-orange-500/15',
    textClass: 'text-orange-400',
  },
  liability: {
    label: 'Liability / Debt',
    shortLabel: 'Liabilities',
    color: '#f43f5e',
    bgClass: 'bg-rose-500/15',
    textClass: 'text-rose-400',
  },
};

export const CHART_PALETTE = [
  '#10b981', // emerald
  '#a855f7', // purple
  '#eab308', // gold
  '#6366f1', // indigo
  '#0ea5e9', // sky
  '#f97316', // orange
  '#ec4899', // pink
  '#14b8a6', // teal
  '#8b5cf6', // violet
  '#06b6d4', // cyan
];
