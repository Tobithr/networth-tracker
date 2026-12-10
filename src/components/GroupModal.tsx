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
import {
  Briefcase,
  Check,
  Folder,
  Layers,
  Plus,
  Save,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AssetGroup,
  AssetGroupIcon,
  AssetPerformanceSummary,
  CurrencyCode,
  MarketDataState,
  Portfolio,
  TimeRange,
} from '../types';
import { buildGroupValueSeries, computeGroupSummary } from '../lib/analytics';
import {
  ASSET_TYPE_META,
  CHART_PALETTE,
  formatDateShort,
  formatMoney,
  formatPercent,
  formatTickerBadge,
} from '../lib/format';

interface GroupModalProps {
  isOpen: boolean;
  group: AssetGroup | null; // null = create mode
  portfolio: Portfolio;
  summaries: AssetPerformanceSummary[];
  market: MarketDataState;
  currency: CurrencyCode;
  range: TimeRange;
  theme: 'dark' | 'light';
  onClose: () => void;
  onSaveGroup: (group: AssetGroup, memberAssetIds: string[]) => void;
  onDeleteGroup: (groupId: string) => void;
  onSelectAsset: (assetId: string) => void;
  onAddAssetToGroup: (groupId: string) => void;
}

const ICON_OPTIONS: { id: AssetGroupIcon; label: string }[] = [
  { id: 'shield', label: 'Insurance' },
  { id: 'folder', label: 'Folder' },
  { id: 'briefcase', label: 'Depot' },
  { id: 'layers', label: 'Bundle' },
];

export function renderGroupIcon(icon: AssetGroupIcon | undefined, className = 'h-4 w-4') {
  switch (icon) {
    case 'shield':
      return <Shield className={className} />;
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'layers':
      return <Layers className={className} />;
    default:
      return <Folder className={className} />;
  }
}

export function GroupModal({
  isOpen,
  group,
  portfolio,
  summaries,
  market,
  currency,
  range,
  theme,
  onClose,
  onSaveGroup,
  onDeleteGroup,
  onSelectAsset,
  onAddAssetToGroup,
}: GroupModalProps) {
  const isDark = theme === 'dark';
  const existingGroups = portfolio.groups || [];
  const defaultColor =
    group?.color || CHART_PALETTE[(existingGroups.length + 3) % CHART_PALETTE.length];

  const [name, setName] = useState(group?.name ?? '');
  const [subtitle, setSubtitle] = useState(group?.subtitle ?? '');
  const [icon, setIcon] = useState<AssetGroupIcon>(group?.icon ?? 'shield');
  const [color, setColor] = useState(defaultColor);
  const [notes, setNotes] = useState(group?.notes ?? '');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    if (!group) return new Set();
    return new Set(
      portfolio.assets.filter((a) => a.groupId === group.id).map((a) => a.id)
    );
  });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const groupNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of existingGroups) {
      map.set(g.id, g.name);
    }
    return map;
  }, [existingGroups]);

  const currentMembers = useMemo(() => {
    if (!group) return [];
    return summaries
      .filter((s) => s.asset.groupId === group.id)
      .sort((a, b) => b.displayValue - a.displayValue);
  }, [group, summaries]);

  const groupSummary = useMemo(() => {
    if (!group) return null;
    return computeGroupSummary(group, currentMembers);
  }, [group, currentMembers]);

  const chartData = useMemo(() => {
    if (!group || currentMembers.length === 0) return [];
    return buildGroupValueSeries(
      currentMembers.map((m) => m.asset),
      portfolio,
      market,
      range
    );
  }, [group, currentMembers, portfolio, market, range]);

  if (!isOpen) return null;

  const toggleAsset = (assetId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(assetId)) next.delete(assetId);
      else next.add(assetId);
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Please enter a name for this group (e.g. Fondspolice).');
      return;
    }

    const savedGroup: AssetGroup = {
      id:
        group?.id ||
        `grp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmedName,
      subtitle: subtitle.trim() || undefined,
      icon,
      color,
      notes: notes.trim() || undefined,
      createdAt: group?.createdAt || new Date().toISOString(),
    };

    onSaveGroup(savedGroup, Array.from(selectedIds));
    onClose();
  };

  const inputClass = `w-full rounded-xl border px-3 py-2 text-sm outline-none transition ${
    isDark
      ? 'border-slate-700/80 bg-slate-950 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500'
      : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-emerald-500'
  }`;

  const sortedAllSummaries = [...summaries].sort((a, b) => {
    const aSelected = selectedIds.has(a.asset.id) ? 0 : 1;
    const bSelected = selectedIds.has(b.asset.id) ? 0 : 1;
    if (aSelected !== bSelected) return aSelected - bSelected;
    return b.displayValue - a.displayValue;
  });

  const groupTotalPositive = currentMembers
    .filter((m) => m.asset.type !== 'liability')
    .reduce((sum, m) => sum + m.displayValue, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div
        className={`max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border shadow-2xl ${
          isDark
            ? 'border-slate-800 bg-slate-900 text-slate-100'
            : 'border-slate-200 bg-white text-slate-900'
        }`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800/60 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: `${color}22`, color }}
            >
              {renderGroupIcon(icon, 'h-5 w-5')}
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold">
                {group ? group.name : 'Create Asset Group / Wrapper'}
              </h3>
              <p className="text-xs text-slate-400">
                {group
                  ? `${currentMembers.length} ${currentMembers.length === 1 ? 'position' : 'positions'} grouped together — values sum automatically`
                  : 'Group funds or assets (e.g. a fund-based insurance policy) to see their combined total'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {/* Existing group overview KPIs + chart + breakdown */}
          {group && groupSummary && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div
                  className={`rounded-xl border p-3.5 ${
                    isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="text-[11px] text-slate-400">Combined Value</div>
                  <div className="mt-1 text-base font-bold tabular-nums">
                    {formatMoney(groupSummary.displayValue, currency, { decimals: 0 })}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {currentMembers.length}{' '}
                    {currentMembers.length === 1 ? 'position' : 'positions'}
                  </div>
                </div>

                <div
                  className={`rounded-xl border p-3.5 ${
                    isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="text-[11px] text-slate-400">Return ({range})</div>
                  <div
                    className={`mt-1 text-base font-bold tabular-nums ${
                      groupSummary.periodChangePct === null
                        ? ''
                        : groupSummary.periodChangePct >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {formatPercent(groupSummary.periodChangePct, { showSign: true })}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {groupSummary.periodChangeAbs !== null
                      ? formatMoney(groupSummary.periodChangeAbs, currency, {
                          showSign: true,
                          decimals: 0,
                        })
                      : '—'}
                  </div>
                </div>

                <div
                  className={`rounded-xl border p-3.5 ${
                    isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="text-[11px] text-slate-400">Total Gain</div>
                  <div
                    className={`mt-1 text-base font-bold tabular-nums ${
                      groupSummary.totalGainPct === null
                        ? ''
                        : groupSummary.totalGainPct >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {formatPercent(groupSummary.totalGainPct, { showSign: true })}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {groupSummary.totalGainAbs !== null
                      ? formatMoney(groupSummary.totalGainAbs, currency, {
                          showSign: true,
                          decimals: 0,
                        })
                      : 'Optional cost basis'}
                  </div>
                </div>

                <div
                  className={`rounded-xl border p-3.5 ${
                    isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="text-[11px] text-slate-400">Portfolio Weight</div>
                  <div className="mt-1 text-base font-bold tabular-nums">
                    {groupSummary.weightPct.toFixed(1)}%
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {groupSummary.annualizedReturnPct !== null
                      ? `CAGR ${formatPercent(groupSummary.annualizedReturnPct, { showSign: true })}`
                      : 'Combined share'}
                  </div>
                </div>
              </div>

              {chartData.length >= 2 && (
                <div
                  className={`rounded-xl border p-4 ${
                    isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between text-xs">
                    <span className="font-semibold">Combined Value History ({range})</span>
                    <span className="text-slate-400">
                      {formatDateShort(chartData[0].date)} →{' '}
                      {formatDateShort(chartData[chartData.length - 1].date)}
                    </span>
                  </div>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="groupDetailGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={color} stopOpacity={0.35} />
                            <stop offset="100%" stopColor={color} stopOpacity={0} />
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
                              </div>
                            );
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="value"
                          stroke={color}
                          strokeWidth={2.2}
                          fill="url(#groupDetailGrad)"
                          dot={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Contained positions breakdown */}
              <div
                className={`rounded-xl border p-4 ${
                  isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">
                    Contained Positions ({currentMembers.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onAddAssetToGroup(group.id);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-400 transition hover:bg-emerald-500/25"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add New Position
                  </button>
                </div>

                {currentMembers.length > 0 ? (
                  <div className="divide-y divide-slate-800/50 text-xs">
                    {currentMembers.map((m) => {
                      const shareOfGroup =
                        groupTotalPositive > 0
                          ? (m.displayValue / groupTotalPositive) * 100
                          : 0;
                      const badge = formatTickerBadge(m.asset.ticker);
                      return (
                        <button
                          key={m.asset.id}
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectAsset(m.asset.id);
                          }}
                          className={`flex w-full items-center justify-between gap-3 py-2.5 text-left transition ${
                            isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-100'
                          } rounded-lg px-2 -mx-2`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{
                                  backgroundColor:
                                    m.asset.color || ASSET_TYPE_META[m.asset.type].color,
                                }}
                              />
                              <span className="truncate font-semibold">{m.asset.name}</span>
                              {badge && (
                                <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-400">
                                  {badge}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-3 tabular-nums">
                            {m.periodChangePct !== null && (
                              <span
                                className={`text-[11px] font-semibold ${
                                  m.periodChangePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {formatPercent(m.periodChangePct, { showSign: true })}
                              </span>
                            )}
                            <span className="font-bold">
                              {formatMoney(m.displayValue, currency, { decimals: 0 })}
                            </span>
                            <span className="w-11 text-right text-slate-400">
                              {shareOfGroup.toFixed(1)}%
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    No positions assigned yet. Select existing positions below or add a new fund into this group.
                  </p>
                )}
              </div>
            </>
          )}

          {/* Create / Edit Group Form */}
          <form
            onSubmit={handleSubmit}
            className={`space-y-4 ${group ? 'border-t border-slate-800/60 pt-5' : ''}`}
          >
            {group && (
              <div className="text-xs font-bold tracking-wider text-slate-400 uppercase">
                Group Settings &amp; Members
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">
                  Group Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Fondspolice, Allianz Rentenversicherung"
                  className={inputClass}
                  autoFocus={!group}
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">
                  Provider / Subtitle (optional)
                </label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="e.g. Provinzial • Versicherungs-Mantel"
                  className={inputClass}
                />
              </div>
            </div>

            {/* Icon & Color pickers */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">Icon</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {ICON_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setIcon(opt.id)}
                      className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-[11px] font-medium transition ${
                        icon === opt.id
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                          : isDark
                            ? 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {renderGroupIcon(opt.id, 'h-4 w-4')}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">Color</label>
                <div className="flex flex-wrap items-center gap-2 pt-1.5">
                  {CHART_PALETTE.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setColor(swatch)}
                      className={`flex h-7 w-7 items-center justify-center rounded-full transition ${
                        color === swatch
                          ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: swatch }}
                      title={swatch}
                    >
                      {color === swatch && <Check className="h-3.5 w-3.5 text-slate-950 stroke-[3]" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Member selection */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">
                Positions in this Group ({selectedIds.size} selected)
              </label>
              {sortedAllSummaries.length > 0 ? (
                <div
                  className={`max-h-48 divide-y overflow-y-auto rounded-xl border ${
                    isDark
                      ? 'border-slate-800 bg-slate-950/60 divide-slate-800/60'
                      : 'border-slate-200 bg-slate-50 divide-slate-200'
                  }`}
                >
                  {sortedAllSummaries.map((s) => {
                    const checked = selectedIds.has(s.asset.id);
                    const otherGroupName =
                      s.asset.groupId && s.asset.groupId !== group?.id
                        ? groupNameById.get(s.asset.groupId)
                        : null;
                    const meta = ASSET_TYPE_META[s.asset.type];
                    return (
                      <label
                        key={s.asset.id}
                        className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition ${
                          isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAsset(s.asset.id)}
                            className="h-4 w-4 rounded border-slate-600 text-emerald-500 focus:ring-emerald-500"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-medium">{s.asset.name}</span>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${meta.bgClass} ${meta.textClass}`}
                              >
                                {meta.shortLabel}
                              </span>
                            </div>
                            {otherGroupName && (
                              <div className="text-[10px] text-amber-400">
                                Currently in &ldquo;{otherGroupName}&rdquo; — checking moves it here
                              </div>
                            )}
                          </div>
                        </div>
                        <span className="shrink-0 font-semibold tabular-nums">
                          {formatMoney(s.displayValue, currency, { decimals: 0 })}
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  No assets in your portfolio yet. You can create the group now and add funds into it afterwards.
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">
                Notes (optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Steuerbegünstigter Versicherungsmantel, 5 aktive Fonds"
                className={inputClass}
              />
            </div>

            {formError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {formError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              {group ? (
                !confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-400 transition hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Group
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-rose-400">
                      Ungroup assets &amp; delete?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteGroup(group.id);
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
                )
              ) : (
                <div />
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
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                >
                  <Save className="h-3.5 w-3.5" />
                  {group ? 'Save Group' : 'Create Group'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
