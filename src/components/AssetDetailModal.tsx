import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CalendarPlus, Plus, Repeat, Save, Trash2, X } from 'lucide-react';
import type {
  Asset,
  AssetGroup,
  AssetPerformanceSummary,
  CurrencyCode,
  GoldUnit,
  MarketDataState,
  ShareEventType,
  ShareSnapshot,
  TimeRange,
  ValuationEntry,
} from '../types';
import { TROY_OZ_TO_GRAMS } from '../types';
import {
  getAssetMarketSymbol,
  getFxRateAtDate,
  getGoldGrams,
  getMarketQuantityAtDate,
  getPreHistoryBaseShares,
  getRangeStartDate,
  isMarketTrackedAsset,
  recomputeShareHistory,
  sortShareHistory,
  sortValuations,
} from '../lib/analytics';
import {
  ASSET_TYPE_META,
  formatChartDate,
  formatCurrencyRaw,
  formatDateShort,
  formatMoney,
  formatPercent,
  formatShares,
  formatTickerBadge,
  todayIso,
} from '../lib/format';

interface AssetDetailModalProps {
  summary: AssetPerformanceSummary | null;
  groups: AssetGroup[];
  market: MarketDataState;
  currency: CurrencyCode;
  range: TimeRange;
  theme: 'dark' | 'light';
  onClose: () => void;
  onUpdateAsset: (updated: Asset) => void;
  onDeleteAsset: (assetId: string) => void;
}

export function AssetDetailModal({
  summary,
  groups,
  market,
  currency,
  range,
  theme,
  onClose,
  onUpdateAsset,
  onDeleteAsset,
}: AssetDetailModalProps) {
  const isDark = theme === 'dark';
  const asset = summary?.asset ?? null;

  const [name, setName] = useState(asset?.name ?? '');
  const [shares, setShares] = useState(asset?.shares !== undefined ? String(asset.shares) : '');
  const [goldWeight, setGoldWeight] = useState(
    asset?.goldWeight !== undefined ? String(asset.goldWeight) : ''
  );
  const [goldUnit, setGoldUnit] = useState<GoldUnit>(asset?.goldUnit ?? 'g');
  const [totalInvested, setTotalInvested] = useState(
    asset?.totalInvested !== undefined ? String(asset.totalInvested) : ''
  );
  const [isin, setIsin] = useState(asset?.isin ?? '');
  const [provider, setProvider] = useState(asset?.provider ?? '');
  const [policyNumber, setPolicyNumber] = useState(asset?.policyNumber ?? '');
  const [groupId, setGroupId] = useState(asset?.groupId ?? '');
  const [notes, setNotes] = useState(asset?.notes ?? '');

  // New valuation entry inline form
  const [newValDate, setNewValDate] = useState(todayIso());
  const [newValAmount, setNewValAmount] = useState('');
  const [newValContrib, setNewValContrib] = useState('');
  const [newValNote, setNewValNote] = useState('');

  // Share / dividend reinvestment inline form (ETFs & Funds)
  const [shareEventType, setShareEventType] = useState<'dividend' | 'buy' | 'sell'>('dividend');
  const [shareInputMode, setShareInputMode] = useState<'delta' | 'total'>('delta');
  const [newShareDate, setNewShareDate] = useState(todayIso());
  const [newShareQty, setNewShareQty] = useState('');
  const [newShareCash, setNewShareCash] = useState('');
  const [newShareNote, setNewShareNote] = useState('');

  const [confirmDelete, setConfirmDelete] = useState(false);

  // Build individual asset chart data
  const chartData = useMemo(() => {
    if (!asset) return [];
    if (isMarketTrackedAsset(asset)) {
      const symbol = getAssetMarketSymbol(asset);
      const quote = market.quotes[symbol];
      if (!quote?.history?.length) return [];
      const dummyPortfolio = {
        version: 1,
        updatedAt: '',
        settings: { currency, defaultRange: range, interpolationMode: 'linear' as const, theme },
        assets: [asset],
      };
      const startDate = getRangeStartDate(range, dummyPortfolio, market);
      const filtered = quote.history.filter((p) => p.date >= startDate);
      const list = filtered.length >= 2 ? filtered : quote.history;
      const showYear = list.length > 260;
      const step = Math.max(1, Math.floor(list.length / 140));
      const sampled = list.filter((_, idx) => idx % step === 0 || idx === list.length - 1);
      return sampled.map((pt) => {
        const fx = getFxRateAtDate(quote.currency, currency, pt.date, market.fx);
        const unitBase = pt.close * fx;
        const qtyAtDate =
          asset.type === 'gold' ? getGoldGrams(asset) : getMarketQuantityAtDate(asset, pt.date);
        return {
          date: pt.date,
          label: formatChartDate(pt.date, showYear),
          value: Number((unitBase * qtyAtDate).toFixed(2)),
          unitPrice: Number(unitBase.toFixed(2)),
          sharesAtDate: asset.type === 'gold' ? undefined : qtyAtDate,
        };
      });
    }

    const sorted = sortValuations(asset.valuations);
    return sorted.map((v) => ({
      date: v.date,
      label: formatChartDate(v.date, true),
      value: v.value,
      contributed: v.contributed,
    }));
  }, [asset, market, currency, range, theme]);

  if (!asset || !summary) return null;

  const meta = ASSET_TYPE_META[asset.type];
  const accent = asset.color || meta.color;
  const isLive = isMarketTrackedAsset(asset);
  const isShareTracked = asset.type === 'etf' || asset.type === 'fund';
  const badge = formatTickerBadge(asset.ticker);
  const sortedVals = sortValuations(asset.valuations);
  const sortedShareHistory = sortShareHistory(asset.shareHistory);
  const currentSharesNum = asset.shares ?? 0;
  const totalReinvestedShares = sortedShareHistory
    .filter((s) => s.eventType === 'dividend' && (s.deltaShares ?? 0) > 0)
    .reduce((sum, s) => sum + (s.deltaShares ?? 0), 0);
  const assignedGroup = groups.find((g) => g.id === asset.groupId) || null;

  const handleSaveDetails = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: Asset = {
      ...asset,
      name: name.trim() || asset.name,
      groupId: groupId || undefined,
      notes: notes.trim() || undefined,
    };

    if (asset.type === 'gold') {
      const parsedWeight = Number(goldWeight.replace(',', '.'));
      if (Number.isFinite(parsedWeight) && parsedWeight >= 0) {
        updated.goldWeight = parsedWeight;
        updated.goldUnit = goldUnit;
      }
      const parsedInv = totalInvested.trim() ? Number(totalInvested.replace(',', '.')) : undefined;
      updated.totalInvested =
        parsedInv !== undefined && Number.isFinite(parsedInv) && parsedInv > 0
          ? parsedInv
          : undefined;
    } else if (asset.type === 'etf' || asset.type === 'fund') {
      const parsedShares = Number(shares.replace(',', '.'));
      if (Number.isFinite(parsedShares) && parsedShares >= 0) {
        updated.shares = parsedShares;
        if (asset.shareHistory && asset.shareHistory.length > 0 && parsedShares !== (asset.shares ?? 0)) {
          const baseShares = getPreHistoryBaseShares(asset.shareHistory, asset.shares ?? 0);
          const manualEntry: ShareSnapshot = {
            id: `sh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            date: todayIso(),
            shares: parsedShares,
            deltaShares: Number((parsedShares - (asset.shares ?? 0)).toFixed(8)),
            eventType: 'snapshot',
            note: 'Manual share update',
          };
          const { history } = recomputeShareHistory([...asset.shareHistory, manualEntry], baseShares);
          updated.shareHistory = history;
        }
      }
      const parsedInv = totalInvested.trim() ? Number(totalInvested.replace(',', '.')) : undefined;
      updated.totalInvested =
        parsedInv !== undefined && Number.isFinite(parsedInv) && parsedInv > 0
          ? parsedInv
          : undefined;
      updated.isin = isin.trim().toUpperCase() || undefined;
    } else {
      updated.provider = provider.trim() || undefined;
      updated.policyNumber = policyNumber.trim() || undefined;
    }

    onUpdateAsset(updated);
    onClose();
  };

  const handleAddValuation = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedVal = Number(newValAmount.replace(',', '.'));
    if (!Number.isFinite(parsedVal) || parsedVal < 0 || !newValDate) return;
    const parsedContrib = newValContrib.trim() ? Number(newValContrib.replace(',', '.')) : undefined;

    const entry: ValuationEntry = {
      id: `val-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      date: newValDate,
      value: parsedVal,
      contributed:
        parsedContrib !== undefined && Number.isFinite(parsedContrib) && parsedContrib > 0
          ? parsedContrib
          : undefined,
      note: newValNote.trim() || undefined,
    };

    const nextVals = [...(asset.valuations || []), entry].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    onUpdateAsset({ ...asset, valuations: nextVals });
    setNewValAmount('');
    setNewValNote('');
  };

  const handleRemoveValuation = (valId: string) => {
    const nextVals = (asset.valuations || []).filter((v) => v.id !== valId);
    onUpdateAsset({ ...asset, valuations: nextVals });
  };

  // Preview resulting shares for the inline share event form
  const parsedShareInput = Number(newShareQty.replace(',', '.'));
  const sharePreview = (() => {
    if (!newShareQty.trim() || !Number.isFinite(parsedShareInput) || parsedShareInput < 0) {
      return null;
    }
    if (shareInputMode === 'total') {
      const delta = Number((parsedShareInput - currentSharesNum).toFixed(6));
      return { delta, nextTotal: parsedShareInput };
    }
    if (parsedShareInput === 0) return null;
    const signedDelta = shareEventType === 'sell' ? -parsedShareInput : parsedShareInput;
    const nextTotal = Math.max(0, Number((currentSharesNum + signedDelta).toFixed(6)));
    return { delta: Number((nextTotal - currentSharesNum).toFixed(6)), nextTotal };
  })();

  const handleAddShareEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShareDate || !sharePreview) return;
    if (shareInputMode === 'delta' && sharePreview.delta === 0) return;

    const parsedCash = newShareCash.trim() ? Number(newShareCash.replace(',', '.')) : undefined;
    const cashAmount =
      parsedCash !== undefined && Number.isFinite(parsedCash) && parsedCash > 0
        ? parsedCash
        : undefined;

    const baseShares =
      sortedShareHistory.length > 0
        ? getPreHistoryBaseShares(sortedShareHistory, currentSharesNum)
        : currentSharesNum;

    const entry: ShareSnapshot = {
      id: `sh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      date: newShareDate,
      shares: sharePreview.nextTotal,
      deltaShares: sharePreview.delta,
      eventType: shareEventType,
      cashAmount,
      note: newShareNote.trim() || undefined,
    };

    const { history, latestShares } = recomputeShareHistory(
      [...sortedShareHistory, entry],
      baseShares
    );

    let nextTotalInvested = asset.totalInvested;
    if (cashAmount !== undefined) {
      if (shareEventType === 'buy') {
        nextTotalInvested = Number(((asset.totalInvested ?? 0) + cashAmount).toFixed(2));
      } else if (shareEventType === 'sell' && asset.totalInvested !== undefined) {
        const reduced = Number((asset.totalInvested - cashAmount).toFixed(2));
        nextTotalInvested = reduced > 0 ? reduced : undefined;
      }
      // For 'dividend', totalInvested stays unchanged so reinvested dividends count as return!
    }

    onUpdateAsset({
      ...asset,
      shares: latestShares,
      shareHistory: history,
      totalInvested: nextTotalInvested,
    });

    setShares(String(latestShares));
    setTotalInvested(nextTotalInvested !== undefined ? String(nextTotalInvested) : '');
    setNewShareQty('');
    setNewShareCash('');
    setNewShareNote('');
  };

  const handleRemoveShareEvent = (entryId: string) => {
    const removed = sortedShareHistory.find((s) => s.id === entryId);
    const remaining = sortedShareHistory.filter((s) => s.id !== entryId);
    const baseShares = getPreHistoryBaseShares(sortedShareHistory, currentSharesNum);

    let nextShares = baseShares;
    let nextHistory: ShareSnapshot[] | undefined = undefined;
    if (remaining.length > 0) {
      const recomputed = recomputeShareHistory(remaining, baseShares);
      nextShares = recomputed.latestShares;
      nextHistory = recomputed.history;
    }

    let nextTotalInvested = asset.totalInvested;
    if (removed?.cashAmount && removed.cashAmount > 0) {
      if (removed.eventType === 'buy' && asset.totalInvested !== undefined) {
        const reverted = Number((asset.totalInvested - removed.cashAmount).toFixed(2));
        nextTotalInvested = reverted > 0 ? reverted : undefined;
      } else if (removed.eventType === 'sell') {
        nextTotalInvested = Number(((asset.totalInvested ?? 0) + removed.cashAmount).toFixed(2));
      }
    }

    onUpdateAsset({
      ...asset,
      shares: nextShares,
      shareHistory: nextHistory,
      totalInvested: nextTotalInvested,
    });

    setShares(String(nextShares));
    setTotalInvested(nextTotalInvested !== undefined ? String(nextTotalInvested) : '');
  };

  const EVENT_META: Record<
    ShareEventType,
    { label: string; badgeClass: string }
  > = {
    dividend: {
      label: 'Dividend',
      badgeClass: 'bg-emerald-500/15 text-emerald-400',
    },
    buy: {
      label: 'Buy',
      badgeClass: 'bg-sky-500/15 text-sky-400',
    },
    sell: {
      label: 'Sell',
      badgeClass: 'bg-rose-500/15 text-rose-400',
    },
    snapshot: {
      label: 'Update',
      badgeClass: 'bg-slate-500/15 text-slate-400',
    },
  };

  const inputClass = `w-full rounded-xl border px-3 py-2 text-sm outline-none transition ${
    isDark
      ? 'border-slate-700/80 bg-slate-950 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500'
      : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-emerald-500'
  }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div
        className={`max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border shadow-2xl ${
          isDark
            ? 'border-slate-800 bg-slate-900 text-slate-100'
            : 'border-slate-200 bg-white text-slate-900'
        }`}
      >
        {/* Top bar */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800/60 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${meta.bgClass} ${meta.textClass}`}
              >
                {meta.label}
              </span>
              {badge && (
                <span className={`rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-bold ${meta.textClass}`}>
                  {badge}
                </span>
              )}
              {asset.isin && asset.isin !== badge && (
                <span className="font-mono text-[11px] text-slate-400">{asset.isin}</span>
              )}
              {assignedGroup && (
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: `${assignedGroup.color || '#6366f1'}22`,
                    color: assignedGroup.color || '#6366f1',
                  }}
                >
                  {assignedGroup.name}
                </span>
              )}
            </div>
            <h3 className="mt-1.5 truncate text-lg font-bold">{asset.name}</h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div
              className={`rounded-xl border p-3.5 ${
                isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="text-[11px] text-slate-400">Current Value</div>
              <div className="mt-1 text-base font-bold tabular-nums">
                {formatMoney(summary.displayValue, currency, { decimals: 0 })}
              </div>
              {summary.nativePrice != null && (
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  {asset.type === 'gold'
                    ? `${formatCurrencyRaw(summary.nativePrice, summary.nativeCurrency || currency)}/g • ${formatCurrencyRaw(summary.nativePrice * TROY_OZ_TO_GRAMS, summary.nativeCurrency || currency)}/oz`
                    : `${formatCurrencyRaw(summary.nativePrice, summary.nativeCurrency || currency)} / unit`}
                </div>
              )}
            </div>

            <div
              className={`rounded-xl border p-3.5 ${
                isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="text-[11px] text-slate-400">
                {summary.isLastStatementPeriod && summary.periodBasisLabel
                  ? `Return (${range} • ${summary.periodBasisLabel})`
                  : `Return (${range})`}
              </div>
              <div
                className={`mt-1 text-base font-bold tabular-nums ${
                  summary.periodChangePct === null
                    ? ''
                    : summary.periodChangePct >= 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                }`}
              >
                {formatPercent(summary.periodChangePct, { showSign: true })}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                {summary.periodChangeAbs !== null
                  ? formatMoney(summary.periodChangeAbs, currency, { showSign: true, decimals: 0 })
                  : summary.periodBasisLabel || '—'}
              </div>
            </div>

            <div
              className={`rounded-xl border p-3.5 ${
                isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="text-[11px] text-slate-400">
                {asset.type === 'insurance' ? 'Vs. Premiums / First' : 'Total Gain'}
              </div>
              <div
                className={`mt-1 text-base font-bold tabular-nums ${
                  summary.totalGainPct === null
                    ? ''
                    : summary.totalGainPct >= 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                }`}
              >
                {formatPercent(summary.totalGainPct, { showSign: true })}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                {summary.totalGainAbs !== null
                  ? formatMoney(summary.totalGainAbs, currency, { showSign: true, decimals: 0 })
                  : 'Optional cost basis'}
              </div>
            </div>

            <div
              className={`rounded-xl border p-3.5 ${
                isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="text-[11px] text-slate-400">Annualized (CAGR)</div>
              <div className="mt-1 text-base font-bold tabular-nums">
                {formatPercent(summary.annualizedReturnPct, { showSign: true })}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                Weight: {summary.weightPct.toFixed(1)}%
              </div>
            </div>
          </div>

          {/* Individual Historical Chart */}
          {chartData.length >= 2 && (
            <div
              className={`rounded-xl border p-4 ${
                isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="mb-3 flex items-center justify-between text-xs">
                <span className="font-semibold">
                  {isLive ? `Position Value History (${range})` : 'Valuation History'}
                </span>
                <span className="text-slate-400">
                  {formatDateShort(chartData[0].date)} →{' '}
                  {formatDateShort(chartData[chartData.length - 1].date)}
                </span>
              </div>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="detailGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={accent} stopOpacity={0.35} />
                        <stop offset="100%" stopColor={accent} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isDark ? '#1e293b' : '#e2e8f0'}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={30}
                    />
                    <YAxis
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={58}
                      domain={['auto', 'auto']}
                      tickFormatter={(v: number) =>
                        formatMoney(v, currency, { compact: true, decimals: 0 })
                      }
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const pt = payload[0].payload;
                        return (
                          <div
                            className={`rounded-xl border px-3 py-2 text-xs shadow-xl ${
                              isDark
                                ? 'border-slate-700 bg-slate-950 text-slate-100'
                                : 'border-slate-200 bg-white text-slate-900'
                            }`}
                          >
                            <div className="font-semibold text-slate-400">
                              {formatDateShort(pt.date)}
                            </div>
                            <div className="mt-1 font-bold tabular-nums">
                              {formatMoney(pt.value, currency)}
                            </div>
                            {pt.unitPrice !== undefined && (
                              <div className="text-[11px] text-slate-400 tabular-nums">
                                {asset.type === 'gold'
                                  ? `Gold price: ${formatMoney(pt.unitPrice, currency)}/g`
                                  : `Unit price: ${formatMoney(pt.unitPrice, currency)}`}
                              </div>
                            )}
                            {pt.sharesAtDate !== undefined && sortedShareHistory.length > 0 && (
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                {formatShares(pt.sharesAtDate)}{' '}
                                {asset.type === 'fund' ? 'units' : 'shares'}
                              </div>
                            )}
                          </div>
                        );
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke={accent}
                      strokeWidth={2.2}
                      fill="url(#detailGrad)"
                      dot={!isLive ? { r: 3.5, fill: accent } : false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Share & Dividend Reinvestment Manager for ETFs & Funds */}
          {isShareTracked && (
            <div
              className={`rounded-xl border p-4 ${
                isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Repeat className="h-4 w-4 text-emerald-400" />
                  <span>
                    Shares &amp; Dividend Reinvestments
                    {sortedShareHistory.length > 0 ? ` (${sortedShareHistory.length})` : ''}
                  </span>
                </div>
                {totalReinvestedShares > 0 && (
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400 tabular-nums">
                    +{formatShares(totalReinvestedShares)} reinvested
                  </span>
                )}
              </div>

              {/* Event type selector + input mode */}
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div
                  className={`inline-flex rounded-lg border p-0.5 text-[11px] ${
                    isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setShareEventType('dividend')}
                    className={`rounded-md px-2.5 py-1 font-semibold transition ${
                      shareEventType === 'dividend'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Dividend Reinvestment
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareEventType('buy')}
                    className={`rounded-md px-2.5 py-1 font-semibold transition ${
                      shareEventType === 'buy'
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Buy / Sparplan
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareEventType('sell')}
                    className={`rounded-md px-2.5 py-1 font-semibold transition ${
                      shareEventType === 'sell'
                        ? 'bg-rose-500 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Sell
                  </button>
                </div>

                <div
                  className={`inline-flex rounded-lg border p-0.5 text-[11px] ${
                    isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setShareInputMode('delta')}
                    className={`rounded-md px-2 py-1 font-medium transition ${
                      shareInputMode === 'delta'
                        ? isDark
                          ? 'bg-slate-800 text-white'
                          : 'bg-slate-100 text-slate-900'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {shareEventType === 'sell' ? '− Shares' : '+ Shares'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareInputMode('total')}
                    className={`rounded-md px-2 py-1 font-medium transition ${
                      shareInputMode === 'total'
                        ? isDark
                          ? 'bg-slate-800 text-white'
                          : 'bg-slate-100 text-slate-900'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    New Total
                  </button>
                </div>
              </div>

              <p className="mb-3 text-[11px] text-slate-400">
                {shareEventType === 'dividend'
                  ? 'Logs reinvested dividend shares on the exact date without changing Total Invested, so returns & history include dividends.'
                  : shareEventType === 'buy'
                    ? 'Logs newly bought shares and optionally adds the purchase cost to Total Invested.'
                    : 'Logs sold shares and optionally reduces Total Invested.'}
              </p>

              <form onSubmit={handleAddShareEvent} className="space-y-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <input
                    type="date"
                    value={newShareDate}
                    onChange={(e) => setNewShareDate(e.target.value)}
                    className={`${inputClass} sm:col-span-3`}
                    required
                  />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={newShareQty}
                    onChange={(e) => setNewShareQty(e.target.value)}
                    placeholder={
                      shareInputMode === 'total'
                        ? `New total (${formatShares(currentSharesNum)})`
                        : shareEventType === 'sell'
                          ? 'Sold shares'
                          : 'Added shares'
                    }
                    className={`${inputClass} sm:col-span-3`}
                    required
                  />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={newShareCash}
                    onChange={(e) => setNewShareCash(e.target.value)}
                    placeholder={
                      shareEventType === 'dividend'
                        ? `Dividend (${currency}, opt)`
                        : shareEventType === 'buy'
                          ? `Cost (${currency}, opt)`
                          : `Proceeds (${currency}, opt)`
                    }
                    className={`${inputClass} sm:col-span-3`}
                  />
                  <button
                    type="submit"
                    disabled={!sharePreview}
                    className={`inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold transition disabled:opacity-40 sm:col-span-3 ${
                      shareEventType === 'dividend'
                        ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                        : shareEventType === 'buy'
                          ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                          : 'bg-rose-500 text-white hover:bg-rose-400'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {shareEventType === 'dividend'
                      ? 'Add Dividend'
                      : shareEventType === 'buy'
                        ? 'Add Buy'
                        : 'Add Sell'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    value={newShareNote}
                    onChange={(e) => setNewShareNote(e.target.value)}
                    placeholder="Optional note (e.g. Q4 Dividend, Monthly Sparplan)"
                    className={`${inputClass} sm:max-w-xs`}
                  />
                  {sharePreview && (
                    <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                      {formatShares(currentSharesNum)} →{' '}
                      <strong className={isDark ? 'text-slate-100' : 'text-slate-900'}>
                        {formatShares(sharePreview.nextTotal)}
                      </strong>{' '}
                      ({sharePreview.delta >= 0 ? '+' : ''}
                      {formatShares(sharePreview.delta)})
                    </span>
                  )}
                </div>
              </form>

              {sortedShareHistory.length > 0 && (
                <div className="mt-4 max-h-48 divide-y divide-slate-800/50 overflow-y-auto text-xs">
                  {[...sortedShareHistory].reverse().map((entry) => {
                    const evMeta = EVENT_META[entry.eventType || 'snapshot'];
                    const delta = entry.deltaShares;
                    return (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold">{formatDateShort(entry.date)}</span>
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${evMeta.badgeClass}`}
                            >
                              {evMeta.label}
                            </span>
                            {entry.cashAmount !== undefined && (
                              <span className="text-slate-400 tabular-nums">
                                {formatMoney(entry.cashAmount, currency)}
                              </span>
                            )}
                            {entry.note && (
                              <span className="truncate text-slate-400">• {entry.note}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-3 tabular-nums">
                          {delta !== undefined && delta !== 0 && (
                            <span
                              className={`font-semibold ${
                                delta > 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {delta > 0 ? '+' : ''}
                              {formatShares(delta)}
                            </span>
                          )}
                          <span className="text-slate-400">
                            {formatShares(entry.shares)} total
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveShareEvent(entry.id)}
                            title="Remove entry"
                            className="rounded p-1 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Valuation History Manager for Manual / Insurance Assets */}
          {!isLive && (
            <div
              className={`rounded-xl border p-4 ${
                isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="mb-3 flex items-center gap-2 text-xs font-bold">
                <CalendarPlus className="h-4 w-4 text-indigo-400" />
                Valuation History ({sortedVals.length} entries)
              </div>

              <form
                onSubmit={handleAddValuation}
                className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-12"
              >
                <input
                  type="date"
                  value={newValDate}
                  onChange={(e) => setNewValDate(e.target.value)}
                  className={`${inputClass} sm:col-span-3`}
                  required
                />
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={newValAmount}
                  onChange={(e) => setNewValAmount(e.target.value)}
                  placeholder={`Value (${currency})`}
                  className={`${inputClass} sm:col-span-3`}
                  required
                />
                {asset.type === 'insurance' ? (
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={newValContrib}
                    onChange={(e) => setNewValContrib(e.target.value)}
                    placeholder="Premiums (opt)"
                    className={`${inputClass} sm:col-span-3`}
                  />
                ) : (
                  <input
                    type="text"
                    value={newValNote}
                    onChange={(e) => setNewValNote(e.target.value)}
                    placeholder="Note (optional)"
                    className={`${inputClass} sm:col-span-3`}
                  />
                )}
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400 sm:col-span-3"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Entry
                </button>
              </form>

              <div className="max-h-48 divide-y divide-slate-800/50 overflow-y-auto text-xs">
                {[...sortedVals].reverse().map((entry, idx, arr) => {
                  const prev = arr[idx + 1];
                  const pct =
                    prev && prev.value > 0
                      ? ((entry.value - prev.value) / prev.value) * 100
                      : null;
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div>
                        <span className="font-semibold">{formatDateShort(entry.date)}</span>
                        {entry.note && (
                          <span className="ml-2 text-slate-400">• {entry.note}</span>
                        )}
                        {entry.contributed !== undefined && (
                          <span className="ml-2 text-slate-500">
                            (Paid in: {formatMoney(entry.contributed, currency, { decimals: 0 })})
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 tabular-nums">
                        {pct !== null && (
                          <span
                            className={`text-[11px] font-medium ${
                              pct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {formatPercent(pct, { showSign: true })}
                          </span>
                        )}
                        <span className="font-bold">
                          {formatMoney(entry.value, currency, { decimals: 0 })}
                        </span>
                        {sortedVals.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveValuation(entry.id)}
                            title="Remove entry"
                            className="rounded p-1 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Edit Details Form */}
          <form onSubmit={handleSaveDetails} className="space-y-3 border-t border-slate-800/60 pt-4">
            <div className="text-xs font-bold tracking-wider text-slate-400 uppercase">
              Edit Position Details
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Display Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputClass}
                />
              </div>

              {asset.type === 'gold' ? (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Weight</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={goldWeight}
                      onChange={(e) => setGoldWeight(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Unit</label>
                    <select
                      value={goldUnit}
                      onChange={(e) => setGoldUnit(e.target.value as GoldUnit)}
                      className={inputClass}
                    >
                      <option value="g">Grams (g)</option>
                      <option value="oz">Ounces (oz)</option>
                    </select>
                  </div>
                </div>
              ) : asset.type === 'etf' || asset.type === 'fund' ? (
                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    {asset.type === 'fund' ? 'Units / Anteile' : 'Shares'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={shares}
                    onChange={(e) => setShares(e.target.value)}
                    className={inputClass}
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Provider</label>
                  <input
                    type="text"
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                    className={inputClass}
                  />
                </div>
              )}

              {asset.type === 'gold' ? (
                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    Total Purchase Cost ({currency}, optional)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={totalInvested}
                    onChange={(e) => setTotalInvested(e.target.value)}
                    className={inputClass}
                  />
                </div>
              ) : asset.type === 'etf' || asset.type === 'fund' ? (
                <>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">
                      Total Invested ({currency}, optional)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={totalInvested}
                      onChange={(e) => setTotalInvested(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">ISIN (optional)</label>
                    <input
                      type="text"
                      value={isin}
                      onChange={(e) => setIsin(e.target.value.toUpperCase())}
                      className={inputClass}
                    />
                  </div>
                </>
              ) : (
                asset.type === 'insurance' && (
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Policy Number</label>
                    <input
                      type="text"
                      value={policyNumber}
                      onChange={(e) => setPolicyNumber(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                )
              )}
            </div>

            {groups.length > 0 && (
              <div>
                <label className="mb-1 block text-xs text-slate-400">Group / Folder</label>
                <select
                  value={groupId}
                  onChange={(e) => setGroupId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">None (standalone position)</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                      {g.subtitle ? ` — ${g.subtitle}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs text-slate-400">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-400 transition hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Asset
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-rose-400">Delete permanently?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteAsset(asset.id);
                      onClose();
                    }}
                    className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-400"
                  >
                    Yes, Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg px-2 py-1.5 text-xs text-slate-400 hover:text-slate-200"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className={`rounded-xl border px-4 py-2 text-xs font-semibold ${
                    isDark
                      ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-300 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Changes
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
