import { useEffect, useState } from 'react';
import {
  Briefcase,
  Check,
  Coins,
  Loader2,
  Plus,
  Search,
  Shield,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Asset,
  AssetGroup,
  AssetType,
  CurrencyCode,
  GoldUnit,
  MarketQuote,
  SecuritySearchResult,
  ValuationEntry,
} from '../types';
import { GOLD_SYMBOL, TROY_OZ_TO_GRAMS } from '../types';
import { fetchQuote, searchSecurities } from '../lib/api';
import {
  ASSET_TYPE_META,
  CHART_PALETTE,
  formatCurrencyRaw,
  formatMoney,
  formatTickerBadge,
  todayIso,
} from '../lib/format';

interface AddAssetModalProps {
  isOpen: boolean;
  defaultType?: AssetType;
  defaultGroupId?: string | null;
  groups: AssetGroup[];
  currency: CurrencyCode;
  existingCount: number;
  theme: 'dark' | 'light';
  onClose: () => void;
  onAdd: (asset: Asset) => void;
}

const TABS: { type: AssetType; label: string }[] = [
  { type: 'etf', label: 'ETF / Stock' },
  { type: 'fund', label: 'Fonds' },
  { type: 'gold', label: 'Gold' },
  { type: 'insurance', label: 'Insurance' },
  { type: 'cash', label: 'Cash' },
  { type: 'other', label: 'Other' },
  { type: 'liability', label: 'Liability' },
];

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function oneYearAgoIso(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function AddAssetModal({
  isOpen,
  defaultType = 'etf',
  defaultGroupId = null,
  groups,
  currency,
  existingCount,
  theme,
  onClose,
  onAdd,
}: AddAssetModalProps) {
  const [type, setType] = useState<AssetType>(defaultType);
  const [groupId, setGroupId] = useState<string>(defaultGroupId || '');
  const isDark = theme === 'dark';

  // ETF / Fund search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SecuritySearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedSymbol, setSelectedSymbol] = useState('');
  const [quotePreview, setQuotePreview] = useState<MarketQuote | null>(null);
  const [isLoadingQuote, setIsLoadingQuote] = useState(false);
  const [securityName, setSecurityName] = useState('');
  const [isin, setIsin] = useState('');
  const [shares, setShares] = useState('');
  const [totalInvested, setTotalInvested] = useState('');
  const [notes, setNotes] = useState('');

  // Gold state
  const [goldName, setGoldName] = useState('Physical Gold');
  const [goldWeight, setGoldWeight] = useState('');
  const [goldUnit, setGoldUnit] = useState<GoldUnit>('g');
  const [goldQuote, setGoldQuote] = useState<MarketQuote | null>(null);
  const [isLoadingGold, setIsLoadingGold] = useState(false);

  // Manual / Insurance state
  const [manualName, setManualName] = useState('');
  const [provider, setProvider] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [currentValue, setCurrentValue] = useState('');
  const [currentDate, setCurrentDate] = useState(todayIso());
  const [contributed, setContributed] = useState('');
  const [addPrevYear, setAddPrevYear] = useState(false);
  const [prevValue, setPrevValue] = useState('');
  const [prevDate, setPrevDate] = useState(oneYearAgoIso());

  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setType(defaultType);
      setGroupId(defaultGroupId || '');
      setFormError(null);
      setSearchError(null);
    }
  }, [isOpen, defaultType, defaultGroupId]);

  // Auto-fetch live Gold spot price when Gold tab is opened
  useEffect(() => {
    if (!isOpen || type !== 'gold') return;
    let cancelled = false;
    setIsLoadingGold(true);
    fetchQuote(GOLD_SYMBOL, currency)
      .then((q) => {
        if (!cancelled) setGoldQuote(q);
      })
      .catch(() => {
        if (!cancelled) setGoldQuote(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingGold(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, type, currency]);

  // Debounced live search for ETF or Fund
  useEffect(() => {
    if (!isOpen || (type !== 'etf' && type !== 'fund')) return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchError(null);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const res = await searchSecurities(q, currency, type === 'fund' ? 'fund' : 'etf');
        setSearchResults(res);
      } catch (err) {
        setSearchError(err instanceof Error ? err.message : 'Search failed');
      } finally {
        setIsSearching(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [searchQuery, currency, isOpen, type]);

  if (!isOpen) return null;

  const handleSelectResult = async (item: SecuritySearchResult) => {
    setSelectedSymbol(item.symbol);
    setSecurityName(item.name);
    if (item.isin) {
      setIsin(item.isin);
    } else {
      const trimmed = searchQuery.trim().toUpperCase();
      if (/^[A-Z]{2}[A-Z0-9]{10}$/.test(trimmed)) {
        setIsin(trimmed);
      }
    }
    setSearchResults([]);
    setIsLoadingQuote(true);
    setFormError(null);
    try {
      const q = await fetchQuote(item.symbol, currency);
      setQuotePreview(q);
      if (!item.name) setSecurityName(q.name);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not fetch live quote');
      setQuotePreview(null);
    } finally {
      setIsLoadingQuote(false);
    }
  };

  const handleVerifyManualTicker = async () => {
    let sym = selectedSymbol.trim().toUpperCase();
    if (!sym) return;
    if (type === 'fund' && !sym.startsWith('FUND:')) {
      sym = `FUND:${sym}`;
    }
    setIsLoadingQuote(true);
    setFormError(null);
    try {
      const q = await fetchQuote(sym, currency);
      setQuotePreview(q);
      setSelectedSymbol(q.symbol);
      if (!securityName.trim()) setSecurityName(q.name);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : `Could not find "${selectedSymbol}"`);
      setQuotePreview(null);
    } finally {
      setIsLoadingQuote(false);
    }
  };

  const handleSwitchTab = (nextType: AssetType) => {
    setType(nextType);
    setFormError(null);
    setSearchQuery('');
    setSearchResults([]);
    setSelectedSymbol('');
    setQuotePreview(null);
    setSecurityName('');
    setIsin('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const defaultColor =
      type === 'gold'
        ? '#eab308'
        : type === 'fund'
          ? '#a855f7'
          : CHART_PALETTE[existingCount % CHART_PALETTE.length];

    // Gold submission
    if (type === 'gold') {
      const parsedWeight = Number(goldWeight.replace(',', '.'));
      if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) {
        setFormError('Please enter a valid gold weight greater than 0.');
        return;
      }
      const parsedInvested = totalInvested.trim()
        ? Number(totalInvested.replace(',', '.'))
        : undefined;

      const newAsset: Asset = {
        id: makeId('gold'),
        type: 'gold',
        name: goldName.trim() || 'Physical Gold',
        groupId: groupId || undefined,
        ticker: GOLD_SYMBOL,
        goldWeight: parsedWeight,
        goldUnit,
        totalInvested:
          parsedInvested !== undefined && Number.isFinite(parsedInvested) && parsedInvested > 0
            ? parsedInvested
            : undefined,
        notes: notes.trim() || undefined,
        color: defaultColor,
        createdAt: new Date().toISOString(),
      };
      onAdd(newAsset);
      resetAndClose();
      return;
    }

    // ETF or Mutual Fund (Fonds) submission
    if (type === 'etf' || type === 'fund') {
      let sym = selectedSymbol.trim().toUpperCase();
      const parsedShares = Number(shares.replace(',', '.'));
      if (!sym) {
        setFormError(
          type === 'fund'
            ? 'Please search and select a Fund (Fonds) by ISIN, WKN, or name first.'
            : 'Please search and select an ETF/ticker first.'
        );
        return;
      }
      if (type === 'fund' && !sym.startsWith('FUND:') && !/^[A-Z]{2}[A-Z0-9]{10}$/.test(sym)) {
        sym = `FUND:${sym}`;
      }
      if (!Number.isFinite(parsedShares) || parsedShares <= 0) {
        setFormError('Please enter a valid number of shares/units greater than 0.');
        return;
      }
      const parsedInvested = totalInvested.trim()
        ? Number(totalInvested.replace(',', '.'))
        : undefined;

      const newAsset: Asset = {
        id: makeId(type),
        type,
        name: securityName.trim() || quotePreview?.name || formatTickerBadge(sym),
        groupId: groupId || undefined,
        ticker: sym,
        isin: isin.trim().toUpperCase() || undefined,
        shares: parsedShares,
        totalInvested:
          parsedInvested !== undefined && Number.isFinite(parsedInvested) && parsedInvested > 0
            ? parsedInvested
            : undefined,
        notes: notes.trim() || undefined,
        color: defaultColor,
        createdAt: new Date().toISOString(),
      };
      onAdd(newAsset);
      resetAndClose();
      return;
    }

    // Manual asset (Insurance / Cash / Other / Liability)
    const parsedVal = Number(currentValue.replace(',', '.'));
    if (!manualName.trim()) {
      setFormError('Please enter a name for this asset.');
      return;
    }
    if (!Number.isFinite(parsedVal) || parsedVal < 0) {
      setFormError('Please enter a valid current value.');
      return;
    }

    const valuations: ValuationEntry[] = [];
    if (addPrevYear && prevValue.trim()) {
      const parsedPrev = Number(prevValue.replace(',', '.'));
      if (Number.isFinite(parsedPrev) && parsedPrev >= 0 && prevDate) {
        valuations.push({
          id: makeId('val'),
          date: prevDate,
          value: parsedPrev,
          note: 'Previous annual statement',
        });
      }
    }

    const parsedContributed = contributed.trim()
      ? Number(contributed.replace(',', '.'))
      : undefined;

    valuations.push({
      id: makeId('val'),
      date: currentDate || todayIso(),
      value: parsedVal,
      contributed:
        parsedContributed !== undefined && Number.isFinite(parsedContributed) && parsedContributed > 0
          ? parsedContributed
          : undefined,
      note: type === 'insurance' ? 'Annual statement' : 'Initial balance',
    });

    valuations.sort((a, b) => a.date.localeCompare(b.date));

    const newAsset: Asset = {
      id: makeId(type),
      type,
      name: manualName.trim(),
      groupId: groupId || undefined,
      provider: provider.trim() || undefined,
      policyNumber: policyNumber.trim() || undefined,
      updateIntervalMonths: type === 'insurance' ? 12 : undefined,
      valuations,
      notes: notes.trim() || undefined,
      color: defaultColor,
      createdAt: new Date().toISOString(),
    };
    onAdd(newAsset);
    resetAndClose();
  };

  const resetAndClose = () => {
    setSearchQuery('');
    setSearchResults([]);
    setSelectedSymbol('');
    setQuotePreview(null);
    setSecurityName('');
    setIsin('');
    setShares('');
    setTotalInvested('');
    setGoldName('Physical Gold');
    setGoldWeight('');
    setGoldUnit('g');
    setManualName('');
    setProvider('');
    setPolicyNumber('');
    setCurrentValue('');
    setCurrentDate(todayIso());
    setContributed('');
    setAddPrevYear(false);
    setPrevValue('');
    setNotes('');
    setGroupId('');
    setFormError(null);
    onClose();
  };

  const inputClass = `w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition ${
    isDark
      ? 'border-slate-700/80 bg-slate-950 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500'
      : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-emerald-500'
  }`;

  const parsedGoldWeight = Number(goldWeight.replace(',', '.'));
  const goldGramsPreview =
    Number.isFinite(parsedGoldWeight) && parsedGoldWeight > 0
      ? goldUnit === 'oz'
        ? parsedGoldWeight * TROY_OZ_TO_GRAMS
        : parsedGoldWeight
      : 0;
  const goldEstimatedVal =
    goldQuote?.price && goldGramsPreview > 0 ? goldQuote.price * goldGramsPreview : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div
        className={`max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border shadow-2xl ${
          isDark
            ? 'border-slate-800 bg-slate-900 text-slate-100'
            : 'border-slate-200 bg-white text-slate-900'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800/60 px-6 py-4">
          <div className="flex items-center gap-2.5">
            {type === 'etf' ? (
              <TrendingUp className="h-5 w-5 text-emerald-400" />
            ) : type === 'fund' ? (
              <Briefcase className="h-5 w-5 text-purple-400" />
            ) : type === 'gold' ? (
              <Coins className="h-5 w-5 text-yellow-400" />
            ) : type === 'insurance' ? (
              <Shield className="h-5 w-5 text-indigo-400" />
            ) : (
              <Wallet className="h-5 w-5 text-sky-400" />
            )}
            <h3 className="text-base font-bold">Add {ASSET_TYPE_META[type].label}</h3>
          </div>
          <button
            onClick={resetAndClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800/60 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="border-b border-slate-800/60 px-6 py-3">
          <div className="flex flex-wrap gap-1.5">
            {TABS.map((t) => (
              <button
                key={t.type}
                type="button"
                onClick={() => handleSwitchTab(t.type)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  type === t.type
                    ? 'bg-emerald-500 text-slate-950'
                    : isDark
                      ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {type === 'gold' ? (
            <>
              {/* Live Gold Price Banner */}
              <div
                className={`rounded-xl border p-4 ${
                  isDark
                    ? 'border-yellow-500/30 bg-yellow-500/10'
                    : 'border-yellow-300 bg-yellow-50'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-yellow-400">
                      Live Gold Price (Auto-Updated Online)
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      Includes 5 years of daily price history for performance charts
                    </div>
                  </div>
                  {isLoadingGold ? (
                    <Loader2 className="h-4 w-4 animate-spin text-yellow-400" />
                  ) : goldQuote?.price ? (
                    <div className="text-right tabular-nums">
                      <div className="text-sm font-bold text-yellow-300">
                        {formatCurrencyRaw(goldQuote.price, goldQuote.currency)} / g
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {formatCurrencyRaw(
                          goldQuote.price * TROY_OZ_TO_GRAMS,
                          goldQuote.currency
                        )}{' '}
                        / oz
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400">Fetching…</span>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">
                  Name *
                </label>
                <input
                  type="text"
                  value={goldName}
                  onChange={(e) => setGoldName(e.target.value)}
                  placeholder="e.g. Physical Gold, Krügerrand 1 oz, Goldbarren 50g"
                  className={inputClass}
                  autoFocus
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-7">
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    Fine Gold Weight *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={goldWeight}
                    onChange={(e) => setGoldWeight(e.target.value)}
                    placeholder={goldUnit === 'g' ? 'e.g. 50' : 'e.g. 2'}
                    className={inputClass}
                    required
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    Unit
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setGoldUnit('g')}
                      className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                        goldUnit === 'g'
                          ? 'border-yellow-500 bg-yellow-500/15 text-yellow-300'
                          : isDark
                            ? 'border-slate-700 bg-slate-950 text-slate-400'
                            : 'border-slate-300 bg-slate-50 text-slate-600'
                      }`}
                    >
                      Grams (g)
                    </button>
                    <button
                      type="button"
                      onClick={() => setGoldUnit('oz')}
                      className={`rounded-xl border py-2.5 text-xs font-semibold transition ${
                        goldUnit === 'oz'
                          ? 'border-yellow-500 bg-yellow-500/15 text-yellow-300'
                          : isDark
                            ? 'border-slate-700 bg-slate-950 text-slate-400'
                            : 'border-slate-300 bg-slate-50 text-slate-600'
                      }`}
                    >
                      Ounces (oz)
                    </button>
                  </div>
                </div>
              </div>
              <p className="-mt-2 text-[11px] text-slate-500">
                Tip: 1 troy ounce (Feinunze, e.g. 1 oz Krügerrand or Maple Leaf) = 31.1035 g fine gold.
              </p>

              {goldEstimatedVal !== null && (
                <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs tabular-nums">
                  <span className="text-slate-300">
                    Current Market Value ({goldGramsPreview.toFixed(2)} g fine gold)
                  </span>
                  <span className="text-sm font-bold text-emerald-300">
                    {formatMoney(goldEstimatedVal, currency)}
                  </span>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">
                  Total Purchase Cost ({currency}, optional)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={totalInvested}
                  onChange={(e) => setTotalInvested(e.target.value)}
                  placeholder="What you originally paid (to track profit)"
                  className={inputClass}
                />
              </div>
            </>
          ) : type === 'etf' || type === 'fund' ? (
            <>
              {/* Online Search */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">
                  {type === 'fund'
                    ? 'Search Fonds / Mutual Fund (by ISIN, WKN, or Name)'
                    : 'Search ETF or Stock (by ISIN, Ticker, or Name)'}
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      type === 'fund'
                        ? 'e.g. DE0008491051, 984811, UniGlobal, DWS Top Dividende, Deka…'
                        : 'e.g. IE00BK5BQT80, VWCE.DE, MSCI World, VOO…'
                    }
                    className={`${inputClass} pl-10`}
                    autoFocus
                  />
                  {isSearching && (
                    <Loader2 className="absolute top-3 right-3.5 h-4 w-4 animate-spin text-emerald-400" />
                  )}
                </div>

                {searchError && (
                  <p className="mt-1.5 text-xs text-rose-400">{searchError}</p>
                )}

                {searchResults.length > 0 && (
                  <div
                    className={`mt-2 max-h-48 overflow-y-auto rounded-xl border divide-y ${
                      isDark
                        ? 'border-slate-700 bg-slate-950 divide-slate-800/80'
                        : 'border-slate-200 bg-slate-50 divide-slate-200'
                    }`}
                  >
                    {searchResults.map((item) => (
                      <button
                        key={`${item.symbol}-${item.exchangeCode}`}
                        type="button"
                        onClick={() => handleSelectResult(item)}
                        className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition ${
                          isDark ? 'hover:bg-slate-800/80' : 'hover:bg-slate-100'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-bold ${
                                type === 'fund' ? 'text-purple-400' : 'text-emerald-400'
                              }`}
                            >
                              {formatTickerBadge(item.symbol)}
                            </span>
                            <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-400">
                              {item.quoteType}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-slate-300">{item.name}</div>
                        </div>
                        <span className="shrink-0 text-[11px] text-slate-500">
                          {item.exchange}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Selected Ticker/ISIN + Live Preview */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    {type === 'fund' ? 'Fund Identifier / ISIN *' : 'Ticker or ISIN *'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={selectedSymbol}
                      onChange={(e) => setSelectedSymbol(e.target.value.toUpperCase())}
                      placeholder={type === 'fund' ? 'DE0008491051' : 'VWCE.DE'}
                      className={inputClass}
                    />
                    <button
                      type="button"
                      onClick={handleVerifyManualTicker}
                      disabled={!selectedSymbol.trim() || isLoadingQuote}
                      className={`shrink-0 rounded-xl border px-3 text-xs font-semibold transition disabled:opacity-40 ${
                        isDark
                          ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                          : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {isLoadingQuote ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Check'}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    ISIN (optional)
                  </label>
                  <input
                    type="text"
                    value={isin}
                    onChange={(e) => setIsin(e.target.value.toUpperCase())}
                    placeholder={type === 'fund' ? 'DE0008491051' : 'IE00BK5BQT80'}
                    className={inputClass}
                  />
                </div>
              </div>

              {quotePreview && (
                <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-400" />
                    <div>
                      <div className="font-semibold text-emerald-300">
                        {formatTickerBadge(quotePreview.symbol)} • {quotePreview.exchange}
                      </div>
                      <div className="text-slate-400">
                        {quotePreview.history.length} daily price points fetched automatically
                      </div>
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-sm font-bold text-emerald-300">
                      {formatCurrencyRaw(quotePreview.price, quotePreview.currency)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {type === 'fund' ? 'Latest NAV' : 'Live price'}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">
                  Display Name
                </label>
                <input
                  type="text"
                  value={securityName}
                  onChange={(e) => setSecurityName(e.target.value)}
                  placeholder={
                    type === 'fund' ? 'UniGlobal / DWS Top Dividende' : 'Vanguard FTSE All-World (Acc)'
                  }
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    {type === 'fund' ? 'Number of Units / Anteile *' : 'Number of Shares *'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={shares}
                    onChange={(e) => setShares(e.target.value)}
                    placeholder="e.g. 42.5"
                    className={inputClass}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    Total Invested ({currency}, optional)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={totalInvested}
                    onChange={(e) => setTotalInvested(e.target.value)}
                    placeholder="For total unrealized gain"
                    className={inputClass}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">
                  {type === 'insurance' ? 'Insurance / Pension Name *' : 'Asset Name *'}
                </label>
                <input
                  type="text"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder={
                    type === 'insurance'
                      ? 'e.g. Allianz Private Rentenversicherung'
                      : type === 'cash'
                        ? 'e.g. Tagesgeld ING'
                        : type === 'liability'
                          ? 'e.g. Student Loan / Mortgage'
                          : 'e.g. Real Estate / Collectibles'
                  }
                  className={inputClass}
                  autoFocus
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    Provider / Institution (optional)
                  </label>
                  <input
                    type="text"
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                    placeholder={type === 'insurance' ? 'e.g. Allianz, Debeka' : 'e.g. ING, DKB'}
                    className={inputClass}
                  />
                </div>
                {type === 'insurance' && (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-400">
                      Policy Number (optional)
                    </label>
                    <input
                      type="text"
                      value={policyNumber}
                      onChange={(e) => setPolicyNumber(e.target.value)}
                      placeholder="e.g. RV-482910"
                      className={inputClass}
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    Current Value ({currency}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={currentValue}
                    onChange={(e) => setCurrentValue(e.target.value)}
                    placeholder="e.g. 18500"
                    className={inputClass}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    Valuation Date *
                  </label>
                  <input
                    type="date"
                    value={currentDate}
                    onChange={(e) => setCurrentDate(e.target.value)}
                    className={inputClass}
                    required
                  />
                </div>
              </div>

              {type === 'insurance' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    Total Premiums Paid So Far ({currency}, optional)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={contributed}
                    onChange={(e) => setContributed(e.target.value)}
                    placeholder="Shows total return over your contributions"
                    className={inputClass}
                  />
                </div>
              )}

              {type !== 'liability' && (
                <div
                  className={`rounded-xl border p-3.5 ${
                    isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={addPrevYear}
                      onChange={(e) => setAddPrevYear(e.target.checked)}
                      className="rounded border-slate-600 text-emerald-500 focus:ring-emerald-500"
                    />
                    <span>Also add a previous year&apos;s value (unlocks 1Y performance chart immediately)</span>
                  </label>
                  {addPrevYear && (
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">
                          Previous Value ({currency})
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={prevValue}
                          onChange={(e) => setPrevValue(e.target.value)}
                          placeholder="e.g. 16200"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">
                          Previous Date
                        </label>
                        <input
                          type="date"
                          value={prevDate}
                          onChange={(e) => setPrevDate(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {groups.length > 0 && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">
                Group / Folder (optional)
              </label>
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
            <label className="mb-1.5 block text-xs font-medium text-slate-400">
              Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Sparplan 300€/month, stored in bank safe, etc."
              className={inputClass}
            />
          </div>

          {formError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {formError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={resetAndClose}
              className={`rounded-xl border px-4 py-2.5 text-xs font-semibold transition ${
                isDark
                  ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  : 'border-slate-300 text-slate-600 hover:bg-slate-100'
              }`}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              Save Asset
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
