import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Layers,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  AssetPerformanceSummary,
  ChangeRange,
  CurrencyCode,
  NetWorthChangeSummary,
  TimeRange,
} from '../types';
import { formatMoney, formatPercent } from '../lib/format';

interface KpiCardsProps {
  summaries: AssetPerformanceSummary[];
  changeSummary: NetWorthChangeSummary;
  changeRange: ChangeRange;
  currency: CurrencyCode;
  range: TimeRange;
  theme: 'dark' | 'light';
  onChangeRange: (next: ChangeRange) => void;
  onSelectAsset: (assetId: string) => void;
}

const CHANGE_RANGE_OPTIONS: { value: ChangeRange; shortLabel: string; label: string }[] = [
  { value: '1D', shortLabel: '1D', label: 'Last Day' },
  { value: '3D', shortLabel: '3D', label: 'Last 3 Days' },
  { value: '1W', shortLabel: '1W', label: 'Last Week' },
  { value: '1M', shortLabel: '1M', label: 'Last Month' },
  { value: '1Y', shortLabel: '1Y', label: 'Last Year' },
  { value: 'ALL', shortLabel: 'ALL', label: 'All Time' },
];

const CHANGE_RANGE_LABELS: Record<ChangeRange, string> = {
  '1D': 'Last Day',
  '3D': 'Last 3 Days',
  '1W': 'Last Week',
  '1M': 'Last Month',
  '1Y': 'Last Year',
  ALL: 'All Time',
};

export function KpiCards({
  summaries,
  changeSummary,
  changeRange,
  currency,
  range,
  theme,
  onChangeRange,
  onSelectAsset,
}: KpiCardsProps) {
  const isDark = theme === 'dark';
  const cardClass = isDark
    ? 'border-slate-800/80 bg-slate-900/70 hover:border-slate-700/80'
    : 'border-slate-200 bg-white hover:border-slate-300 shadow-xs';

  const totalAssets = summaries
    .filter((s) => s.asset.type !== 'liability')
    .reduce((acc, s) => acc + s.displayValue, 0);
  const totalLiabilities = summaries
    .filter((s) => s.asset.type === 'liability')
    .reduce((acc, s) => acc + s.displayValue, 0);
  const netWorth = totalAssets - totalLiabilities;

  // Net worth change over selected KPI change timeframe
  const periodAbs = changeSummary.absChange;
  const periodPct = changeSummary.pctChange;
  const startTotal = changeSummary.startTotal;
  const isShortChangeRange = changeRange === '1D' || changeRange === '3D' || changeRange === '1W';
  const pctDecimals = isShortChangeRange || (periodPct !== null && Math.abs(periodPct) < 10) ? 2 : 1;
  const absDecimals = periodAbs !== null && Math.abs(periodAbs) < 100 ? 2 : 0;

  // Best performer in period (among non-liabilities with valid periodChangePct)
  const ranked = summaries
    .filter((s) => s.asset.type !== 'liability' && s.periodChangePct !== null)
    .sort((a, b) => (b.periodChangePct ?? -Infinity) - (a.periodChangePct ?? -Infinity));
  const best = ranked[0] || null;

  // Market-tracked (ETFs, Fonds, Gold) vs Insurances split + overdue reminder count
  const marketTotal = summaries
    .filter((s) => s.asset.type === 'etf' || s.asset.type === 'fund' || s.asset.type === 'gold')
    .reduce((acc, s) => acc + s.displayValue, 0);
  const etfTotal = summaries
    .filter((s) => s.asset.type === 'etf')
    .reduce((acc, s) => acc + s.displayValue, 0);
  const fundTotal = summaries
    .filter((s) => s.asset.type === 'fund')
    .reduce((acc, s) => acc + s.displayValue, 0);
  const goldTotal = summaries
    .filter((s) => s.asset.type === 'gold')
    .reduce((acc, s) => acc + s.displayValue, 0);
  const insTotal = summaries
    .filter((s) => s.asset.type === 'insurance')
    .reduce((acc, s) => acc + s.displayValue, 0);
  const marketPct = totalAssets > 0 ? (marketTotal / totalAssets) * 100 : 0;
  const etfPct = totalAssets > 0 ? (etfTotal / totalAssets) * 100 : 0;
  const fundPct = totalAssets > 0 ? (fundTotal / totalAssets) * 100 : 0;
  const goldPct = totalAssets > 0 ? (goldTotal / totalAssets) * 100 : 0;
  const insPct = totalAssets > 0 ? (insTotal / totalAssets) * 100 : 0;

  const dueUpdates = summaries.filter(
    (s) => s.updateStatus === 'overdue' || s.updateStatus === 'due_soon'
  );

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {/* 1. Total Net Worth */}
      <div className={`rounded-2xl border p-5 transition ${cardClass}`}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-400">Total Net Worth</span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            <Wallet className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-3 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">
          {formatMoney(netWorth, currency, { decimals: 0 })}
        </div>
        <div className="mt-2 flex items-center gap-2 text-xs text-slate-400">
          <span>{summaries.length} positions</span>
          {totalLiabilities > 0 && (
            <>
              <span>•</span>
              <span className="text-rose-400">
                −{formatMoney(totalLiabilities, currency, { compact: true })} debt
              </span>
            </>
          )}
        </div>
      </div>

      {/* 2. Period Performance */}
      <div className={`rounded-2xl border p-5 transition ${cardClass}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-400">
            Change ({CHANGE_RANGE_LABELS[changeRange]})
          </span>
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
              (periodAbs ?? 0) >= 0
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-rose-500/15 text-rose-400'
            }`}
          >
            {(periodAbs ?? 0) >= 0 ? (
              <TrendingUp className="h-4 w-4" />
            ) : (
              <TrendingDown className="h-4 w-4" />
            )}
          </div>
        </div>
        <div
          className={`mt-3 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl ${
            periodAbs === null
              ? ''
              : periodAbs >= 0
                ? 'text-emerald-400'
                : 'text-rose-400'
          }`}
        >
          {periodAbs !== null
            ? formatMoney(periodAbs, currency, { showSign: true, decimals: absDecimals })
            : '—'}
        </div>
        <div className="mt-2 flex items-center gap-2 text-xs">
          {periodPct !== null ? (
            <span
              className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold tabular-nums ${
                periodPct >= 0
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              {periodPct >= 0 ? (
                <ArrowUpRight className="h-3.5 w-3.5" />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5" />
              )}
              {formatPercent(periodPct, { showSign: true, decimals: pctDecimals })}
            </span>
          ) : (
            <span className="text-slate-500">Add historical values to track</span>
          )}
          {startTotal !== null && (
            <span className="truncate text-slate-500">
              from {formatMoney(startTotal, currency, { compact: true })}
            </span>
          )}
        </div>
        <div
          className={`mt-3 grid grid-cols-6 gap-0.5 rounded-lg border p-0.5 text-[11px] ${
            isDark ? 'border-slate-800 bg-slate-950/90' : 'border-slate-200 bg-slate-100'
          }`}
          role="group"
          aria-label="Net worth change timeframe"
        >
          {CHANGE_RANGE_OPTIONS.map((opt) => {
            const active = changeRange === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                title={opt.label}
                aria-pressed={active}
                onClick={() => onChangeRange(opt.value)}
                className={`rounded-md py-1 text-center font-semibold transition ${
                  active
                    ? 'bg-emerald-500 text-slate-950'
                    : isDark
                      ? 'text-slate-400 hover:text-slate-100'
                      : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {opt.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Best Performer */}
      <button
        type="button"
        disabled={!best}
        onClick={() => best && onSelectAsset(best.asset.id)}
        className={`rounded-2xl border p-5 text-left transition disabled:cursor-default ${cardClass}`}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-400">
            Top Performer ({range})
          </span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
            <Award className="h-4 w-4" />
          </div>
        </div>
        {best ? (
          <>
            <div className="mt-3 truncate text-lg font-bold tracking-tight" title={best.asset.name}>
              {best.asset.type === 'etf' && best.asset.ticker ? best.asset.ticker : best.asset.name}
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold tabular-nums ${
                  (best.periodChangePct ?? 0) >= 0
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-rose-500/15 text-rose-400'
                }`}
              >
                {formatPercent(best.periodChangePct, { showSign: true })}
              </span>
              {best.periodChangeAbs !== null && (
                <span className="truncate text-slate-400 tabular-nums">
                  {formatMoney(best.periodChangeAbs, currency, { showSign: true, decimals: 0 })}
                </span>
              )}
              {best.isLastStatementPeriod && best.periodBasisLabel && (
                <span className="truncate text-[10px] text-indigo-400">
                  • {best.periodBasisLabel}
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="mt-3 text-sm text-slate-500">Waiting for market or valuation history</div>
        )}
      </button>

      {/* 4. Mix & Annual Update Status */}
      <div className={`rounded-2xl border p-5 transition ${cardClass}`}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-400">Live Assets vs Insurances</span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
            <Layers className="h-4 w-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-3 tabular-nums">
          <div>
            <span className="text-xl font-bold text-emerald-400">{marketPct.toFixed(0)}%</span>
            <span className="ml-1 text-xs text-slate-400">Market</span>
          </div>
          <span className="text-slate-600">/</span>
          <div>
            <span className="text-xl font-bold text-indigo-400">{insPct.toFixed(0)}%</span>
            <span className="ml-1 text-xs text-slate-400">Insurances</span>
          </div>
        </div>
        <div className="mt-2.5">
          {dueUpdates.length > 0 ? (
            <div className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-400">
              <AlertCircle className="h-3 w-3 shrink-0" />
              {dueUpdates.length} annual {dueUpdates.length === 1 ? 'update' : 'updates'} due
            </div>
          ) : (
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/80">
              <div className="flex h-full w-full">
                <div style={{ width: `${etfPct}%` }} className="bg-emerald-500" />
                <div style={{ width: `${fundPct}%` }} className="bg-purple-500" />
                <div style={{ width: `${goldPct}%` }} className="bg-yellow-500" />
                <div style={{ width: `${insPct}%` }} className="bg-indigo-500" />
                <div
                  style={{ width: `${Math.max(0, 100 - etfPct - fundPct - goldPct - insPct)}%` }}
                  className="bg-sky-500"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
