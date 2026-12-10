import type {
  Asset,
  AssetGroup,
  AssetPerformanceSummary,
  ChangeRange,
  ComparisonPoint,
  CurrencyCode,
  FxSeries,
  GroupPerformanceSummary,
  MarketDataState,
  MarketQuote,
  NetWorthChangeSummary,
  NetWorthPoint,
  Portfolio,
  PricePoint,
  ShareSnapshot,
  TimeRange,
  ValuationEntry,
} from '../types';
import { GOLD_SYMBOL, TROY_OZ_TO_GRAMS } from '../types';
import { formatChartDate, todayIso } from './format';

export function isMarketTrackedAsset(asset: Asset): boolean {
  return asset.type === 'etf' || asset.type === 'fund' || asset.type === 'gold';
}

export function getAssetMarketSymbol(asset: Asset): string {
  if (asset.type === 'gold') return GOLD_SYMBOL;
  return (asset.ticker || '').trim().toUpperCase();
}

export function getGoldGrams(asset: Asset): number {
  const w = asset.goldWeight ?? 0;
  if (!Number.isFinite(w) || w <= 0) return 0;
  return asset.goldUnit === 'oz' ? w * TROY_OZ_TO_GRAMS : w;
}

export function sortShareHistory(history: ShareSnapshot[] | undefined): ShareSnapshot[] {
  if (!history || history.length === 0) return [];
  return [...history].sort((a, b) => a.date.localeCompare(b.date));
}

export function getPreHistoryBaseShares(
  history: ShareSnapshot[] | undefined,
  fallbackShares = 0
): number {
  const sorted = sortShareHistory(history);
  if (sorted.length === 0) return fallbackShares;
  const first = sorted[0];
  if (first.deltaShares !== undefined && Number.isFinite(first.deltaShares)) {
    return Math.max(0, Number((first.shares - first.deltaShares).toFixed(8)));
  }
  return 0;
}

export function recomputeShareHistory(
  entries: ShareSnapshot[],
  baseShares: number
): { history: ShareSnapshot[]; latestShares: number } {
  const sorted = sortShareHistory(entries);
  let running = Math.max(0, baseShares);
  const recomputed = sorted.map((entry) => {
    let nextShares: number;
    let delta: number;
    if (entry.deltaShares !== undefined && Number.isFinite(entry.deltaShares)) {
      nextShares = Math.max(0, Number((running + entry.deltaShares).toFixed(8)));
      delta = Number((nextShares - running).toFixed(8));
    } else {
      nextShares = Math.max(0, Number(entry.shares.toFixed(8)));
      delta = Number((nextShares - running).toFixed(8));
    }
    running = nextShares;
    return {
      ...entry,
      shares: nextShares,
      deltaShares: delta,
    };
  });
  return {
    history: recomputed,
    latestShares: Number(running.toFixed(8)),
  };
}

export function getMarketQuantityAtDate(asset: Asset, dateStr: string): number {
  if (asset.type === 'gold') {
    return getGoldGrams(asset);
  }
  const sorted = sortShareHistory(asset.shareHistory);
  if (sorted.length === 0) {
    return asset.shares ?? 0;
  }
  if (dateStr < sorted[0].date) {
    return getPreHistoryBaseShares(sorted, 0);
  }
  let shares = sorted[0].shares;
  for (const snap of sorted) {
    if (snap.date <= dateStr) shares = snap.shares;
    else break;
  }
  return shares;
}

function getDividendReinvestmentFactor(
  asset: Asset,
  startDate: string,
  endDate: string
): number {
  const sorted = sortShareHistory(asset.shareHistory);
  if (sorted.length === 0) return 1;
  let factor = 1;
  let prevShares = getPreHistoryBaseShares(sorted, 0);
  for (const snap of sorted) {
    if (
      snap.eventType === 'dividend' &&
      snap.date > startDate &&
      snap.date <= endDate &&
      prevShares > 0 &&
      snap.shares > prevShares
    ) {
      factor *= snap.shares / prevShares;
    }
    prevShares = snap.shares;
  }
  return factor;
}

function parseDateMs(dateStr: string): number {
  return Date.parse(`${dateStr.slice(0, 10)}T12:00:00Z`);
}

function toIsoDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysBetween(startDate: string, endDate: string): number {
  return Math.round((parseDateMs(endDate) - parseDateMs(startDate)) / 86400000);
}

function shiftIsoDays(dateStr: string, deltaDays: number): string {
  return toIsoDate(parseDateMs(dateStr) + deltaDays * 86400000);
}

/**
 * Binary search: returns the last PricePoint with date <= targetDate.
 */
export function lookupPriceAtDate(history: PricePoint[] | undefined, targetDate: string): number | null {
  if (!history || history.length === 0) return null;
  if (targetDate < history[0].date) return null;
  if (targetDate >= history[history.length - 1].date) return history[history.length - 1].close;

  let lo = 0;
  let hi = history.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (history[mid].date <= targetDate) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return hi >= 0 ? history[hi].close : null;
}

export function getFxRateAtDate(
  fromCurrency: string | undefined,
  baseCurrency: CurrencyCode,
  dateStr: string,
  fxMap: Record<string, FxSeries>
): number {
  if (!fromCurrency) return 1;
  const from = fromCurrency.toUpperCase();
  const to = baseCurrency.toUpperCase();
  if (from === to) return 1;

  const series = fxMap[`${from}${to}`];
  if (!series) return 1;
  const histRate = lookupPriceAtDate(series.history, dateStr);
  return histRate ?? series.rate ?? 1;
}

export function getLatestFxRate(
  fromCurrency: string | undefined,
  baseCurrency: CurrencyCode,
  fxMap: Record<string, FxSeries>
): number {
  if (!fromCurrency) return 1;
  const from = fromCurrency.toUpperCase();
  const to = baseCurrency.toUpperCase();
  if (from === to) return 1;
  const series = fxMap[`${from}${to}`];
  return series?.rate ?? 1;
}

export function sortValuations(valuations: ValuationEntry[] | undefined): ValuationEntry[] {
  if (!valuations || valuations.length === 0) return [];
  return [...valuations].sort((a, b) => a.date.localeCompare(b.date));
}

export function getManualValueAtDate(
  valuations: ValuationEntry[] | undefined,
  dateStr: string,
  mode: 'linear' | 'step' = 'linear'
): number | null {
  const sorted = sortValuations(valuations);
  if (sorted.length === 0) return null;
  if (dateStr < sorted[0].date) return null;
  if (dateStr >= sorted[sorted.length - 1].date) return sorted[sorted.length - 1].value;

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (dateStr >= a.date && dateStr <= b.date) {
      if (mode === 'step' || a.date === b.date) {
        return a.value;
      }
      const totalMs = parseDateMs(b.date) - parseDateMs(a.date);
      const elapsedMs = parseDateMs(dateStr) - parseDateMs(a.date);
      if (totalMs <= 0) return a.value;
      const ratio = elapsedMs / totalMs;
      return a.value + (b.value - a.value) * ratio;
    }
  }

  return sorted[sorted.length - 1].value;
}

export function getMarketUnitPriceInBaseAtDate(
  quote: MarketQuote | undefined,
  dateStr: string,
  baseCurrency: CurrencyCode,
  fxMap: Record<string, FxSeries>
): number | null {
  if (!quote) return null;
  const nativePrice = lookupPriceAtDate(quote.history, dateStr);
  if (nativePrice === null) return null;
  const fxRate = getFxRateAtDate(quote.currency, baseCurrency, dateStr, fxMap);
  return nativePrice * fxRate;
}

export function getRangeStartDate(
  range: TimeRange,
  portfolio: Portfolio,
  market: MarketDataState
): string {
  const today = todayIso();
  const d = new Date(`${today}T12:00:00Z`);

  switch (range) {
    case '1M':
      d.setUTCMonth(d.getUTCMonth() - 1);
      return toIsoDate(d.getTime());
    case '3M':
      d.setUTCMonth(d.getUTCMonth() - 3);
      return toIsoDate(d.getTime());
    case '6M':
      d.setUTCMonth(d.getUTCMonth() - 6);
      return toIsoDate(d.getTime());
    case 'YTD':
      return `${d.getUTCFullYear()}-01-01`;
    case '1Y':
      d.setUTCFullYear(d.getUTCFullYear() - 1);
      return toIsoDate(d.getTime());
    case '3Y':
      d.setUTCFullYear(d.getUTCFullYear() - 3);
      return toIsoDate(d.getTime());
    case '5Y':
      d.setUTCFullYear(d.getUTCFullYear() - 5);
      return toIsoDate(d.getTime());
    case 'ALL': {
      let earliest = toIsoDate(Date.UTC(d.getUTCFullYear() - 1, d.getUTCMonth(), d.getUTCDate()));
      for (const asset of portfolio.assets) {
        if (isMarketTrackedAsset(asset)) {
          const sym = getAssetMarketSymbol(asset);
          const q = market.quotes[sym];
          if (q?.history?.[0]?.date && q.history[0].date < earliest) {
            earliest = q.history[0].date;
          }
        } else if (asset.valuations && asset.valuations.length > 0) {
          const sorted = sortValuations(asset.valuations);
          if (sorted[0].date < earliest) {
            earliest = sorted[0].date;
          }
        }
      }
      return earliest;
    }
  }
}

export function generateDateGrid(startDate: string, endDate: string): string[] {
  const startMs = parseDateMs(startDate);
  const endMs = parseDateMs(endDate);
  if (endMs <= startMs) return [endDate];

  const totalDays = Math.round((endMs - startMs) / 86400000);
  const stepDays =
    totalDays <= 45
      ? 1
      : totalDays <= 120
        ? 2
        : totalDays <= 240
          ? 3
          : totalDays <= 420
            ? 5
            : totalDays <= 1200
              ? 14
              : 21;

  const dates: string[] = [];
  for (let ms = startMs; ms < endMs; ms += stepDays * 86400000) {
    dates.push(toIsoDate(ms));
  }
  if (dates[dates.length - 1] !== endDate) {
    dates.push(endDate);
  }
  return dates;
}

export function computeAssetSummaries(
  portfolio: Portfolio,
  market: MarketDataState,
  range: TimeRange
): AssetPerformanceSummary[] {
  const baseCurrency = portfolio.settings.currency;
  const interpolationMode = portfolio.settings.interpolationMode || 'linear';
  const today = todayIso();
  const rangeStart = getRangeStartDate(range, portfolio, market);

  const rawSummaries = portfolio.assets.map((asset): AssetPerformanceSummary => {
    if (isMarketTrackedAsset(asset)) {
      const symbol = getAssetMarketSymbol(asset);
      const quote = market.quotes[symbol];
      const quantity = asset.type === 'gold' ? getGoldGrams(asset) : (asset.shares ?? 0);
      const fxNow = getLatestFxRate(quote?.currency, baseCurrency, market.fx);
      const nativePrice = quote?.price ?? null;
      const baseUnitPrice = nativePrice !== null ? nativePrice * fxNow : null;
      const currentValue = baseUnitPrice !== null ? quantity * baseUnitPrice : (asset.totalInvested ?? 0);

      let dayChangePct: number | null = null;
      if (quote?.price != null && quote?.previousClose != null && quote.previousClose > 0) {
        dayChangePct = ((quote.price - quote.previousClose) / quote.previousClose) * 100;
      }

      let startUnitPrice = getMarketUnitPriceInBaseAtDate(quote, rangeStart, baseCurrency, market.fx);
      let effectiveStartDate: string | null = rangeStart;

      if (startUnitPrice === null && quote?.history?.length) {
        const firstPoint = quote.history[0];
        if (firstPoint.date <= today) {
          effectiveStartDate = firstPoint.date;
          const fxFirst = getFxRateAtDate(quote.currency, baseCurrency, firstPoint.date, market.fx);
          startUnitPrice = firstPoint.close * fxFirst;
        }
      }

      let periodChangePct: number | null = null;
      let periodChangeAbs: number | null = null;
      let periodStartValue: number | null = null;

      if (baseUnitPrice !== null && startUnitPrice !== null && startUnitPrice > 0) {
        const divFactor = effectiveStartDate
          ? getDividendReinvestmentFactor(asset, effectiveStartDate, today)
          : 1;
        periodChangePct = ((baseUnitPrice * divFactor - startUnitPrice) / startUnitPrice) * 100;
        periodStartValue = (quantity / divFactor) * startUnitPrice;
        periodChangeAbs = currentValue - periodStartValue;
      }

      let totalGainAbs: number | null = null;
      let totalGainPct: number | null = null;
      if (asset.totalInvested && asset.totalInvested > 0 && baseUnitPrice !== null) {
        totalGainAbs = currentValue - asset.totalInvested;
        totalGainPct = (totalGainAbs / asset.totalInvested) * 100;
      }

      let annualizedReturnPct: number | null = null;
      if (periodChangePct !== null && effectiveStartDate) {
        const days = daysBetween(effectiveStartDate, today);
        if (days >= 180) {
          const years = days / 365.25;
          annualizedReturnPct = (Math.pow(1 + periodChangePct / 100, 1 / years) - 1) * 100;
        }
      }

      return {
        asset,
        currentValue,
        displayValue: currentValue,
        weightPct: 0,
        nativePrice,
        nativeCurrency: quote?.currency,
        baseUnitPrice,
        dayChangePct,
        periodStartValue,
        periodChangeAbs,
        periodChangePct,
        periodStartDate: effectiveStartDate,
        totalGainAbs,
        totalGainPct,
        annualizedReturnPct,
        lastUpdatedDate: quote?.regularMarketTime?.slice(0, 10) || quote?.fetchedAt?.slice(0, 10) || null,
        hasLiveQuote: Boolean(quote && quote.price !== null),
        quoteStale: Boolean(quote?.stale),
        quoteError: quote?.error || market.errors[symbol] || null,
      };
    }

    // Manual assets: insurance, cash, other, liability
    const sorted = sortValuations(asset.valuations);
    const latest = sorted.length > 0 ? sorted[sorted.length - 1] : null;
    const latestVal = latest?.value ?? 0;
    const signedValue = asset.type === 'liability' ? -Math.abs(latestVal) : latestVal;

    let startVal: number | null = null;
    let effectiveStartDate: string | null = rangeStart;
    let effectiveEndDate: string | null = latest?.date ?? today;
    let periodBasisLabel: string | null = null;
    let isLastStatementPeriod = false;

    if (asset.type === 'insurance') {
      // Annual insurances only receive periodic statements.
      // Avoid flat-line 0% distortion by measuring against actual statement dates.
      const shortRanges = new Set<TimeRange>(['1M', '3M', '6M', 'YTD']);
      const entriesInWindow = sorted.filter((v) => v.date >= rangeStart);

      if (sorted.length < 2 || !latest) {
        startVal = null;
        periodBasisLabel = 'Needs 2 reports';
      } else if (shortRanges.has(range) && entriesInWindow.length < 2) {
        // Don't fabricate short-term returns when only annual statements exist
        startVal = null;
        periodBasisLabel = 'Annual reports';
      } else {
        isLastStatementPeriod = true;
        effectiveEndDate = latest.date;
        const endMonthLabel = new Date(`${latest.date.slice(0, 10)}T12:00:00Z`).toLocaleDateString(
          'en-GB',
          { month: 'short', year: '2-digit' }
        );
        periodBasisLabel = `Report ${endMonthLabel}`;

        if (range === '1Y') {
          const prev = sorted[sorted.length - 2];
          const gapDays = daysBetween(prev.date, latest.date);
          if (gapDays >= 240 && gapDays <= 480) {
            // Direct comparison of the two most recent annual statements
            startVal = prev.value;
            effectiveStartDate = prev.date;
          } else {
            const target = new Date(`${latest.date.slice(0, 10)}T12:00:00Z`);
            target.setUTCFullYear(target.getUTCFullYear() - 1);
            const targetIso = toIsoDate(target.getTime());
            const interp = getManualValueAtDate(sorted, targetIso, interpolationMode);
            if (interp !== null) {
              startVal = interp;
              effectiveStartDate = targetIso;
            } else {
              startVal = prev.value;
              effectiveStartDate = prev.date;
            }
          }
        } else if (range === '3Y' || range === '5Y') {
          const yearsBack = range === '3Y' ? 3 : 5;
          const target = new Date(`${latest.date.slice(0, 10)}T12:00:00Z`);
          target.setUTCFullYear(target.getUTCFullYear() - yearsBack);
          const targetIso = toIsoDate(target.getTime());
          const interp = getManualValueAtDate(sorted, targetIso, interpolationMode);
          if (interp !== null) {
            startVal = interp;
            effectiveStartDate = targetIso;
          } else {
            startVal = sorted[0].value;
            effectiveStartDate = sorted[0].date;
          }
        } else if (range === 'ALL') {
          startVal = sorted[0].value;
          effectiveStartDate = sorted[0].date;
        } else {
          // Short range where user actually logged >=2 entries inside the window
          startVal = entriesInWindow[0].value;
          effectiveStartDate = entriesInWindow[0].date;
        }
      }
    } else {
      startVal = getManualValueAtDate(sorted, rangeStart, interpolationMode);
      effectiveStartDate = rangeStart;
      effectiveEndDate = today;

      if (startVal === null && sorted.length >= 2) {
        startVal = sorted[0].value;
        effectiveStartDate = sorted[0].date;
      }
    }

    let periodChangeAbs: number | null = null;
    let periodChangePct: number | null = null;
    if (latest && startVal !== null && sorted.length >= 2) {
      periodChangeAbs = latestVal - startVal;
      periodChangePct = startVal > 0 ? (periodChangeAbs / startVal) * 100 : null;
    }

    let totalGainAbs: number | null = null;
    let totalGainPct: number | null = null;
    if (latest?.contributed && latest.contributed > 0) {
      totalGainAbs = latestVal - latest.contributed;
      totalGainPct = (totalGainAbs / latest.contributed) * 100;
    } else if (sorted.length >= 2 && sorted[0].value > 0) {
      totalGainAbs = latestVal - sorted[0].value;
      totalGainPct = (totalGainAbs / sorted[0].value) * 100;
    }

    let annualizedReturnPct: number | null = null;
    if (sorted.length >= 2 && sorted[0].value > 0 && latestVal > 0) {
      const days = daysBetween(sorted[0].date, sorted[sorted.length - 1].date);
      if (days >= 90) {
        const years = days / 365.25;
        annualizedReturnPct = (Math.pow(latestVal / sorted[0].value, 1 / years) - 1) * 100;
      }
    }

    let updateStatus: 'up_to_date' | 'due_soon' | 'overdue' | undefined;
    let daysSinceUpdate: number | undefined;
    if (latest) {
      daysSinceUpdate = Math.max(0, daysBetween(latest.date, today));
      if (asset.type === 'insurance' || asset.updateIntervalMonths) {
        const intervalDays = (asset.updateIntervalMonths ?? 12) * 30.44;
        if (daysSinceUpdate >= intervalDays) {
          updateStatus = 'overdue';
        } else if (daysSinceUpdate >= intervalDays - 30) {
          updateStatus = 'due_soon';
        } else {
          updateStatus = 'up_to_date';
        }
      }
    }

    return {
      asset,
      currentValue: signedValue,
      displayValue: Math.abs(latestVal),
      weightPct: 0,
      periodStartValue: startVal,
      periodChangeAbs,
      periodChangePct,
      periodStartDate: effectiveStartDate,
      periodEndDate: effectiveEndDate,
      periodBasisLabel,
      isLastStatementPeriod,
      totalGainAbs,
      totalGainPct,
      annualizedReturnPct,
      lastUpdatedDate: latest?.date ?? null,
      updateStatus,
      daysSinceUpdate,
    };
  });

  const grossPositive = rawSummaries
    .filter((s) => s.asset.type !== 'liability')
    .reduce((sum, s) => sum + Math.max(0, s.displayValue), 0);

  return rawSummaries.map((s) => ({
    ...s,
    weightPct:
      s.asset.type === 'liability' || grossPositive <= 0
        ? 0
        : (Math.max(0, s.displayValue) / grossPositive) * 100,
  }));
}

export function buildNetWorthSeries(
  portfolio: Portfolio,
  market: MarketDataState,
  range: TimeRange
): NetWorthPoint[] {
  if (portfolio.assets.length === 0) return [];

  const baseCurrency = portfolio.settings.currency;
  const interpolationMode = portfolio.settings.interpolationMode || 'linear';
  const today = todayIso();
  const startDate = getRangeStartDate(range, portfolio, market);
  const dates = generateDateGrid(startDate, today);
  const showYear = daysBetween(startDate, today) > 370;

  return dates.map((dateStr) => {
    let etf = 0;
    let fund = 0;
    let gold = 0;
    let insurance = 0;
    let cash = 0;
    let other = 0;
    let liability = 0;

    for (const asset of portfolio.assets) {
      if (isMarketTrackedAsset(asset)) {
        const symbol = getAssetMarketSymbol(asset);
        const quote = market.quotes[symbol];
        const qty = getMarketQuantityAtDate(asset, dateStr);
        if (qty <= 0) continue;
        const unitPrice =
          dateStr === today && quote?.price != null
            ? quote.price * getLatestFxRate(quote.currency, baseCurrency, market.fx)
            : getMarketUnitPriceInBaseAtDate(quote, dateStr, baseCurrency, market.fx);

        let val = 0;
        if (unitPrice !== null) {
          val = qty * unitPrice;
        } else if (dateStr === today && asset.totalInvested) {
          val = asset.totalInvested;
        }

        if (asset.type === 'etf') etf += val;
        else if (asset.type === 'fund') fund += val;
        else if (asset.type === 'gold') gold += val;
      } else {
        const val = getManualValueAtDate(asset.valuations, dateStr, interpolationMode);
        if (val === null) continue;
        if (asset.type === 'insurance') insurance += val;
        else if (asset.type === 'cash') cash += val;
        else if (asset.type === 'other') other += val;
        else if (asset.type === 'liability') liability += Math.abs(val);
      }
    }

    const total = etf + fund + gold + insurance + cash + other - liability;

    return {
      date: dateStr,
      label: formatChartDate(dateStr, showYear),
      total: Number(total.toFixed(2)),
      etf: Number(etf.toFixed(2)),
      fund: Number(fund.toFixed(2)),
      gold: Number(gold.toFixed(2)),
      insurance: Number(insurance.toFixed(2)),
      cash: Number(cash.toFixed(2)),
      other: Number(other.toFixed(2)),
      liability: Number(liability.toFixed(2)),
    };
  });
}

function computeNetWorthTotalAtDate(
  portfolio: Portfolio,
  market: MarketDataState,
  dateStr: string,
  today: string
): number {
  const baseCurrency = portfolio.settings.currency;
  const interpolationMode = portfolio.settings.interpolationMode || 'linear';
  let total = 0;

  for (const asset of portfolio.assets) {
    if (isMarketTrackedAsset(asset)) {
      const symbol = getAssetMarketSymbol(asset);
      const quote = market.quotes[symbol];
      const qty = getMarketQuantityAtDate(asset, dateStr);
      if (qty <= 0) continue;
      const unitPrice =
        dateStr === today && quote?.price != null
          ? quote.price * getLatestFxRate(quote.currency, baseCurrency, market.fx)
          : getMarketUnitPriceInBaseAtDate(quote, dateStr, baseCurrency, market.fx);

      if (unitPrice !== null) {
        total += qty * unitPrice;
      } else if (dateStr === today && asset.totalInvested) {
        total += asset.totalInvested;
      }
    } else {
      const val = getManualValueAtDate(asset.valuations, dateStr, interpolationMode);
      if (val === null) continue;
      total += asset.type === 'liability' ? -Math.abs(val) : val;
    }
  }

  return Number(total.toFixed(2));
}

export function computeNetWorthChange(
  portfolio: Portfolio,
  market: MarketDataState,
  changeRange: ChangeRange
): NetWorthChangeSummary {
  if (portfolio.assets.length === 0) {
    return {
      range: changeRange,
      startTotal: null,
      endTotal: null,
      absChange: null,
      pctChange: null,
      startDate: null,
    };
  }

  const today = todayIso();

  if (changeRange === '1D') {
    const baseCurrency = portfolio.settings.currency;
    const interpolationMode = portfolio.settings.interpolationMode || 'linear';
    const yesterday = shiftIsoDays(today, -1);

    let startTotal = 0;
    let endTotal = 0;
    let resolvedStartDate = yesterday;

    for (const asset of portfolio.assets) {
      if (isMarketTrackedAsset(asset)) {
        const symbol = getAssetMarketSymbol(asset);
        const quote = market.quotes[symbol];
        const qtyNow = getMarketQuantityAtDate(asset, today);
        const unitPriceNow =
          quote?.price != null
            ? quote.price * getLatestFxRate(quote.currency, baseCurrency, market.fx)
            : getMarketUnitPriceInBaseAtDate(quote, today, baseCurrency, market.fx);
        const valNow =
          qtyNow > 0
            ? unitPriceNow !== null
              ? qtyNow * unitPriceNow
              : (asset.totalInvested ?? 0)
            : 0;

        let prevDate = yesterday;
        if (quote?.history && quote.history.length >= 2) {
          const lastHist = quote.history[quote.history.length - 1];
          const marketDate = quote.regularMarketTime?.slice(0, 10) || today;
          if (
            lastHist.date < marketDate &&
            quote.previousClose != null &&
            Math.abs(lastHist.close - quote.previousClose) < 0.0001
          ) {
            prevDate = lastHist.date;
          } else {
            prevDate = quote.history[quote.history.length - 2].date;
          }
        }

        let prevUnitPrice: number | null = null;
        if (quote?.previousClose != null && quote.previousClose > 0) {
          const prevFx = getFxRateAtDate(quote.currency, baseCurrency, prevDate, market.fx);
          prevUnitPrice = quote.previousClose * prevFx;
        } else if (quote?.history && quote.history.length >= 2) {
          const prevPt = quote.history[quote.history.length - 2];
          prevDate = prevPt.date;
          const prevFx = getFxRateAtDate(quote.currency, baseCurrency, prevDate, market.fx);
          prevUnitPrice = prevPt.close * prevFx;
        } else {
          prevUnitPrice = unitPriceNow;
        }

        const prevQty = getMarketQuantityAtDate(asset, prevDate);
        const valPrev =
          prevQty > 0
            ? prevUnitPrice !== null
              ? prevQty * prevUnitPrice
              : valNow
            : 0;

        startTotal += valPrev;
        endTotal += valNow;
        resolvedStartDate = prevDate;
      } else {
        const valNowRaw = getManualValueAtDate(asset.valuations, today, interpolationMode);
        const valPrevRaw = getManualValueAtDate(asset.valuations, yesterday, interpolationMode);
        const valNow =
          valNowRaw === null ? 0 : asset.type === 'liability' ? -Math.abs(valNowRaw) : valNowRaw;
        const valPrev =
          valPrevRaw === null ? 0 : asset.type === 'liability' ? -Math.abs(valPrevRaw) : valPrevRaw;
        startTotal += valPrev;
        endTotal += valNow;
      }
    }

    startTotal = Number(startTotal.toFixed(2));
    endTotal = Number(endTotal.toFixed(2));
    const absChange = Number((endTotal - startTotal).toFixed(2));
    const pctChange = Math.abs(startTotal) > 0 ? (absChange / Math.abs(startTotal)) * 100 : null;

    return {
      range: changeRange,
      startTotal,
      endTotal,
      absChange,
      pctChange,
      startDate: resolvedStartDate,
    };
  }

  if (changeRange === '3D' || changeRange === '1W') {
    const startDate = shiftIsoDays(today, changeRange === '3D' ? -3 : -7);
    const dates = generateDateGrid(startDate, today);
    const points = dates.map((dateStr) => ({
      date: dateStr,
      total: computeNetWorthTotalAtDate(portfolio, market, dateStr, today),
    }));
    const firstPoint = points.find((p) => p.total !== 0) || points[0];
    const lastPoint = points[points.length - 1];
    if (!firstPoint || !lastPoint) {
      return {
        range: changeRange,
        startTotal: null,
        endTotal: null,
        absChange: null,
        pctChange: null,
        startDate: null,
      };
    }
    const absChange = Number((lastPoint.total - firstPoint.total).toFixed(2));
    const pctChange =
      Math.abs(firstPoint.total) > 0 ? (absChange / Math.abs(firstPoint.total)) * 100 : null;
    return {
      range: changeRange,
      startTotal: firstPoint.total,
      endTotal: lastPoint.total,
      absChange,
      pctChange,
      startDate: firstPoint.date,
    };
  }

  // '1M' | '1Y' | 'ALL' — identical to buildNetWorthSeries
  const series = buildNetWorthSeries(portfolio, market, changeRange);
  const firstPoint = series.find((p) => p.total !== 0) || series[0];
  const lastPoint = series[series.length - 1];
  if (!firstPoint || !lastPoint) {
    return {
      range: changeRange,
      startTotal: null,
      endTotal: null,
      absChange: null,
      pctChange: null,
      startDate: null,
    };
  }
  const absChange = Number((lastPoint.total - firstPoint.total).toFixed(2));
  const pctChange =
    Math.abs(firstPoint.total) > 0 ? (absChange / Math.abs(firstPoint.total)) * 100 : null;

  return {
    range: changeRange,
    startTotal: firstPoint.total,
    endTotal: lastPoint.total,
    absChange,
    pctChange,
    startDate: firstPoint.date,
  };
}

export function buildComparisonSeries(
  portfolio: Portfolio,
  market: MarketDataState,
  range: TimeRange
): ComparisonPoint[] {
  const nonLiabilities = portfolio.assets.filter((a) => a.type !== 'liability');
  if (nonLiabilities.length === 0) return [];

  const baseCurrency = portfolio.settings.currency;
  const interpolationMode = portfolio.settings.interpolationMode || 'linear';
  const today = todayIso();
  const startDate = getRangeStartDate(range, portfolio, market);
  const dates = generateDateGrid(startDate, today);
  const showYear = daysBetween(startDate, today) > 370;

  const baselines = new Map<string, number>();

  const rawByDate = dates.map((dateStr) => {
    const row: Record<string, number | null> = {};
    for (const asset of nonLiabilities) {
      let val: number | null = null;
      if (isMarketTrackedAsset(asset)) {
        const quote = market.quotes[getAssetMarketSymbol(asset)];
        val =
          dateStr === today && quote?.price != null
            ? quote.price * getLatestFxRate(quote.currency, baseCurrency, market.fx)
            : getMarketUnitPriceInBaseAtDate(quote, dateStr, baseCurrency, market.fx);
      } else if (asset.type === 'insurance') {
        // Stop drawing insurance line after its latest actual report date
        // so it doesn't show a misleading flat tail until the next annual statement
        const sorted = sortValuations(asset.valuations);
        const latestDate = sorted.length > 0 ? sorted[sorted.length - 1].date : null;
        if (latestDate && dateStr > latestDate) {
          val = null;
        } else {
          val = getManualValueAtDate(sorted, dateStr, interpolationMode);
        }
      } else {
        val = getManualValueAtDate(asset.valuations, dateStr, interpolationMode);
      }
      if (val !== null && val > 0 && !baselines.has(asset.id)) {
        baselines.set(asset.id, val);
      }
      row[asset.id] = val;
    }
    return { dateStr, row };
  });

  return rawByDate.map(({ dateStr, row }) => {
    const point: ComparisonPoint = {
      date: dateStr,
      label: formatChartDate(dateStr, showYear),
    };
    for (const asset of nonLiabilities) {
      const base = baselines.get(asset.id);
      const curr = row[asset.id];
      if (base && base > 0 && curr !== null) {
        point[asset.id] = Number((((curr - base) / base) * 100).toFixed(2));
      } else {
        point[asset.id] = null;
      }
    }
    return point;
  });
}

export function computeGroupSummary(
  group: AssetGroup,
  members: AssetPerformanceSummary[]
): GroupPerformanceSummary {
  const today = todayIso();
  const currentValue = members.reduce((sum, m) => sum + m.currentValue, 0);
  const displayValue = Math.abs(currentValue);
  const weightPct = members.reduce((sum, m) => sum + m.weightPct, 0);

  // Weighted day change across live members
  let dayCurrSum = 0;
  let dayPrevSum = 0;
  for (const m of members) {
    if (m.dayChangePct != null && m.displayValue > 0 && m.asset.type !== 'liability') {
      const denom = 1 + m.dayChangePct / 100;
      if (denom > 0) {
        dayCurrSum += m.displayValue;
        dayPrevSum += m.displayValue / denom;
      }
    }
  }
  const dayChangePct =
    dayPrevSum > 0 ? ((dayCurrSum - dayPrevSum) / dayPrevSum) * 100 : null;

  // Aggregated period performance
  const withPeriod = members.filter(
    (m) =>
      m.asset.type !== 'liability' &&
      m.periodStartValue !== null &&
      m.periodChangeAbs !== null
  );
  let periodStartValue: number | null = null;
  let periodChangeAbs: number | null = null;
  let periodChangePct: number | null = null;
  let earliestStart: string | null = null;

  if (withPeriod.length > 0) {
    periodStartValue = withPeriod.reduce((sum, m) => sum + (m.periodStartValue ?? 0), 0);
    periodChangeAbs = withPeriod.reduce((sum, m) => sum + (m.periodChangeAbs ?? 0), 0);
    periodChangePct =
      periodStartValue > 0 ? (periodChangeAbs / periodStartValue) * 100 : null;
    for (const m of withPeriod) {
      if (m.periodStartDate && (!earliestStart || m.periodStartDate < earliestStart)) {
        earliestStart = m.periodStartDate;
      }
    }
  }

  // Aggregated total gain across members with known cost basis
  let costSum = 0;
  let gainSum = 0;
  let gainCount = 0;
  for (const m of members) {
    if (m.asset.type === 'liability' || m.totalGainAbs === null) continue;
    if (isMarketTrackedAsset(m.asset)) {
      if (m.asset.totalInvested && m.asset.totalInvested > 0) {
        costSum += m.asset.totalInvested;
        gainSum += m.totalGainAbs;
        gainCount++;
      }
    } else {
      const cost = m.displayValue - m.totalGainAbs;
      if (cost > 0) {
        costSum += cost;
        gainSum += m.totalGainAbs;
        gainCount++;
      }
    }
  }
  const totalGainAbs = gainCount > 0 && costSum > 0 ? gainSum : null;
  const totalGainPct =
    totalGainAbs !== null && costSum > 0 ? (totalGainAbs / costSum) * 100 : null;

  let annualizedReturnPct: number | null = null;
  if (periodChangePct !== null && earliestStart) {
    const days = daysBetween(earliestStart, today);
    if (days >= 180) {
      const years = days / 365.25;
      annualizedReturnPct = (Math.pow(1 + periodChangePct / 100, 1 / years) - 1) * 100;
    }
  }

  let lastUpdatedDate: string | null = null;
  for (const m of members) {
    if (m.lastUpdatedDate && (!lastUpdatedDate || m.lastUpdatedDate > lastUpdatedDate)) {
      lastUpdatedDate = m.lastUpdatedDate;
    }
  }

  const allLive =
    members.length > 0 && members.every((m) => isMarketTrackedAsset(m.asset));
  const hasOverdue = members.some((m) => m.updateStatus === 'overdue');
  const hasDueSoon = !hasOverdue && members.some((m) => m.updateStatus === 'due_soon');

  return {
    group,
    members,
    currentValue,
    displayValue,
    weightPct,
    dayChangePct,
    periodStartValue,
    periodChangeAbs,
    periodChangePct,
    totalGainAbs,
    totalGainPct,
    annualizedReturnPct,
    lastUpdatedDate,
    allLive,
    hasOverdue,
    hasDueSoon,
  };
}

function getAssetHistoricalValueAtDate(
  asset: Asset,
  dateStr: string,
  today: string,
  baseCurrency: CurrencyCode,
  interpolationMode: 'linear' | 'step',
  market: MarketDataState
): number | null {
  if (isMarketTrackedAsset(asset)) {
    const symbol = getAssetMarketSymbol(asset);
    const quote = market.quotes[symbol];
    const qty = getMarketQuantityAtDate(asset, dateStr);
    if (qty <= 0) return null;
    const unitPrice =
      dateStr === today && quote?.price != null
        ? quote.price * getLatestFxRate(quote.currency, baseCurrency, market.fx)
        : getMarketUnitPriceInBaseAtDate(quote, dateStr, baseCurrency, market.fx);
    if (unitPrice !== null) {
      return qty * unitPrice;
    }
    if (dateStr === today && asset.totalInvested) {
      return asset.totalInvested;
    }
    return null;
  }

  const val = getManualValueAtDate(asset.valuations, dateStr, interpolationMode);
  if (val === null) return null;
  return asset.type === 'liability' ? -Math.abs(val) : val;
}

export function buildGroupValueSeries(
  members: Asset[],
  portfolio: Portfolio,
  market: MarketDataState,
  range: TimeRange
): { date: string; label: string; value: number }[] {
  if (members.length === 0) return [];
  const baseCurrency = portfolio.settings.currency;
  const interpolationMode = portfolio.settings.interpolationMode || 'linear';
  const today = todayIso();
  const groupPortfolio: Portfolio = { ...portfolio, assets: members };
  const startDate = getRangeStartDate(range, groupPortfolio, market);
  const dates = generateDateGrid(startDate, today);
  const showYear = daysBetween(startDate, today) > 370;

  const result: { date: string; label: string; value: number }[] = [];
  for (const dateStr of dates) {
    let sum = 0;
    let hasAny = false;
    for (const asset of members) {
      const v = getAssetHistoricalValueAtDate(
        asset,
        dateStr,
        today,
        baseCurrency,
        interpolationMode,
        market
      );
      if (v !== null) {
        sum += v;
        hasAny = true;
      }
    }
    if (hasAny) {
      result.push({
        date: dateStr,
        label: formatChartDate(dateStr, showYear),
        value: Number(sum.toFixed(2)),
      });
    }
  }
  return result;
}

export function buildGroupedComparisonSeries(
  portfolio: Portfolio,
  market: MarketDataState,
  range: TimeRange
): ComparisonPoint[] {
  const nonLiabilities = portfolio.assets.filter((a) => a.type !== 'liability');
  if (nonLiabilities.length === 0) return [];

  const groups = portfolio.groups || [];
  const validGroupIds = new Set(groups.map((g) => g.id));

  const groupMembers = new Map<string, Asset[]>();
  const ungrouped: Asset[] = [];

  for (const asset of nonLiabilities) {
    if (asset.groupId && validGroupIds.has(asset.groupId)) {
      const list = groupMembers.get(asset.groupId) || [];
      list.push(asset);
      groupMembers.set(asset.groupId, list);
    } else {
      ungrouped.push(asset);
    }
  }

  const baseCurrency = portfolio.settings.currency;
  const interpolationMode = portfolio.settings.interpolationMode || 'linear';
  const today = todayIso();
  const startDate = getRangeStartDate(range, portfolio, market);
  const dates = generateDateGrid(startDate, today);
  const showYear = daysBetween(startDate, today) > 370;

  const keys: string[] = [
    ...Array.from(groupMembers.keys()).map((gid) => `group:${gid}`),
    ...ungrouped.map((a) => a.id),
  ];
  const baselines = new Map<string, number>();

  const rawByDate = dates.map((dateStr) => {
    const row: Record<string, number | null> = {};

    for (const [gid, members] of groupMembers.entries()) {
      const key = `group:${gid}`;
      let sum = 0;
      let hasAny = false;
      for (const asset of members) {
        const v = getAssetHistoricalValueAtDate(
          asset,
          dateStr,
          today,
          baseCurrency,
          interpolationMode,
          market
        );
        if (v !== null) {
          sum += v;
          hasAny = true;
        }
      }
      const val = hasAny ? sum : null;
      if (val !== null && val > 0 && !baselines.has(key)) {
        baselines.set(key, val);
      }
      row[key] = val;
    }

    for (const asset of ungrouped) {
      let val: number | null = null;
      if (isMarketTrackedAsset(asset)) {
        const quote = market.quotes[getAssetMarketSymbol(asset)];
        val =
          dateStr === today && quote?.price != null
            ? quote.price * getLatestFxRate(quote.currency, baseCurrency, market.fx)
            : getMarketUnitPriceInBaseAtDate(quote, dateStr, baseCurrency, market.fx);
      } else if (asset.type === 'insurance') {
        const sorted = sortValuations(asset.valuations);
        const latestDate = sorted.length > 0 ? sorted[sorted.length - 1].date : null;
        if (latestDate && dateStr > latestDate) {
          val = null;
        } else {
          val = getManualValueAtDate(sorted, dateStr, interpolationMode);
        }
      } else {
        val = getManualValueAtDate(asset.valuations, dateStr, interpolationMode);
      }
      if (val !== null && val > 0 && !baselines.has(asset.id)) {
        baselines.set(asset.id, val);
      }
      row[asset.id] = val;
    }

    return { dateStr, row };
  });

  return rawByDate.map(({ dateStr, row }) => {
    const point: ComparisonPoint = {
      date: dateStr,
      label: formatChartDate(dateStr, showYear),
    };
    for (const key of keys) {
      const base = baselines.get(key);
      const curr = row[key];
      if (base && base > 0 && curr !== null) {
        point[key] = Number((((curr - base) / base) * 100).toFixed(2));
      } else {
        point[key] = null;
      }
    }
    return point;
  });
}
