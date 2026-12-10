export type CurrencyCode = 'EUR' | 'USD' | 'CHF' | 'GBP';

export type AssetType = 'etf' | 'fund' | 'gold' | 'insurance' | 'cash' | 'other' | 'liability';

export type AssetGroupIcon = 'shield' | 'folder' | 'briefcase' | 'layers';

export interface AssetGroup {
  id: string;
  name: string;
  subtitle?: string;
  icon?: AssetGroupIcon;
  color?: string;
  notes?: string;
  createdAt: string;
}

export type GoldUnit = 'g' | 'oz';

export type TimeRange = '1M' | '3M' | '6M' | 'YTD' | '1Y' | '3Y' | '5Y' | 'ALL';

export type ChangeRange = '1D' | '3D' | '1W' | '1M' | '1Y' | 'ALL';

export interface NetWorthChangeSummary {
  range: ChangeRange;
  startTotal: number | null;
  endTotal: number | null;
  absChange: number | null;
  pctChange: number | null;
  startDate: string | null;
}

export const GOLD_SYMBOL = 'XAU_GRAM';
export const TROY_OZ_TO_GRAMS = 31.1034768;

export interface ValuationEntry {
  id: string;
  date: string; // YYYY-MM-DD
  value: number; // Always in portfolio base currency
  contributed?: number; // Optional cumulative premiums / deposits paid
  note?: string;
}

export type ShareEventType = 'dividend' | 'buy' | 'sell' | 'snapshot';

export interface ShareSnapshot {
  id: string;
  date: string; // YYYY-MM-DD
  shares: number; // Total shares held after this event
  deltaShares?: number; // Signed change in shares (+ for dividend/buy, - for sell)
  eventType?: ShareEventType;
  cashAmount?: number; // Optional EUR/base amount (dividend payout, buy cost, or sell proceeds)
  note?: string;
}

export interface Asset {
  id: string;
  type: AssetType;
  name: string;
  groupId?: string;
  notes?: string;
  color?: string;
  createdAt: string;

  // Market-tracked fields (ETF / Fund / Gold)
  ticker?: string;
  isin?: string;
  shares?: number;
  totalInvested?: number; // Optional cost basis in base currency
  shareHistory?: ShareSnapshot[];

  // Gold-specific fields
  goldWeight?: number; // Weight in goldUnit ('g' or 'oz')
  goldUnit?: GoldUnit;

  // Manual / Insurance / Cash / Liability fields
  provider?: string;
  policyNumber?: string;
  updateIntervalMonths?: number; // Default 12 for insurances
  valuations?: ValuationEntry[];
}

export interface PortfolioSettings {
  currency: CurrencyCode;
  defaultRange: TimeRange;
  changeRange?: ChangeRange;
  interpolationMode: 'linear' | 'step';
  theme: 'dark' | 'light';
}

export interface Portfolio {
  version: number;
  updatedAt: string;
  isDemo?: boolean;
  settings: PortfolioSettings;
  groups?: AssetGroup[];
  assets: Asset[];
}

export interface PricePoint {
  date: string; // YYYY-MM-DD
  close: number;
}

export interface MarketQuote {
  symbol: string;
  name: string;
  shortName: string;
  exchange: string;
  currency: string;
  price: number | null;
  previousClose: number | null;
  regularMarketTime: string | null;
  fetchedAt: string;
  stale?: boolean;
  error?: string | null;
  history: PricePoint[];
}

export interface FxSeries {
  pair: string;
  from: string;
  to: string;
  rate: number;
  fetchedAt: string;
  stale?: boolean;
  history: PricePoint[];
}

export interface MarketDataState {
  baseCurrency: CurrencyCode;
  quotes: Record<string, MarketQuote>;
  fx: Record<string, FxSeries>;
  errors: Record<string, string>;
  syncedAt: string | null;
}

export interface SecuritySearchResult {
  symbol: string;
  name: string;
  shortName: string;
  exchange: string;
  exchangeCode: string;
  quoteType: string;
  isin?: string;
  sector?: string;
}

export interface AssetPerformanceSummary {
  asset: Asset;
  currentValue: number; // Signed for net worth (negative for liability)
  displayValue: number; // Always positive magnitude for display
  weightPct: number;
  nativePrice?: number | null;
  nativeCurrency?: string;
  baseUnitPrice?: number | null;
  dayChangePct?: number | null;
  periodStartValue: number | null;
  periodChangeAbs: number | null;
  periodChangePct: number | null;
  periodStartDate: string | null;
  periodEndDate?: string | null;
  periodBasisLabel?: string | null;
  isLastStatementPeriod?: boolean;
  totalGainAbs: number | null;
  totalGainPct: number | null;
  annualizedReturnPct: number | null;
  lastUpdatedDate: string | null;
  updateStatus?: 'up_to_date' | 'due_soon' | 'overdue';
  daysSinceUpdate?: number;
  hasLiveQuote?: boolean;
  quoteStale?: boolean;
  quoteError?: string | null;
}

export interface GroupPerformanceSummary {
  group: AssetGroup;
  members: AssetPerformanceSummary[];
  currentValue: number;
  displayValue: number;
  weightPct: number;
  dayChangePct: number | null;
  periodStartValue: number | null;
  periodChangeAbs: number | null;
  periodChangePct: number | null;
  totalGainAbs: number | null;
  totalGainPct: number | null;
  annualizedReturnPct: number | null;
  lastUpdatedDate: string | null;
  allLive: boolean;
  hasOverdue: boolean;
  hasDueSoon: boolean;
}

export interface NetWorthPoint {
  date: string;
  label: string;
  total: number;
  etf: number;
  fund: number;
  gold: number;
  insurance: number;
  cash: number;
  other: number;
  liability: number;
}

export interface ComparisonPoint {
  date: string;
  label: string;
  [assetId: string]: string | number | null;
}
