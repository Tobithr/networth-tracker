import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AssetGroup,
  AssetPerformanceSummary,
  ComparisonPoint,
  CurrencyCode,
  GroupPerformanceSummary,
  TimeRange,
} from '../types';
import {
  ASSET_TYPE_META,
  CHART_PALETTE,
  formatDateShort,
  formatMoney,
  formatPercent,
} from '../lib/format';

interface PerformanceSectionProps {
  summaries: AssetPerformanceSummary[];
  groups: AssetGroup[];
  groupSummaries: GroupPerformanceSummary[];
  comparisonSeries: ComparisonPoint[];
  groupedComparisonSeries: ComparisonPoint[];
  range: TimeRange;
  currency: CurrencyCode;
  theme: 'dark' | 'light';
  onSelectAsset: (assetId: string) => void;
  onSelectGroup?: (groupId: string) => void;
}

export function PerformanceSection({
  summaries,
  groups,
  groupSummaries,
  comparisonSeries,
  groupedComparisonSeries,
  range,
  currency,
  theme,
  onSelectAsset,
  onSelectGroup,
}: PerformanceSectionProps) {
  const [barMetric, setBarMetric] = useState<'pct' | 'abs'>('pct');
  const [viewMode, setViewMode] = useState<'individual' | 'grouped'>('individual');
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const isDark = theme === 'dark';
  const hasGroups = groups.length > 0;
  const effectiveViewMode = hasGroups ? viewMode : 'individual';

  const cardClass = isDark
    ? 'border-slate-800/80 bg-slate-900/70'
    : 'border-slate-200 bg-white shadow-xs';
  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = '#64748b';

  const nonLiabilities = useMemo(
    () => summaries.filter((s) => s.asset.type !== 'liability'),
    [summaries]
  );

  const validGroupIds = useMemo(() => new Set(groups.map((g) => g.id)), [groups]);

  // Assign deterministic colors
  const colorById = useMemo(() => {
    const map = new Map<string, string>();
    nonLiabilities.forEach((s, idx) => {
      map.set(s.asset.id, s.asset.color || CHART_PALETTE[idx % CHART_PALETTE.length]);
    });
    groupSummaries.forEach((gs, idx) => {
      map.set(
        `group:${gs.group.id}`,
        gs.group.color || CHART_PALETTE[(idx + 3) % CHART_PALETTE.length]
      );
    });
    return map;
  }, [nonLiabilities, groupSummaries]);

  // Ranking bar chart data
  const barData = useMemo(() => {
    if (effectiveViewMode === 'grouped') {
      const items: {
        id: string;
        isGroup: boolean;
        label: string;
        fullName: string;
        type: string;
        value: number;
        pct: number | null;
        abs: number | null;
        basisLabel?: string | null;
        startDate?: string | null;
        endDate?: string | null;
        isLastStatement?: boolean;
      }[] = [];

      for (const gs of groupSummaries) {
        if (gs.members.length === 0) continue;
        const metricVal = barMetric === 'pct' ? gs.periodChangePct : gs.periodChangeAbs;
        if (metricVal === null) continue;
        items.push({
          id: gs.group.id,
          isGroup: true,
          label:
            gs.group.name.length > 22 ? `${gs.group.name.slice(0, 20)}…` : gs.group.name,
          fullName: gs.group.name,
          type: `Group (${gs.members.length})`,
          value: Number(metricVal.toFixed(2)),
          pct: gs.periodChangePct,
          abs: gs.periodChangeAbs,
        });
      }

      for (const s of nonLiabilities) {
        if (s.asset.groupId && validGroupIds.has(s.asset.groupId)) continue;
        if (barMetric === 'pct' ? s.periodChangePct === null : s.periodChangeAbs === null) {
          continue;
        }
        const displayLabel =
          s.asset.type === 'etf' && s.asset.ticker
            ? s.asset.ticker
            : s.asset.name.length > 22
              ? `${s.asset.name.slice(0, 20)}…`
              : s.asset.name;
        items.push({
          id: s.asset.id,
          isGroup: false,
          label: displayLabel,
          fullName: s.asset.name,
          type: ASSET_TYPE_META[s.asset.type].shortLabel,
          value:
            barMetric === 'pct'
              ? Number((s.periodChangePct ?? 0).toFixed(2))
              : Number((s.periodChangeAbs ?? 0).toFixed(2)),
          pct: s.periodChangePct,
          abs: s.periodChangeAbs,
          basisLabel: s.periodBasisLabel,
          startDate: s.periodStartDate,
          endDate: s.periodEndDate,
          isLastStatement: s.isLastStatementPeriod,
        });
      }

      return items.sort((a, b) => b.value - a.value);
    }

    return nonLiabilities
      .filter((s) =>
        barMetric === 'pct' ? s.periodChangePct !== null : s.periodChangeAbs !== null
      )
      .map((s) => {
        const displayLabel =
          s.asset.type === 'etf' && s.asset.ticker
            ? s.asset.ticker
            : s.asset.name.length > 22
              ? `${s.asset.name.slice(0, 20)}…`
              : s.asset.name;
        return {
          id: s.asset.id,
          isGroup: false,
          label: displayLabel,
          fullName: s.asset.name,
          type: ASSET_TYPE_META[s.asset.type].shortLabel,
          value:
            barMetric === 'pct'
              ? Number((s.periodChangePct ?? 0).toFixed(2))
              : Number((s.periodChangeAbs ?? 0).toFixed(2)),
          pct: s.periodChangePct,
          abs: s.periodChangeAbs,
          basisLabel: s.periodBasisLabel,
          startDate: s.periodStartDate,
          endDate: s.periodEndDate,
          isLastStatement: s.isLastStatementPeriod,
        };
      })
      .sort((a, b) => b.value - a.value);
  }, [nonLiabilities, groupSummaries, validGroupIds, effectiveViewMode, barMetric]);

  const toggleAssetLine = (id: string) => {
    setHiddenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const activeComparisonSeries =
    effectiveViewMode === 'grouped' ? groupedComparisonSeries : comparisonSeries;

  // Series entries that actually have at least 2 numeric points
  const comparableItems = useMemo(() => {
    const candidates: {
      key: string;
      name: string;
      periodChangePct: number | null;
      connectNulls: boolean;
    }[] = [];

    if (effectiveViewMode === 'grouped') {
      for (const gs of groupSummaries) {
        if (gs.members.length === 0) continue;
        candidates.push({
          key: `group:${gs.group.id}`,
          name: gs.group.name,
          periodChangePct: gs.periodChangePct,
          connectNulls: true,
        });
      }
      for (const s of nonLiabilities) {
        if (s.asset.groupId && validGroupIds.has(s.asset.groupId)) continue;
        candidates.push({
          key: s.asset.id,
          name: s.asset.type === 'etf' && s.asset.ticker ? s.asset.ticker : s.asset.name,
          periodChangePct: s.periodChangePct,
          connectNulls: s.asset.type !== 'insurance',
        });
      }
    } else {
      for (const s of nonLiabilities) {
        candidates.push({
          key: s.asset.id,
          name: s.asset.type === 'etf' && s.asset.ticker ? s.asset.ticker : s.asset.name,
          periodChangePct: s.periodChangePct,
          connectNulls: s.asset.type !== 'insurance',
        });
      }
    }

    return candidates.filter((item) => {
      let count = 0;
      for (const pt of activeComparisonSeries) {
        if (typeof pt[item.key] === 'number') count++;
        if (count >= 2) return true;
      }
      return false;
    });
  }, [nonLiabilities, groupSummaries, validGroupIds, effectiveViewMode, activeComparisonSeries]);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Ranked Bar Chart — "What Performed How" */}
      <div className={`rounded-2xl border p-5 sm:p-6 lg:col-span-5 ${cardClass}`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Performance Ranking ({range})
            </h2>
            <p className="text-xs text-slate-400">
              How each ETF, Fund, Gold &amp; Insurance performed over the period
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {hasGroups && (
              <div
                className={`inline-flex rounded-lg p-0.5 text-xs ${
                  isDark
                    ? 'bg-slate-950/90 border border-slate-800'
                    : 'bg-slate-100 border border-slate-200'
                }`}
              >
                <button
                  onClick={() => setViewMode('individual')}
                  className={`rounded-md px-2 py-1 font-medium transition ${
                    effectiveViewMode === 'individual'
                      ? isDark
                        ? 'bg-slate-800 text-white'
                        : 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Individual
                </button>
                <button
                  onClick={() => setViewMode('grouped')}
                  className={`rounded-md px-2 py-1 font-medium transition ${
                    effectiveViewMode === 'grouped'
                      ? isDark
                        ? 'bg-slate-800 text-white'
                        : 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Grouped
                </button>
              </div>
            )}
            <div
              className={`inline-flex shrink-0 rounded-lg p-0.5 text-xs ${
                isDark
                  ? 'bg-slate-950/90 border border-slate-800'
                  : 'bg-slate-100 border border-slate-200'
              }`}
            >
              <button
                onClick={() => setBarMetric('pct')}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  barMetric === 'pct'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                %
              </button>
              <button
                onClick={() => setBarMetric('abs')}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  barMetric === 'abs'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {currency}
              </button>
            </div>
          </div>
        </div>

        <div className="mt-5 h-72 w-full">
          {barData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={barData}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 6, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) =>
                    barMetric === 'pct'
                      ? `${v > 0 ? '+' : ''}${v}%`
                      : formatMoney(v, currency, { compact: true, decimals: 0 })
                  }
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={118}
                  tick={{ fill: isDark ? '#cbd5e1' : '#334155', fontSize: 11, fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine x={0} stroke={isDark ? '#475569' : '#94a3b8'} />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload;
                    return (
                      <div
                        className={`rounded-xl border p-3 text-xs shadow-xl ${
                          isDark
                            ? 'border-slate-700 bg-slate-950/95 text-slate-100'
                            : 'border-slate-200 bg-white text-slate-900'
                        }`}
                      >
                        <div className="font-semibold">{item.fullName}</div>
                        <div className="mb-1.5 text-[11px] text-slate-400">
                          {item.type}
                          {item.isLastStatement && item.basisLabel ? ` • ${item.basisLabel}` : ''}
                        </div>
                        <div className="flex items-center justify-between gap-4 tabular-nums">
                          <span className="text-slate-400">Return ({range})</span>
                          <span
                            className={`font-bold ${
                              (item.pct ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {formatPercent(item.pct, { showSign: true })}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4 tabular-nums">
                          <span className="text-slate-400">Gain / Loss</span>
                          <span className="font-semibold">
                            {formatMoney(item.abs, currency, { showSign: true, decimals: 0 })}
                          </span>
                        </div>
                        {item.isLastStatement && item.startDate && item.endDate && (
                          <div className="mt-1.5 border-t border-slate-800/60 pt-1.5 text-[10px] text-indigo-400">
                            Last reports: {formatDateShort(item.startDate)} → {formatDateShort(item.endDate)}
                          </div>
                        )}
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="value"
                  radius={[0, 6, 6, 0]}
                  barSize={22}
                  className="cursor-pointer"
                  onClick={(data) => {
                    if (!data?.id) return;
                    if (data.isGroup) onSelectGroup?.(data.id);
                    else onSelectAsset(data.id);
                  }}
                >
                  {barData.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={entry.value >= 0 ? '#10b981' : '#f43f5e'}
                      fillOpacity={0.9}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-500">
              <p>Not enough historical data yet for this period.</p>
              <p className="mt-1">
                ETFs fetch 5 years automatically; for insurances, add at least 2 annual valuations.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Right: Multi-Line Relative Growth (% Return Comparison) */}
      <div className={`rounded-2xl border p-5 sm:p-6 lg:col-span-7 ${cardClass}`}>
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold tracking-tight">
            Asset Comparison — Relative Return ({range})
          </h2>
          <p className="text-xs text-slate-400">
            Normalized to 0% at the start of the period — click any pill to toggle lines
          </p>
        </div>

        {/* Interactive Legend Pills */}
        {comparableItems.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {comparableItems.map((item) => {
              const color = colorById.get(item.key) || '#10b981';
              const isHidden = hiddenIds.has(item.key);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggleAssetLine(item.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    isHidden
                      ? isDark
                        ? 'border-slate-800 bg-slate-950/50 text-slate-500 opacity-50'
                        : 'border-slate-200 bg-slate-50 text-slate-400 opacity-50'
                      : isDark
                        ? 'border-slate-700/80 bg-slate-800/70 text-slate-200 hover:border-slate-600'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span className="max-w-[140px] truncate">{item.name}</span>
                  {item.periodChangePct !== null && (
                    <span
                      className={`font-semibold tabular-nums ${
                        item.periodChangePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatPercent(item.periodChangePct, { showSign: true })}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-4 h-64 w-full">
          {comparableItems.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={activeComparisonSeries}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={34}
                />
                <YAxis
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                  tickFormatter={(v: number) => `${v > 0 ? '+' : ''}${v}%`}
                />
                <ReferenceLine y={0} stroke={isDark ? '#475569' : '#94a3b8'} strokeDasharray="3 3" />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const point = payload[0].payload as ComparisonPoint;
                    const items = payload
                      .filter((p) => typeof p.value === 'number')
                      .sort((a, b) => Number(b.value) - Number(a.value));
                    return (
                      <div
                        className={`rounded-xl border p-3 text-xs shadow-xl ${
                          isDark
                            ? 'border-slate-700 bg-slate-950/95 text-slate-100'
                            : 'border-slate-200 bg-white text-slate-900'
                        }`}
                      >
                        <div className="mb-2 font-semibold text-slate-400">
                          {formatDateShort(point.date)}
                        </div>
                        <div className="space-y-1 tabular-nums">
                          {items.map((item) => (
                            <div key={String(item.dataKey)} className="flex items-center justify-between gap-5">
                              <span className="flex items-center gap-1.5">
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: item.color }}
                                />
                                <span className="max-w-[150px] truncate">{item.name}</span>
                              </span>
                              <span
                                className={`font-semibold ${
                                  Number(item.value) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {formatPercent(Number(item.value), { showSign: true })}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  }}
                />
                {comparableItems.map((item) => {
                  if (hiddenIds.has(item.key)) return null;
                  const color = colorById.get(item.key) || '#10b981';
                  return (
                    <Line
                      key={item.key}
                      type="monotone"
                      dataKey={item.key}
                      name={item.name}
                      stroke={color}
                      strokeWidth={2.2}
                      dot={false}
                      connectNulls={item.connectNulls}
                      activeDot={{ r: 4 }}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              Add ETFs or historical valuations to compare asset growth curves
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
