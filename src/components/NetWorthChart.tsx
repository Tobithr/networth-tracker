import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CurrencyCode, NetWorthPoint, TimeRange } from '../types';
import { formatDateShort, formatMoney } from '../lib/format';

interface NetWorthChartProps {
  series: NetWorthPoint[];
  range: TimeRange;
  currency: CurrencyCode;
  theme: 'dark' | 'light';
  onChangeRange: (range: TimeRange) => void;
}

const RANGES: TimeRange[] = ['1M', '3M', '6M', 'YTD', '1Y', '3Y', '5Y', 'ALL'];

export function NetWorthChart({
  series,
  range,
  currency,
  theme,
  onChangeRange,
}: NetWorthChartProps) {
  const [chartMode, setChartMode] = useState<'total' | 'stacked'>('total');
  const isDark = theme === 'dark';

  const hasEtf = series.some((p) => p.etf > 0);
  const hasFund = series.some((p) => p.fund > 0);
  const hasGold = series.some((p) => p.gold > 0);
  const hasInsurance = series.some((p) => p.insurance > 0);
  const hasCash = series.some((p) => p.cash > 0);
  const hasOther = series.some((p) => p.other > 0);

  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = isDark ? '#64748b' : '#64748b';

  return (
    <div
      className={`rounded-2xl border p-5 sm:p-6 ${
        isDark ? 'border-slate-800/80 bg-slate-900/70' : 'border-slate-200 bg-white shadow-xs'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Net Worth Over Time</h2>
          <p className="text-xs text-slate-400">
            Combines live ETF, Fund &amp; Gold prices with your annual insurance &amp; manual valuations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View toggle */}
          <div
            className={`inline-flex rounded-lg p-0.5 text-xs ${
              isDark ? 'bg-slate-950/90 border border-slate-800' : 'bg-slate-100 border border-slate-200'
            }`}
          >
            <button
              onClick={() => setChartMode('total')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                chartMode === 'total'
                  ? isDark
                    ? 'bg-slate-800 text-white'
                    : 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Total
            </button>
            <button
              onClick={() => setChartMode('stacked')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                chartMode === 'stacked'
                  ? isDark
                    ? 'bg-slate-800 text-white'
                    : 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              By Category
            </button>
          </div>

          {/* Timeframe selector */}
          <div
            className={`inline-flex rounded-lg p-0.5 text-xs ${
              isDark ? 'bg-slate-950/90 border border-slate-800' : 'bg-slate-100 border border-slate-200'
            }`}
          >
            {RANGES.map((r) => (
              <button
                key={r}
                onClick={() => onChangeRange(r)}
                className={`rounded-md px-2 py-1 font-semibold transition ${
                  range === r
                    ? 'bg-emerald-500 text-slate-950'
                    : isDark
                      ? 'text-slate-400 hover:text-slate-100'
                      : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chart canvas */}
      <div className="mt-5 h-72 w-full sm:h-80">
        {series.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="nwTotalGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="nwEtfGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#10b981" stopOpacity={0.08} />
                </linearGradient>
                <linearGradient id="nwFundGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#a855f7" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#a855f7" stopOpacity={0.08} />
                </linearGradient>
                <linearGradient id="nwGoldGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#eab308" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#eab308" stopOpacity={0.08} />
                </linearGradient>
                <linearGradient id="nwInsGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity={0.08} />
                </linearGradient>
                <linearGradient id="nwCashGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0.08} />
                </linearGradient>
                <linearGradient id="nwOtherGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity={0.08} />
                </linearGradient>
              </defs>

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
                width={64}
                domain={chartMode === 'stacked' ? [0, 'auto'] : ['auto', 'auto']}
                tickFormatter={(val: number) =>
                  formatMoney(val, currency, { compact: true, decimals: 0 })
                }
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const point = payload[0].payload as NetWorthPoint;
                  return (
                    <div
                      className={`rounded-xl border p-3 text-xs shadow-xl backdrop-blur-md ${
                        isDark
                          ? 'border-slate-700/80 bg-slate-950/95 text-slate-100'
                          : 'border-slate-200 bg-white/95 text-slate-900'
                      }`}
                    >
                      <div className="mb-2 font-semibold text-slate-400">
                        {formatDateShort(point.date)}
                      </div>
                      <div className="flex items-center justify-between gap-6 text-sm font-bold tabular-nums">
                        <span>Net Worth</span>
                        <span className="text-emerald-400">
                          {formatMoney(point.total, currency, { decimals: 0 })}
                        </span>
                      </div>
                      <div className="mt-2 space-y-1 border-t border-slate-800/60 pt-2 tabular-nums">
                        {point.etf > 0 && (
                          <div className="flex items-center justify-between gap-6">
                            <span className="flex items-center gap-1.5 text-slate-400">
                              <span className="h-2 w-2 rounded-full bg-emerald-500" />
                              ETFs
                            </span>
                            <span>{formatMoney(point.etf, currency, { decimals: 0 })}</span>
                          </div>
                        )}
                        {point.fund > 0 && (
                          <div className="flex items-center justify-between gap-6">
                            <span className="flex items-center gap-1.5 text-slate-400">
                              <span className="h-2 w-2 rounded-full bg-purple-500" />
                              Fonds
                            </span>
                            <span>{formatMoney(point.fund, currency, { decimals: 0 })}</span>
                          </div>
                        )}
                        {point.gold > 0 && (
                          <div className="flex items-center justify-between gap-6">
                            <span className="flex items-center gap-1.5 text-slate-400">
                              <span className="h-2 w-2 rounded-full bg-yellow-500" />
                              Gold
                            </span>
                            <span>{formatMoney(point.gold, currency, { decimals: 0 })}</span>
                          </div>
                        )}
                        {point.insurance > 0 && (
                          <div className="flex items-center justify-between gap-6">
                            <span className="flex items-center gap-1.5 text-slate-400">
                              <span className="h-2 w-2 rounded-full bg-indigo-500" />
                              Insurances
                            </span>
                            <span>{formatMoney(point.insurance, currency, { decimals: 0 })}</span>
                          </div>
                        )}
                        {point.cash > 0 && (
                          <div className="flex items-center justify-between gap-6">
                            <span className="flex items-center gap-1.5 text-slate-400">
                              <span className="h-2 w-2 rounded-full bg-sky-500" />
                              Cash
                            </span>
                            <span>{formatMoney(point.cash, currency, { decimals: 0 })}</span>
                          </div>
                        )}
                        {point.other > 0 && (
                          <div className="flex items-center justify-between gap-6">
                            <span className="flex items-center gap-1.5 text-slate-400">
                              <span className="h-2 w-2 rounded-full bg-amber-500" />
                              Other
                            </span>
                            <span>{formatMoney(point.other, currency, { decimals: 0 })}</span>
                          </div>
                        )}
                        {point.liability > 0 && (
                          <div className="flex items-center justify-between gap-6 text-rose-400">
                            <span>Liabilities</span>
                            <span>−{formatMoney(point.liability, currency, { decimals: 0 })}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }}
              />

              {chartMode === 'total' && (
                <Area
                  key="total"
                  type="monotone"
                  dataKey="total"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fill="url(#nwTotalGrad)"
                  dot={false}
                  activeDot={{ r: 5, strokeWidth: 2, stroke: '#0f172a', fill: '#10b981' }}
                />
              )}
              {chartMode === 'stacked' && hasCash && (
                <Area
                  key="cash"
                  type="monotone"
                  dataKey="cash"
                  stackId="1"
                  stroke="#0ea5e9"
                  strokeWidth={1.8}
                  fill="url(#nwCashGrad)"
                />
              )}
              {chartMode === 'stacked' && hasOther && (
                <Area
                  key="other"
                  type="monotone"
                  dataKey="other"
                  stackId="1"
                  stroke="#f59e0b"
                  strokeWidth={1.8}
                  fill="url(#nwOtherGrad)"
                />
              )}
              {chartMode === 'stacked' && hasInsurance && (
                <Area
                  key="insurance"
                  type="monotone"
                  dataKey="insurance"
                  stackId="1"
                  stroke="#6366f1"
                  strokeWidth={1.8}
                  fill="url(#nwInsGrad)"
                />
              )}
              {chartMode === 'stacked' && hasGold && (
                <Area
                  key="gold"
                  type="monotone"
                  dataKey="gold"
                  stackId="1"
                  stroke="#eab308"
                  strokeWidth={1.8}
                  fill="url(#nwGoldGrad)"
                />
              )}
              {chartMode === 'stacked' && hasFund && (
                <Area
                  key="fund"
                  type="monotone"
                  dataKey="fund"
                  stackId="1"
                  stroke="#a855f7"
                  strokeWidth={1.8}
                  fill="url(#nwFundGrad)"
                />
              )}
              {chartMode === 'stacked' && hasEtf && (
                <Area
                  key="etf"
                  type="monotone"
                  dataKey="etf"
                  stackId="1"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#nwEtfGrad)"
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-500">
            No historical data points yet
          </div>
        )}
      </div>

      {chartMode === 'stacked' && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-5 text-xs text-slate-400">
          {hasEtf && (
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> ETFs
            </span>
          )}
          {hasFund && (
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-purple-500" /> Fonds
            </span>
          )}
          {hasGold && (
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-yellow-500" /> Gold
            </span>
          )}
          {hasInsurance && (
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" /> Insurances
            </span>
          )}
          {hasCash && (
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> Cash
            </span>
          )}
          {hasOther && (
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Other
            </span>
          )}
        </div>
      )}
    </div>
  );
}
