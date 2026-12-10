import { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { AssetGroup, AssetPerformanceSummary, AssetType, CurrencyCode } from '../types';
import { ASSET_TYPE_META, CHART_PALETTE, formatMoney } from '../lib/format';

interface AllocationChartProps {
  summaries: AssetPerformanceSummary[];
  groups: AssetGroup[];
  currency: CurrencyCode;
  theme: 'dark' | 'light';
  onSelectAsset: (assetId: string) => void;
  onSelectGroup?: (groupId: string) => void;
}

export function AllocationChart({
  summaries,
  groups,
  currency,
  theme,
  onSelectAsset,
  onSelectGroup,
}: AllocationChartProps) {
  const [groupBy, setGroupBy] = useState<'category' | 'grouped' | 'asset'>('category');
  const [isHoveringSlice, setIsHoveringSlice] = useState(false);
  const isDark = theme === 'dark';
  const hasGroups = groups.length > 0;
  const effectiveGroupBy = !hasGroups && groupBy === 'grouped' ? 'category' : groupBy;

  const positiveAssets = useMemo(
    () => summaries.filter((s) => s.asset.type !== 'liability' && s.displayValue > 0),
    [summaries]
  );

  const totalAssets = useMemo(
    () => positiveAssets.reduce((sum, s) => sum + s.displayValue, 0),
    [positiveAssets]
  );

  const slices = useMemo(() => {
    if (effectiveGroupBy === 'category') {
      const order: AssetType[] = ['etf', 'fund', 'gold', 'insurance', 'cash', 'other'];
      const sums = new Map<AssetType, number>();
      for (const s of positiveAssets) {
        sums.set(s.asset.type, (sums.get(s.asset.type) || 0) + s.displayValue);
      }
      return order
        .filter((t) => (sums.get(t) || 0) > 0)
        .map((t) => {
          const val = sums.get(t) || 0;
          return {
            id: t,
            name: ASSET_TYPE_META[t].shortLabel,
            fullName: ASSET_TYPE_META[t].shortLabel,
            value: Number(val.toFixed(2)),
            pct: totalAssets > 0 ? (val / totalAssets) * 100 : 0,
            color: ASSET_TYPE_META[t].color,
            clickable: false,
            isGroup: false,
          };
        });
    }

    if (effectiveGroupBy === 'grouped') {
      const groupById = new Map(groups.map((g) => [g.id, g]));
      const groupSums = new Map<string, number>();
      const standalone: AssetPerformanceSummary[] = [];

      for (const s of positiveAssets) {
        if (s.asset.groupId && groupById.has(s.asset.groupId)) {
          groupSums.set(
            s.asset.groupId,
            (groupSums.get(s.asset.groupId) || 0) + s.displayValue
          );
        } else {
          standalone.push(s);
        }
      }

      const items: {
        id: string;
        name: string;
        fullName: string;
        value: number;
        pct: number;
        color: string;
        clickable: boolean;
        isGroup: boolean;
      }[] = [];

      for (const [gid, val] of groupSums.entries()) {
        const g = groupById.get(gid)!;
        items.push({
          id: g.id,
          name: g.name,
          fullName: g.subtitle ? `${g.name} (${g.subtitle})` : g.name,
          value: Number(val.toFixed(2)),
          pct: totalAssets > 0 ? (val / totalAssets) * 100 : 0,
          color: g.color || '#6366f1',
          clickable: true,
          isGroup: true,
        });
      }

      standalone.forEach((s, i) => {
        items.push({
          id: s.asset.id,
          name: s.asset.type === 'etf' && s.asset.ticker ? s.asset.ticker : s.asset.name,
          fullName: s.asset.name,
          value: Number(s.displayValue.toFixed(2)),
          pct: totalAssets > 0 ? (s.displayValue / totalAssets) * 100 : 0,
          color: s.asset.color || CHART_PALETTE[i % CHART_PALETTE.length],
          clickable: true,
          isGroup: false,
        });
      });

      return items.sort((a, b) => b.value - a.value);
    }

    return [...positiveAssets]
      .sort((a, b) => b.displayValue - a.displayValue)
      .map((s, i) => ({
        id: s.asset.id,
        name: s.asset.type === 'etf' && s.asset.ticker ? s.asset.ticker : s.asset.name,
        fullName: s.asset.name,
        value: Number(s.displayValue.toFixed(2)),
        pct: totalAssets > 0 ? (s.displayValue / totalAssets) * 100 : 0,
        color: s.asset.color || CHART_PALETTE[i % CHART_PALETTE.length],
        clickable: true,
        isGroup: false,
      }));
  }, [effectiveGroupBy, positiveAssets, groups, totalAssets]);

  return (
    <div
      className={`rounded-2xl border p-5 sm:p-6 ${
        isDark ? 'border-slate-800/80 bg-slate-900/70' : 'border-slate-200 bg-white shadow-xs'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Asset Allocation</h2>
          <p className="text-xs text-slate-400">Distribution of your gross wealth</p>
        </div>

        <div
          className={`inline-flex rounded-lg p-0.5 text-xs ${
            isDark
              ? 'bg-slate-950/90 border border-slate-800'
              : 'bg-slate-100 border border-slate-200'
          }`}
        >
          <button
            onClick={() => setGroupBy('category')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              effectiveGroupBy === 'category'
                ? isDark
                  ? 'bg-slate-800 text-white'
                  : 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Category
          </button>
          {hasGroups && (
            <button
              onClick={() => setGroupBy('grouped')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                effectiveGroupBy === 'grouped'
                  ? isDark
                    ? 'bg-slate-800 text-white'
                    : 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Grouped
            </button>
          )}
          <button
            onClick={() => setGroupBy('asset')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              effectiveGroupBy === 'asset'
                ? isDark
                  ? 'bg-slate-800 text-white'
                  : 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Asset
          </button>
        </div>
      </div>

      {slices.length > 0 ? (
        <div className="mt-4 grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
          <div className="relative h-52 sm:col-span-5">
            <div
              className={`pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center text-center transition-opacity duration-150 ${
                isHoveringSlice ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <span className="text-[10px] font-medium tracking-wider text-slate-400 uppercase">
                Total Assets
              </span>
              <span className="text-sm font-bold tabular-nums">
                {formatMoney(totalAssets, currency, { compact: true })}
              </span>
            </div>
            <div className="relative z-10 h-full w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={slices}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={84}
                    paddingAngle={2.5}
                    strokeWidth={0}
                    onMouseEnter={() => setIsHoveringSlice(true)}
                    onMouseLeave={() => setIsHoveringSlice(false)}
                  >
                    {slices.map((slice) => (
                      <Cell
                        key={slice.id}
                        fill={slice.color}
                        className={slice.clickable ? 'cursor-pointer' : ''}
                        onClick={() => {
                          if (!slice.clickable) return;
                          if (slice.isGroup) onSelectGroup?.(slice.id);
                          else onSelectAsset(slice.id);
                        }}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    wrapperStyle={{ zIndex: 50, pointerEvents: 'none' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const item = payload[0].payload;
                      return (
                        <div
                          className={`w-max max-w-[220px] rounded-xl border px-3 py-2 text-xs shadow-xl ${
                            isDark
                              ? 'border-slate-700 bg-slate-950 text-slate-100'
                              : 'border-slate-200 bg-white text-slate-900'
                          }`}
                        >
                          <div className="font-semibold break-words">
                            {item.fullName || item.name}
                          </div>
                          <div className="mt-0.5 tabular-nums text-slate-400">
                            {formatMoney(item.value, currency, { decimals: 0 })} ({item.pct.toFixed(1)}%)
                          </div>
                        </div>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Breakdown list */}
          <div className="max-h-52 space-y-2 overflow-y-auto pr-1 sm:col-span-7">
            {slices.map((slice) => (
              <div
                key={slice.id}
                onClick={() => {
                  if (!slice.clickable) return;
                  if (slice.isGroup) onSelectGroup?.(slice.id);
                  else onSelectAsset(slice.id);
                }}
                className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-xs transition ${
                  slice.clickable
                    ? isDark
                      ? 'cursor-pointer hover:bg-slate-800/70'
                      : 'cursor-pointer hover:bg-slate-100'
                    : ''
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="truncate font-medium" title={slice.name}>
                    {slice.name}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-3 tabular-nums">
                  <span className="font-semibold">
                    {formatMoney(slice.value, currency, { decimals: 0 })}
                  </span>
                  <span className="w-11 text-right text-slate-400">
                    {slice.pct.toFixed(1)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex h-52 items-center justify-center text-xs text-slate-500">
          Add assets to see allocation breakdown
        </div>
      )}
    </div>
  );
}
