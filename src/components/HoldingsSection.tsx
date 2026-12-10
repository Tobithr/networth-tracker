import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  BarChart3,
  Briefcase,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  FolderPlus,
  Globe,
  Plus,
  Shield,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  AssetGroup,
  AssetPerformanceSummary,
  AssetType,
  CurrencyCode,
  GroupPerformanceSummary,
  TimeRange,
} from '../types';
import { computeGroupSummary, isMarketTrackedAsset } from '../lib/analytics';
import {
  ASSET_TYPE_META,
  formatCurrencyRaw,
  formatDateShort,
  formatGoldWeight,
  formatMoney,
  formatPercent,
  formatShares,
  formatTickerBadge,
} from '../lib/format';
import { renderGroupIcon } from './GroupModal';

interface HoldingsSectionProps {
  summaries: AssetPerformanceSummary[];
  groups: AssetGroup[];
  currency: CurrencyCode;
  range: TimeRange;
  theme: 'dark' | 'light';
  onSelectAsset: (assetId: string) => void;
  onQuickUpdate: (assetId: string) => void;
  onAddAsset: (defaultType?: AssetType) => void;
  onCreateGroup: () => void;
  onEditGroup: (groupId: string) => void;
  onAddAssetToGroup: (groupId: string, defaultType?: AssetType) => void;
}

type FilterTab = 'all' | 'etf' | 'fund' | 'gold' | 'insurance' | 'cash_other';
type SortKey = 'value' | 'return' | 'name';

type TableRowItem =
  | {
      kind: 'group';
      groupSummary: GroupPerformanceSummary;
      totalMemberCount: number;
      sortValue: number;
      sortReturn: number;
      sortName: string;
    }
  | {
      kind: 'asset';
      summary: AssetPerformanceSummary;
      sortValue: number;
      sortReturn: number;
      sortName: string;
    };

const EXPANDED_STORAGE_KEY = 'networth_expanded_groups';

function loadExpandedGroups(): Set<string> {
  try {
    const raw = localStorage.getItem(EXPANDED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((x): x is string => typeof x === 'string'));
    }
  } catch {
    // ignore storage errors
  }
  return new Set();
}

function formatGroupCountBadge(
  members: AssetPerformanceSummary[],
  totalMemberCount: number
): string {
  const n = members.length;
  if (n === 0) return '0 positions';
  if (n !== totalMemberCount) {
    return `${n} / ${totalMemberCount} shown`;
  }
  const uniqueTypes = new Set(members.map((m) => m.asset.type));
  if (uniqueTypes.size === 1) {
    const onlyType = members[0].asset.type;
    if (onlyType === 'fund') return `${n} ${n === 1 ? 'Fonds' : 'Fonds'}`;
    if (onlyType === 'etf') return `${n} ${n === 1 ? 'ETF' : 'ETFs'}`;
    if (onlyType === 'gold') return `${n} Gold`;
    if (onlyType === 'insurance') return `${n} ${n === 1 ? 'Policy' : 'Policies'}`;
  }
  return `${n} ${n === 1 ? 'position' : 'positions'}`;
}

export function HoldingsSection({
  summaries,
  groups,
  currency,
  range,
  theme,
  onSelectAsset,
  onQuickUpdate,
  onAddAsset,
  onCreateGroup,
  onEditGroup,
  onAddAssetToGroup,
}: HoldingsSectionProps) {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [sortBy, setSortBy] = useState<SortKey>('value');
  const [sortDesc, setSortDesc] = useState(true);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() =>
    loadExpandedGroups()
  );
  const isDark = theme === 'dark';

  useEffect(() => {
    try {
      localStorage.setItem(EXPANDED_STORAGE_KEY, JSON.stringify(Array.from(expandedGroups)));
    } catch {
      // ignore storage errors
    }
  }, [expandedGroups]);

  const toggleGroupExpand = (groupId: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const matchesFilter = (s: AssetPerformanceSummary, tab: FilterTab): boolean => {
    if (tab === 'all') return true;
    if (tab === 'etf') return s.asset.type === 'etf';
    if (tab === 'fund') return s.asset.type === 'fund';
    if (tab === 'gold') return s.asset.type === 'gold';
    if (tab === 'insurance') return s.asset.type === 'insurance';
    return s.asset.type === 'cash' || s.asset.type === 'other' || s.asset.type === 'liability';
  };

  const counts = useMemo(() => {
    return {
      all: summaries.length,
      etf: summaries.filter((s) => s.asset.type === 'etf').length,
      fund: summaries.filter((s) => s.asset.type === 'fund').length,
      gold: summaries.filter((s) => s.asset.type === 'gold').length,
      insurance: summaries.filter((s) => s.asset.type === 'insurance').length,
      cash_other: summaries.filter(
        (s) => s.asset.type === 'cash' || s.asset.type === 'other' || s.asset.type === 'liability'
      ).length,
    };
  }, [summaries]);

  const sortAssetList = (list: AssetPerformanceSummary[]) => {
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'value') {
        cmp = a.currentValue - b.currentValue;
      } else if (sortBy === 'return') {
        cmp = (a.periodChangePct ?? -99999) - (b.periodChangePct ?? -99999);
      } else {
        cmp = a.asset.name.localeCompare(b.asset.name);
      }
      return sortDesc ? -cmp : cmp;
    });
  };

  const rows: TableRowItem[] = useMemo(() => {
    const validGroupIds = new Set(groups.map((g) => g.id));

    // Count total members per group (unfiltered)
    const totalCountByGroup = new Map<string, number>();
    for (const s of summaries) {
      if (s.asset.groupId && validGroupIds.has(s.asset.groupId)) {
        totalCountByGroup.set(
          s.asset.groupId,
          (totalCountByGroup.get(s.asset.groupId) || 0) + 1
        );
      }
    }

    const filteredSummaries = summaries.filter((s) => matchesFilter(s, filter));
    const filteredByGroup = new Map<string, AssetPerformanceSummary[]>();
    const standalone: AssetPerformanceSummary[] = [];

    for (const s of filteredSummaries) {
      if (s.asset.groupId && validGroupIds.has(s.asset.groupId)) {
        const list = filteredByGroup.get(s.asset.groupId) || [];
        list.push(s);
        filteredByGroup.set(s.asset.groupId, list);
      } else {
        standalone.push(s);
      }
    }

    const items: TableRowItem[] = [];

    for (const group of groups) {
      const members = filteredByGroup.get(group.id) || [];
      // In 'all' tab show even empty groups so newly created groups are visible immediately;
      // in specific category tabs only show groups with at least 1 matching asset.
      if (filter !== 'all' && members.length === 0) continue;
      const sortedMembers = sortAssetList(members);
      const groupSummary = computeGroupSummary(group, sortedMembers);
      items.push({
        kind: 'group',
        groupSummary,
        totalMemberCount: totalCountByGroup.get(group.id) || 0,
        sortValue: groupSummary.currentValue,
        sortReturn: groupSummary.periodChangePct ?? -99999,
        sortName: group.name,
      });
    }

    for (const s of standalone) {
      items.push({
        kind: 'asset',
        summary: s,
        sortValue: s.currentValue,
        sortReturn: s.periodChangePct ?? -99999,
        sortName: s.asset.name,
      });
    }

    return items.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'value') {
        cmp = a.sortValue - b.sortValue;
      } else if (sortBy === 'return') {
        cmp = a.sortReturn - b.sortReturn;
      } else {
        cmp = a.sortName.localeCompare(b.sortName);
      }
      return sortDesc ? -cmp : cmp;
    });
  }, [summaries, groups, filter, sortBy, sortDesc]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDesc((d) => !d);
    } else {
      setSortBy(key);
      setSortDesc(key !== 'name');
    }
  };

  const renderTypeIcon = (type: AssetType) => {
    switch (type) {
      case 'etf':
        return <TrendingUp className="h-4 w-4 text-emerald-400" />;
      case 'fund':
        return <Briefcase className="h-4 w-4 text-purple-400" />;
      case 'gold':
        return <Coins className="h-4 w-4 text-yellow-400" />;
      case 'insurance':
        return <Shield className="h-4 w-4 text-indigo-400" />;
      default:
        return <Wallet className="h-4 w-4 text-sky-400" />;
    }
  };

  const renderAssetRow = (
    s: AssetPerformanceSummary,
    nested?: { groupColor: string; groupTotalPositive: number }
  ) => {
    const meta = ASSET_TYPE_META[s.asset.type];
    const isLiability = s.asset.type === 'liability';
    const isLive = isMarketTrackedAsset(s.asset);
    const badge = formatTickerBadge(s.asset.ticker);
    const shareOfGroup =
      nested && nested.groupTotalPositive > 0 && !isLiability
        ? (s.displayValue / nested.groupTotalPositive) * 100
        : null;

    return (
      <tr
        key={s.asset.id}
        onClick={() => onSelectAsset(s.asset.id)}
        style={
          nested
            ? { boxShadow: `inset 3px 0 0 ${nested.groupColor}` }
            : undefined
        }
        className={`group cursor-pointer transition ${
          nested
            ? isDark
              ? 'bg-slate-950/45 hover:bg-slate-800/45'
              : 'bg-slate-50/75 hover:bg-slate-100/80'
            : isDark
              ? 'hover:bg-slate-800/40'
              : 'hover:bg-slate-50'
        }`}
      >
        {/* Name & Badges */}
        <td
          className={`py-3.5 pr-3 ${
            nested ? 'pl-11 sm:pl-14' : 'pl-5 sm:pl-6'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex shrink-0 items-center justify-center rounded-xl ${
                nested ? 'h-8 w-8' : 'h-9 w-9'
              } ${meta.bgClass}`}
            >
              {renderTypeIcon(s.asset.type)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`truncate ${nested ? 'font-medium' : 'font-semibold'}`}>
                  {s.asset.name}
                </span>
                {badge && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide ${meta.bgClass} ${meta.textClass}`}
                  >
                    {badge}
                  </span>
                )}
                {s.updateStatus === 'overdue' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
                    <AlertCircle className="h-3 w-3" />
                    Annual update due
                  </span>
                )}
                {s.updateStatus === 'due_soon' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-400">
                    <Clock className="h-3 w-3" />
                    Update due soon
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>{meta.label}</span>
                {(s.asset.type === 'etf' || s.asset.type === 'fund') && (
                  <>
                    <span>•</span>
                    <span className="tabular-nums">{formatShares(s.asset.shares)} shares</span>
                  </>
                )}
                {s.asset.type === 'gold' && (
                  <>
                    <span>•</span>
                    <span className="tabular-nums">
                      {formatGoldWeight(s.asset.goldWeight, s.asset.goldUnit)}
                    </span>
                  </>
                )}
                {s.asset.provider && (
                  <>
                    <span>•</span>
                    <span>{s.asset.provider}</span>
                  </>
                )}
                {s.asset.isin && s.asset.isin !== badge && (
                  <>
                    <span className="hidden sm:inline">•</span>
                    <span className="hidden font-mono text-[11px] sm:inline">
                      {s.asset.isin}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        </td>

        {/* Live Price or Last Valuation Date */}
        <td className="hidden px-3 py-3.5 text-xs md:table-cell">
          {isLive ? (
            <div>
              <div className="flex items-center gap-1.5 font-medium tabular-nums">
                {s.hasLiveQuote ? (
                  <>
                    <Globe className={`h-3 w-3 ${meta.textClass}`} />
                    <span>
                      {formatCurrencyRaw(s.nativePrice, s.nativeCurrency || currency)}
                      {s.asset.type === 'gold' ? '/g' : ''}
                    </span>
                    {s.dayChangePct != null && (
                      <span
                        className={`text-[11px] ${
                          s.dayChangePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        ({formatPercent(s.dayChangePct, { showSign: true })})
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-amber-400">
                    {s.quoteError ? 'Quote unavailable' : 'Syncing…'}
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {s.quoteStale
                  ? 'Cached price (offline)'
                  : s.lastUpdatedDate
                    ? `Auto • ${formatDateShort(s.lastUpdatedDate)}`
                    : 'Auto online price'}
              </div>
            </div>
          ) : (
            <div>
              <div className="font-medium text-slate-300">
                {formatDateShort(s.lastUpdatedDate)}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {s.asset.valuations?.length || 0}{' '}
                {(s.asset.valuations?.length || 0) === 1 ? 'valuation' : 'valuations'}
              </div>
            </div>
          )}
        </td>

        {/* Current Value */}
        <td className="px-3 py-3.5 text-right tabular-nums">
          <div className={`font-semibold ${isLiability ? 'text-rose-400' : ''}`}>
            {isLiability ? '−' : ''}
            {formatMoney(s.displayValue, currency, { decimals: 0 })}
          </div>
          {s.totalGainPct !== null && !isLiability && (
            <div
              className={`mt-0.5 text-[11px] ${
                s.totalGainPct >= 0 ? 'text-emerald-400/90' : 'text-rose-400/90'
              }`}
            >
              {formatPercent(s.totalGainPct, { showSign: true })} total
            </div>
          )}
        </td>

        {/* Period Performance */}
        <td className="px-3 py-3.5 text-right tabular-nums">
          {s.periodChangePct !== null && !isLiability ? (
            <div>
              <span
                className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${
                  s.periodChangePct >= 0
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-rose-500/15 text-rose-400'
                }`}
              >
                {formatPercent(s.periodChangePct, { showSign: true })}
              </span>
              {s.periodChangeAbs !== null && (
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {formatMoney(s.periodChangeAbs, currency, {
                    showSign: true,
                    decimals: 0,
                  })}
                </div>
              )}
              {s.isLastStatementPeriod && s.periodBasisLabel && (
                <div
                  className="mt-0.5 text-[10px] text-indigo-400/80"
                  title={
                    s.periodStartDate && s.periodEndDate
                      ? `Latest annual report period: ${formatDateShort(s.periodStartDate)} → ${formatDateShort(s.periodEndDate)}`
                      : undefined
                  }
                >
                  {s.periodBasisLabel}
                </div>
              )}
            </div>
          ) : (
            <div className="text-right">
              <span className="text-xs text-slate-500">—</span>
              {s.periodBasisLabel && !isLiability && (
                <div className="mt-0.5 text-[10px] text-slate-500">
                  {s.periodBasisLabel}
                </div>
              )}
            </div>
          )}
        </td>

        {/* Weight */}
        <td className="hidden px-3 py-3.5 text-right tabular-nums lg:table-cell">
          {!isLiability ? (
            <div className="flex flex-col items-end gap-1">
              <span className="text-xs font-medium">{s.weightPct.toFixed(1)}%</span>
              {shareOfGroup !== null ? (
                <span className="text-[10px] text-slate-500">
                  {shareOfGroup.toFixed(0)}% of group
                </span>
              ) : (
                <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, s.weightPct)}%`,
                      backgroundColor: s.asset.color || meta.color,
                    }}
                  />
                </div>
              )}
            </div>
          ) : (
            <span className="text-xs text-slate-500">Debt</span>
          )}
        </td>

        {/* Quick Actions */}
        <td className="py-3.5 pl-3 pr-5 text-right sm:pr-6">
          <div className="inline-flex items-center gap-1.5">
            {!isLive && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickUpdate(s.asset.id);
                }}
                title="Log new valuation"
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  s.updateStatus === 'overdue'
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                    : isDark
                      ? 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Update</span>
              </button>
            )}
            <ChevronRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-slate-300" />
          </div>
        </td>
      </tr>
    );
  };

  const tabs: [FilterTab, string][] = [
    ['all', `All (${counts.all})`],
    ['etf', `ETFs (${counts.etf})`],
    ['fund', `Fonds (${counts.fund})`],
    ['gold', `Gold (${counts.gold})`],
    ['insurance', `Insurances (${counts.insurance})`],
    ['cash_other', `Cash & Other (${counts.cash_other})`],
  ];

  return (
    <div
      className={`rounded-2xl border ${
        isDark ? 'border-slate-800/80 bg-slate-900/70' : 'border-slate-200 bg-white shadow-xs'
      }`}
    >
      {/* Header & Filter Tabs */}
      <div className="flex flex-col gap-3 border-b border-slate-800/60 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Holdings &amp; Policies</h2>
          <p className="text-xs text-slate-400">
            Click any position for details, or group funds together (e.g. inside an insurance wrapper)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex flex-wrap rounded-lg p-0.5 text-xs ${
              isDark
                ? 'bg-slate-950/90 border border-slate-800'
                : 'bg-slate-100 border border-slate-200'
            }`}
          >
            {tabs.map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  filter === key
                    ? isDark
                      ? 'bg-slate-800 text-white'
                      : 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onCreateGroup}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              isDark
                ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25'
                : 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
            }`}
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>New Group</span>
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr
              className={`border-b text-[11px] font-semibold tracking-wider text-slate-400 uppercase ${
                isDark ? 'border-slate-800/60' : 'border-slate-200'
              }`}
            >
              <th className="py-3 pl-5 pr-3 sm:pl-6">
                <button
                  onClick={() => toggleSort('name')}
                  className="inline-flex items-center gap-1 hover:text-slate-200"
                >
                  Asset
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="hidden px-3 py-3 md:table-cell">Price / Last Updated</th>
              <th className="px-3 py-3 text-right">
                <button
                  onClick={() => toggleSort('value')}
                  className="inline-flex items-center gap-1 hover:text-slate-200"
                >
                  Value
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-3 text-right">
                <button
                  onClick={() => toggleSort('return')}
                  className="inline-flex items-center gap-1 hover:text-slate-200"
                >
                  Perf ({range})
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="hidden px-3 py-3 text-right lg:table-cell">Weight</th>
              <th className="py-3 pl-3 pr-5 text-right sm:pr-6">Actions</th>
            </tr>
          </thead>

          <tbody className={`divide-y ${isDark ? 'divide-slate-800/50' : 'divide-slate-100'}`}>
            {rows.map((item) => {
              if (item.kind === 'asset') {
                return renderAssetRow(item.summary);
              }

              const { groupSummary, totalMemberCount } = item;
              const { group, members } = groupSummary;
              const isExpanded = expandedGroups.has(group.id);
              const groupColor = group.color || '#6366f1';
              const countBadge = formatGroupCountBadge(members, totalMemberCount);
              const groupTotalPositive = members
                .filter((m) => m.asset.type !== 'liability')
                .reduce((sum, m) => sum + m.displayValue, 0);
              const inferredAddType: AssetType =
                members.some((m) => m.asset.type === 'fund') || group.icon === 'shield'
                  ? 'fund'
                  : 'etf';

              return (
                <Fragment key={group.id}>
                  {/* Group Summary Row */}
                  <tr
                    onClick={() => toggleGroupExpand(group.id)}
                    style={{ boxShadow: `inset 3px 0 0 ${groupColor}` }}
                    className={`group cursor-pointer transition ${
                      isDark
                        ? isExpanded
                          ? 'bg-slate-800/50 hover:bg-slate-800/70'
                          : 'bg-slate-800/25 hover:bg-slate-800/45'
                        : isExpanded
                          ? 'bg-slate-100/80 hover:bg-slate-100'
                          : 'bg-slate-50/60 hover:bg-slate-100/70'
                    }`}
                  >
                    {/* Group Name & Expand Toggle */}
                    <td className="py-3.5 pl-4 pr-3 sm:pl-5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition group-hover:text-slate-200"
                          title={isExpanded ? 'Collapse group' : 'Expand group'}
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </span>
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                          style={{ backgroundColor: `${groupColor}22`, color: groupColor }}
                        >
                          {renderGroupIcon(group.icon, 'h-4 w-4')}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate font-semibold">{group.name}</span>
                            <span
                              className="rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide"
                              style={{ backgroundColor: `${groupColor}22`, color: groupColor }}
                            >
                              {countBadge}
                            </span>
                            {groupSummary.hasOverdue && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
                                <AlertCircle className="h-3 w-3" />
                                Update due
                              </span>
                            )}
                            {groupSummary.hasDueSoon && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-400">
                                <Clock className="h-3 w-3" />
                                Due soon
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                            <span>{group.subtitle || 'Grouped Summary'}</span>
                            <span>•</span>
                            <span className="text-slate-500">
                              {isExpanded ? 'Click to collapse' : 'Click to expand'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Group Status / Day Change */}
                    <td className="hidden px-3 py-3.5 text-xs md:table-cell">
                      {members.length === 0 ? (
                        <span className="text-slate-500">Empty group</span>
                      ) : groupSummary.allLive ? (
                        <div>
                          <div className="flex items-center gap-1.5 font-medium tabular-nums">
                            <Globe className="h-3 w-3" style={{ color: groupColor }} />
                            <span>Live sum</span>
                            {groupSummary.dayChangePct !== null && (
                              <span
                                className={`text-[11px] ${
                                  groupSummary.dayChangePct >= 0
                                    ? 'text-emerald-400'
                                    : 'text-rose-400'
                                }`}
                              >
                                ({formatPercent(groupSummary.dayChangePct, { showSign: true })})
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {groupSummary.lastUpdatedDate
                              ? `Auto • ${formatDateShort(groupSummary.lastUpdatedDate)}`
                              : 'Auto online prices'}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="font-medium text-slate-300">
                            {formatDateShort(groupSummary.lastUpdatedDate)}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            Combined total
                          </div>
                        </div>
                      )}
                    </td>

                    {/* Group Combined Value */}
                    <td className="px-3 py-3.5 text-right tabular-nums">
                      <div className="font-bold">
                        {formatMoney(groupSummary.displayValue, currency, { decimals: 0 })}
                      </div>
                      {groupSummary.totalGainPct !== null && (
                        <div
                          className={`mt-0.5 text-[11px] ${
                            groupSummary.totalGainPct >= 0
                              ? 'text-emerald-400/90'
                              : 'text-rose-400/90'
                          }`}
                        >
                          {formatPercent(groupSummary.totalGainPct, { showSign: true })} total
                        </div>
                      )}
                    </td>

                    {/* Group Combined Period Performance */}
                    <td className="px-3 py-3.5 text-right tabular-nums">
                      {groupSummary.periodChangePct !== null ? (
                        <div>
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${
                              groupSummary.periodChangePct >= 0
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : 'bg-rose-500/15 text-rose-400'
                            }`}
                          >
                            {formatPercent(groupSummary.periodChangePct, { showSign: true })}
                          </span>
                          {groupSummary.periodChangeAbs !== null && (
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              {formatMoney(groupSummary.periodChangeAbs, currency, {
                                showSign: true,
                                decimals: 0,
                              })}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">—</span>
                      )}
                    </td>

                    {/* Group Combined Weight */}
                    <td className="hidden px-3 py-3.5 text-right tabular-nums lg:table-cell">
                      <div className="flex flex-col items-end gap-1">
                        <span className="text-xs font-semibold">
                          {groupSummary.weightPct.toFixed(1)}%
                        </span>
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, groupSummary.weightPct)}%`,
                              backgroundColor: groupColor,
                            }}
                          />
                        </div>
                      </div>
                    </td>

                    {/* Group Quick Actions */}
                    <td className="py-3.5 pl-3 pr-5 text-right sm:pr-6">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAddAssetToGroup(group.id, inferredAddType);
                          }}
                          title="Add new position into this group"
                          className={`inline-flex items-center justify-center rounded-lg border p-1.5 text-xs transition ${
                            isDark
                              ? 'border-slate-700 bg-slate-800/80 text-slate-300 hover:border-emerald-500/50 hover:text-emerald-300'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-400 hover:text-emerald-600'
                          }`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditGroup(group.id);
                          }}
                          title="View group chart & edit members"
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                            isDark
                              ? 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <BarChart3 className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Details</span>
                        </button>
                      </div>
                    </td>
                  </tr>

                  {/* Expanded Child Rows */}
                  {isExpanded &&
                    (members.length > 0 ? (
                      members.map((m) =>
                        renderAssetRow(m, { groupColor, groupTotalPositive })
                      )
                    ) : (
                      <tr
                        style={{ boxShadow: `inset 3px 0 0 ${groupColor}` }}
                        className={isDark ? 'bg-slate-950/40' : 'bg-slate-50/75'}
                      >
                        <td
                          colSpan={6}
                          className="py-4 pl-14 pr-6 text-xs text-slate-400"
                        >
                          <div className="flex flex-wrap items-center gap-3">
                            <span>No positions in this group yet.</span>
                            <button
                              type="button"
                              onClick={() => onAddAssetToGroup(group.id, inferredAddType)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-400 transition hover:bg-emerald-500/25"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Add fund / asset
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditGroup(group.id)}
                              className="text-xs font-medium text-indigo-400 underline hover:text-indigo-300"
                            >
                              Assign existing positions
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </Fragment>
              );
            })}

            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-500">
                  <p>No assets in this category yet.</p>
                  <button
                    onClick={() =>
                      onAddAsset(
                        filter === 'all' || filter === 'cash_other' ? 'cash' : filter
                      )
                    }
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-400 transition hover:bg-emerald-500/25"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add one now
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
