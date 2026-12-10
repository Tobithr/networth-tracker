import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import type {
  Asset,
  AssetGroup,
  AssetType,
  ChangeRange,
  MarketDataState,
  Portfolio,
  PortfolioSettings,
  TimeRange,
  ValuationEntry,
} from './types';
import {
  fetchPortfolio,
  importPortfolio,
  savePortfolio,
  syncMarketData,
} from './lib/api';
import {
  buildComparisonSeries,
  buildGroupedComparisonSeries,
  buildNetWorthSeries,
  computeAssetSummaries,
  computeGroupSummary,
  computeNetWorthChange,
  getAssetMarketSymbol,
  isMarketTrackedAsset,
} from './lib/analytics';
import { createDemoPortfolio } from './lib/sampleData';
import { Header } from './components/Header';
import { KpiCards } from './components/KpiCards';
import { NetWorthChart } from './components/NetWorthChart';
import { PerformanceSection } from './components/PerformanceSection';
import { AllocationChart } from './components/AllocationChart';
import { HoldingsSection } from './components/HoldingsSection';
import { AddAssetModal } from './components/AddAssetModal';
import { AssetDetailModal } from './components/AssetDetailModal';
import { QuickValuationModal } from './components/QuickValuationModal';
import { SettingsModal } from './components/SettingsModal';
import { GroupModal } from './components/GroupModal';
import { EmptyState } from './components/EmptyState';

export default function App() {
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [market, setMarket] = useState<MarketDataState>({
    baseCurrency: 'EUR',
    quotes: {},
    fx: {},
    errors: {},
    syncedAt: null,
  });
  const [range, setRange] = useState<TimeRange>('1Y');
  const [changeRange, setChangeRange] = useState<ChangeRange>('1Y');
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addDefaultType, setAddDefaultType] = useState<AssetType>('etf');
  const [addDefaultGroupId, setAddDefaultGroupId] = useState<string | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [quickUpdateAssetId, setQuickUpdateAssetId] = useState<string | null>(null);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const lastSyncedKeyRef = useRef<string>('');

  // Load portfolio from local backend on startup
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await fetchPortfolio();
        if (!active) return;
        setPortfolio(data);
        setRange(data.settings.defaultRange || '1Y');
        setChangeRange(data.settings.changeRange || '1Y');
      } catch (err) {
        if (!active) return;
        setBannerError(
          err instanceof Error
            ? `Could not connect to local server: ${err.message}`
            : 'Could not load local portfolio'
        );
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Apply light/dark theme to <html>
  const theme = portfolio?.settings.theme ?? 'dark';
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
      document.body.className = 'bg-slate-50 text-slate-900 antialiased';
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
      document.body.className =
        'bg-slate-950 text-slate-100 antialiased selection:bg-emerald-500/30 selection:text-emerald-200';
    }
  }, [theme]);

  // Persist helper
  const persistPortfolio = useCallback(async (next: Portfolio) => {
    setPortfolio(next);
    setIsSaving(true);
    try {
      const saved = await savePortfolio(next);
      setPortfolio(saved);
    } catch (err) {
      setBannerError(err instanceof Error ? `Save failed: ${err.message}` : 'Save failed');
    } finally {
      setIsSaving(false);
    }
  }, []);

  // Extract all live-priced market symbols (ETFs, Fonds, Gold)
  const marketSymbols = useMemo(() => {
    if (!portfolio) return [];
    return Array.from(
      new Set(
        portfolio.assets
          .filter((a) => isMarketTrackedAsset(a))
          .map((a) => getAssetMarketSymbol(a))
          .filter(Boolean)
      )
    ).sort();
  }, [portfolio]);

  const currency = portfolio?.settings.currency ?? 'EUR';

  const runMarketSync = useCallback(
    async (symbols: string[], baseCurrency: PortfolioSettings['currency'], force = false) => {
      if (symbols.length === 0) return;
      setIsSyncing(true);
      try {
        const synced = await syncMarketData(symbols, baseCurrency, force);
        setMarket(synced);
        const errCount = Object.keys(synced.errors || {}).length;
        if (errCount > 0 && Object.keys(synced.quotes).length === 0) {
          setBannerError('Could not reach online market data right now. Showing last saved/cached data.');
        } else {
          setBannerError(null);
        }
      } catch (err) {
        setBannerError(
          err instanceof Error
            ? `Market sync error: ${err.message}`
            : 'Could not refresh live ETF prices'
        );
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  // Automatically sync whenever market-tracked assets or base currency change
  useEffect(() => {
    if (!portfolio || marketSymbols.length === 0) return;
    const syncKey = `${currency}:${marketSymbols.join(',')}`;
    if (syncKey === lastSyncedKeyRef.current) return;
    lastSyncedKeyRef.current = syncKey;
    runMarketSync(marketSymbols, currency, false);
  }, [portfolio, marketSymbols, currency, runMarketSync]);

  // Derived analytics
  const summaries = useMemo(() => {
    if (!portfolio) return [];
    return computeAssetSummaries(portfolio, market, range);
  }, [portfolio, market, range]);

  const netWorthSeries = useMemo(() => {
    if (!portfolio) return [];
    return buildNetWorthSeries(portfolio, market, range);
  }, [portfolio, market, range]);

  const netWorthChange = useMemo(() => {
    if (!portfolio) {
      return {
        range: changeRange,
        startTotal: null,
        endTotal: null,
        absChange: null,
        pctChange: null,
        startDate: null,
      };
    }
    return computeNetWorthChange(portfolio, market, changeRange);
  }, [portfolio, market, changeRange]);

  const groups = useMemo(() => portfolio?.groups || [], [portfolio]);

  const comparisonSeries = useMemo(() => {
    if (!portfolio) return [];
    return buildComparisonSeries(portfolio, market, range);
  }, [portfolio, market, range]);

  const groupedComparisonSeries = useMemo(() => {
    if (!portfolio || groups.length === 0) return [];
    return buildGroupedComparisonSeries(portfolio, market, range);
  }, [portfolio, groups.length, market, range]);

  const groupSummaries = useMemo(() => {
    return groups.map((group) => {
      const members = summaries.filter(
        (s) => s.asset.groupId === group.id && s.asset.type !== 'liability'
      );
      return computeGroupSummary(group, members);
    });
  }, [groups, summaries]);

  const editingGroup = useMemo(
    () => (editingGroupId ? groups.find((g) => g.id === editingGroupId) || null : null),
    [groups, editingGroupId]
  );

  const selectedSummary = useMemo(
    () => summaries.find((s) => s.asset.id === selectedAssetId) || null,
    [summaries, selectedAssetId]
  );

  const quickUpdateAsset = useMemo(
    () => portfolio?.assets.find((a) => a.id === quickUpdateAssetId) || null,
    [portfolio, quickUpdateAssetId]
  );

  // Handlers
  const handleAddAsset = (asset: Asset) => {
    if (!portfolio) return;
    const next: Portfolio = {
      ...portfolio,
      isDemo: false,
      assets: [...portfolio.assets, asset],
    };
    persistPortfolio(next);
  };

  const handleUpdateAsset = (updated: Asset) => {
    if (!portfolio) return;
    const next: Portfolio = {
      ...portfolio,
      assets: portfolio.assets.map((a) => (a.id === updated.id ? updated : a)),
    };
    persistPortfolio(next);
  };

  const handleDeleteAsset = (assetId: string) => {
    if (!portfolio) return;
    const next: Portfolio = {
      ...portfolio,
      assets: portfolio.assets.filter((a) => a.id !== assetId),
    };
    persistPortfolio(next);
  };

  const handleSaveGroup = (group: AssetGroup, memberAssetIds: string[]) => {
    if (!portfolio) return;
    const existingGroups = portfolio.groups || [];
    const exists = existingGroups.some((g) => g.id === group.id);
    const nextGroups = exists
      ? existingGroups.map((g) => (g.id === group.id ? group : g))
      : [...existingGroups, group];

    const memberSet = new Set(memberAssetIds);
    const nextAssets = portfolio.assets.map((asset) => {
      if (memberSet.has(asset.id)) {
        return { ...asset, groupId: group.id };
      }
      if (asset.groupId === group.id) {
        const { groupId: _removed, ...rest } = asset;
        return rest;
      }
      return asset;
    });

    persistPortfolio({
      ...portfolio,
      isDemo: false,
      groups: nextGroups,
      assets: nextAssets,
    });
  };

  const handleDeleteGroup = (groupId: string) => {
    if (!portfolio) return;
    const nextGroups = (portfolio.groups || []).filter((g) => g.id !== groupId);
    const nextAssets = portfolio.assets.map((asset) => {
      if (asset.groupId !== groupId) return asset;
      const { groupId: _removed, ...rest } = asset;
      return rest;
    });
    persistPortfolio({
      ...portfolio,
      groups: nextGroups,
      assets: nextAssets,
    });
  };

  const handleSaveQuickValuation = (assetId: string, entry: ValuationEntry) => {
    if (!portfolio) return;
    const next: Portfolio = {
      ...portfolio,
      assets: portfolio.assets.map((a) => {
        if (a.id !== assetId) return a;
        const vals = [...(a.valuations || []), entry].sort((x, y) =>
          x.date.localeCompare(y.date)
        );
        return { ...a, valuations: vals };
      }),
    };
    persistPortfolio(next);
  };

  const handleUpdateSettings = (patch: Partial<PortfolioSettings>) => {
    if (!portfolio) return;
    const next: Portfolio = {
      ...portfolio,
      settings: { ...portfolio.settings, ...patch },
    };
    persistPortfolio(next);
  };

  const handleLoadDemo = () => {
    const demo = createDemoPortfolio();
    if (portfolio) {
      demo.settings.theme = portfolio.settings.theme;
    }
    lastSyncedKeyRef.current = '';
    persistPortfolio(demo);
  };

  const handleClearAll = () => {
    if (!portfolio) return;
    const next: Portfolio = {
      ...portfolio,
      isDemo: false,
      groups: [],
      assets: [],
    };
    lastSyncedKeyRef.current = '';
    persistPortfolio(next);
  };

  const handleImportFile = async (data: unknown) => {
    const imported = await importPortfolio(data);
    lastSyncedKeyRef.current = '';
    setPortfolio(imported);
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        <div className="flex items-center gap-3 text-sm">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
          Loading your local portfolio…
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-16">
      <Header
        currency={currency}
        theme={theme}
        isDemo={Boolean(portfolio?.isDemo)}
        isSyncing={isSyncing}
        isSaving={isSaving}
        syncedAt={market.syncedAt}
        lastSavedAt={portfolio?.updatedAt ?? null}
        hasEtfs={marketSymbols.length > 0}
        onRefreshPrices={() => runMarketSync(marketSymbols, currency, true)}
        onAddAsset={() => {
          setAddDefaultType('etf');
          setAddDefaultGroupId(null);
          setAddModalOpen(true);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleTheme={() =>
          handleUpdateSettings({ theme: theme === 'dark' ? 'light' : 'dark' })
        }
        onClearDemo={handleClearAll}
      />

      <main className="mx-auto max-w-7xl space-y-5 px-4 pt-6 sm:px-6">
        {bannerError && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{bannerError}</span>
            </div>
            <button
              onClick={() => setBannerError(null)}
              className="text-amber-200 underline hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {!portfolio || portfolio.assets.length === 0 ? (
          <EmptyState
            theme={theme}
            onAddAsset={(type) => {
              setAddDefaultType(type);
              setAddDefaultGroupId(null);
              setAddModalOpen(true);
            }}
            onLoadDemo={handleLoadDemo}
          />
        ) : (
          <>
            {/* Top KPI Cards */}
            <KpiCards
              summaries={summaries}
              changeSummary={netWorthChange}
              changeRange={changeRange}
              currency={currency}
              range={range}
              theme={theme}
              onChangeRange={(nextRange) => {
                setChangeRange(nextRange);
                handleUpdateSettings({ changeRange: nextRange });
              }}
              onSelectAsset={(id) => setSelectedAssetId(id)}
            />

            {/* Main Net Worth Chart + Allocation */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <NetWorthChart
                  series={netWorthSeries}
                  range={range}
                  currency={currency}
                  theme={theme}
                  onChangeRange={(nextRange) => {
                    setRange(nextRange);
                    handleUpdateSettings({ defaultRange: nextRange });
                  }}
                />
              </div>
              <div className="lg:col-span-4">
                <AllocationChart
                  summaries={summaries}
                  groups={groups}
                  currency={currency}
                  theme={theme}
                  onSelectAsset={(id) => setSelectedAssetId(id)}
                  onSelectGroup={(gid) => {
                    setEditingGroupId(gid);
                    setGroupModalOpen(true);
                  }}
                />
              </div>
            </div>

            {/* Performance Comparison ("What performed how in the last year") */}
            <PerformanceSection
              summaries={summaries}
              groups={groups}
              groupSummaries={groupSummaries}
              comparisonSeries={comparisonSeries}
              groupedComparisonSeries={groupedComparisonSeries}
              range={range}
              currency={currency}
              theme={theme}
              onSelectAsset={(id) => setSelectedAssetId(id)}
              onSelectGroup={(gid) => {
                setEditingGroupId(gid);
                setGroupModalOpen(true);
              }}
            />

            {/* Holdings & Annual Insurance Table */}
            <HoldingsSection
              summaries={summaries}
              groups={groups}
              currency={currency}
              range={range}
              theme={theme}
              onSelectAsset={(id) => setSelectedAssetId(id)}
              onQuickUpdate={(id) => setQuickUpdateAssetId(id)}
              onAddAsset={(type) => {
                setAddDefaultType(type || 'etf');
                setAddDefaultGroupId(null);
                setAddModalOpen(true);
              }}
              onCreateGroup={() => {
                setEditingGroupId(null);
                setGroupModalOpen(true);
              }}
              onEditGroup={(gid) => {
                setEditingGroupId(gid);
                setGroupModalOpen(true);
              }}
              onAddAssetToGroup={(gid, type) => {
                setAddDefaultType(type || 'fund');
                setAddDefaultGroupId(gid);
                setAddModalOpen(true);
              }}
            />
          </>
        )}
      </main>

      {/* Modals */}
      <AddAssetModal
        isOpen={addModalOpen}
        defaultType={addDefaultType}
        defaultGroupId={addDefaultGroupId}
        groups={groups}
        currency={currency}
        existingCount={portfolio?.assets.length ?? 0}
        theme={theme}
        onClose={() => {
          setAddModalOpen(false);
          setAddDefaultGroupId(null);
        }}
        onAdd={handleAddAsset}
      />

      <AssetDetailModal
        key={selectedAssetId || 'none'}
        summary={selectedSummary}
        groups={groups}
        market={market}
        currency={currency}
        range={range}
        theme={theme}
        onClose={() => setSelectedAssetId(null)}
        onUpdateAsset={handleUpdateAsset}
        onDeleteAsset={handleDeleteAsset}
      />

      {portfolio && (
        <GroupModal
          key={`${groupModalOpen ? 'open' : 'closed'}-${editingGroupId || 'new'}`}
          isOpen={groupModalOpen}
          group={editingGroup}
          portfolio={portfolio}
          summaries={summaries}
          market={market}
          currency={currency}
          range={range}
          theme={theme}
          onClose={() => {
            setGroupModalOpen(false);
            setEditingGroupId(null);
          }}
          onSaveGroup={handleSaveGroup}
          onDeleteGroup={handleDeleteGroup}
          onSelectAsset={(id) => setSelectedAssetId(id)}
          onAddAssetToGroup={(gid) => {
            setAddDefaultType('fund');
            setAddDefaultGroupId(gid);
            setAddModalOpen(true);
          }}
        />
      )}

      <QuickValuationModal
        asset={quickUpdateAsset}
        currency={currency}
        theme={theme}
        onClose={() => setQuickUpdateAssetId(null)}
        onSaveValuation={handleSaveQuickValuation}
      />

      {portfolio && (
        <SettingsModal
          isOpen={settingsOpen}
          settings={portfolio.settings}
          onClose={() => setSettingsOpen(false)}
          onUpdateSettings={handleUpdateSettings}
          onImportFile={handleImportFile}
          onLoadDemo={handleLoadDemo}
          onClearAll={handleClearAll}
        />
      )}
    </div>
  );
}
