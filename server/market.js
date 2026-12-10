import { readMarketCache, writeMarketCache } from './storage.js';

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const TROY_OZ_TO_GRAMS = 31.1034768;
export const GOLD_SYMBOL = 'XAU_GRAM';

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9,de;q=0.8',
};

const ISIN_REGEX = /^[A-Z]{2}[A-Z0-9]{10}$/;
const WKN_REGEX = /^[A-Z0-9]{6}$/;

// Map Yahoo-style suffixes <-> StockAnalysis exchange prefixes
const SUFFIX_TO_SA_PREFIX = {
  DE: 'ETR',
  F: 'FRA',
  AS: 'AMS',
  MI: 'BIT',
  PA: 'EPA',
  SW: 'SWX',
  L: 'LON',
  TO: 'TSX',
  MC: 'BME',
  VI: 'VIE',
  BR: 'EBR',
};

const SA_PREFIX_TO_SUFFIX = {
  ETR: 'DE',
  FRA: 'F',
  AMS: 'AS',
  BIT: 'MI',
  EPA: 'PA',
  SWX: 'SW',
  LON: 'L',
  TSX: 'TO',
  BME: 'MC',
  VIE: 'VI',
  EBR: 'BR',
};

const SA_PREFIX_TO_EXCHANGE_LABEL = {
  ETR: 'XETRA',
  FRA: 'Frankfurt',
  AMS: 'Euronext Amsterdam',
  BIT: 'Borsa Italiana',
  EPA: 'Euronext Paris',
  SWX: 'SIX Swiss',
  LON: 'London SE',
  TSX: 'Toronto SE',
  BME: 'Madrid',
  VIE: 'Vienna',
  EBR: 'Brussels',
};

const SA_PREFIX_TO_CURRENCY = {
  ETR: 'EUR',
  FRA: 'EUR',
  AMS: 'EUR',
  BIT: 'EUR',
  EPA: 'EUR',
  BME: 'EUR',
  VIE: 'EUR',
  EBR: 'EUR',
  ELI: 'EUR',
  HEL: 'EUR',
  MUN: 'EUR',
  STU: 'EUR',
  SWX: 'CHF',
  LON: 'GBP',
  TSX: 'CAD',
};

function formatDateYmd(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function yearsAgoYmd(years) {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return formatDateYmd(d);
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      headers: { ...HEADERS, ...(options.headers || {}) },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resolve ETF name from justETF profile page title for an ISIN.
 */
async function fetchJustEtfName(isin) {
  try {
    const res = await fetchWithTimeout(
      `https://www.justetf.com/en/etf-profile.html?isin=${encodeURIComponent(isin)}`,
      { headers: { Accept: 'text/html' } },
      8000
    );
    if (!res.ok) return isin;
    const html = await res.text();
    const match = html.match(/<title>([^<]+)<\/title>/i);
    if (!match) return isin;
    const clean = match[1].split('|')[0].trim();
    return clean || isin;
  } catch {
    return isin;
  }
}

/**
 * Fetch live quote + 5Y daily history directly from justETF by ISIN.
 */
async function fetchJustEtfChart(isin, baseCurrency = 'EUR') {
  const supported = new Set(['EUR', 'USD', 'CHF', 'GBP']);
  const curr = supported.has(baseCurrency.toUpperCase()) ? baseCurrency.toUpperCase() : 'EUR';
  const dateFrom = yearsAgoYmd(5);
  const dateTo = formatDateYmd(new Date());

  const url =
    `https://www.justetf.com/api/etfs/${encodeURIComponent(isin)}/performance-chart` +
    `?locale=en&currency=${curr}&valuesType=MARKET_VALUE&reduceData=false&includeDividends=false` +
    `&dateFrom=${dateFrom}&dateTo=${dateTo}`;

  const [chartRes, name] = await Promise.all([fetchWithTimeout(url), fetchJustEtfName(isin)]);
  if (!chartRes.ok) {
    throw new Error(`justETF returned HTTP ${chartRes.status} for ${isin}`);
  }
  const data = await chartRes.json();

  const series = Array.isArray(data?.series) ? data.series : [];
  const byDate = new Map();
  for (const pt of series) {
    const val = pt?.value?.raw;
    if (pt?.date && typeof val === 'number' && Number.isFinite(val) && val > 0) {
      byDate.set(pt.date, Number(val.toFixed(6)));
    }
  }

  const latestPrice =
    typeof data?.latestQuote?.raw === 'number' && Number.isFinite(data.latestQuote.raw)
      ? Number(data.latestQuote.raw.toFixed(6))
      : null;
  const latestDate = data?.latestQuoteDate || dateTo;

  if (latestPrice !== null && latestDate) {
    byDate.set(latestDate, latestPrice);
  }

  const history = Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, close]) => ({ date, close }));

  if (history.length === 0 && latestPrice === null) {
    throw new Error(`No price data found for ISIN ${isin}`);
  }

  const price = latestPrice ?? history[history.length - 1].close;
  const previousClose =
    typeof data?.price?.raw === 'number' && Number.isFinite(data.price.raw)
      ? Number(data.price.raw.toFixed(6))
      : history.length >= 2
        ? history[history.length - 2].close
        : price;

  return {
    symbol: isin,
    name,
    shortName: name,
    exchange: 'justETF (EU)',
    currency: curr,
    price,
    previousClose,
    regularMarketTime: `${latestDate}T16:30:00.000Z`,
    fetchedAt: new Date().toISOString(),
    history,
  };
}

/**
 * Resolve a German WKN (e.g. 849105, 984811) or search term to ISIN(s) via Onvista search.
 */
async function searchOnvistaInstruments(query) {
  try {
    const res = await fetchWithTimeout(
      `https://api.onvista.de/api/v1/instruments/query?searchValue=${encodeURIComponent(query)}`,
      {},
      7000
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.list) ? data.list : [];
  } catch {
    return [];
  }
}

/**
 * Search mutual funds (Fonds) via Financial Times Markets API (+ WKN lookup via Onvista).
 */
async function searchFtFunds(query, baseCurrency = 'EUR') {
  const q = String(query || '').trim();
  const upper = q.toUpperCase();
  const queriesToTry = [q];

  // If user typed a 6-char German WKN (e.g. 984811 or 849105), resolve its ISIN first via Onvista
  if (WKN_REGEX.test(upper)) {
    const onvistaHits = await searchOnvistaInstruments(upper);
    for (const hit of onvistaHits.slice(0, 3)) {
      if (hit?.isin && ISIN_REGEX.test(hit.isin.toUpperCase())) {
        queriesToTry.unshift(hit.isin.toUpperCase());
      }
    }
  }

  const seen = new Set();
  const results = [];

  for (const term of queriesToTry) {
    try {
      const res = await fetchWithTimeout(
        `https://markets.ft.com/data/searchapi/searchsecurities?query=${encodeURIComponent(term)}`,
        {},
        9000
      );
      if (!res.ok) continue;
      const data = await res.json();
      const list = Array.isArray(data?.data?.security) ? data.data.security : [];

      for (const item of list) {
        if (!item?.symbol || !item?.name) continue;
        // Prioritize Funds / ETFs on FT
        const cls = String(item.assetClass || '');
        if (cls && cls !== 'Funds' && cls !== 'ETFs') continue;

        const rawSymbol = String(item.symbol).toUpperCase();
        const [codePart, currPart] = rawSymbol.split(':');
        const symbolKey = `FUND:${rawSymbol}`;
        if (seen.has(symbolKey)) continue;
        seen.add(symbolKey);

        results.push({
          symbol: symbolKey,
          name: item.name,
          shortName: item.name,
          exchange: currPart ? `Fund (${currPart})` : 'Fund',
          exchangeCode: item.xid || 'FT',
          quoteType: 'FUND',
          isin: ISIN_REGEX.test(codePart) ? codePart : undefined,
          ftXid: item.xid || undefined,
        });
      }
      if (results.length >= 10) break;
    } catch {
      // continue
    }
  }

  // Sort baseCurrency matches first
  const targetCurr = `(${baseCurrency.toUpperCase()})`;
  results.sort((a, b) => {
    const aMatch = a.exchange.includes(targetCurr) ? 1 : 0;
    const bMatch = b.exchange.includes(targetCurr) ? 1 : 0;
    return bMatch - aMatch;
  });

  return results.slice(0, 12);
}

/**
 * Fetch 5Y daily NAV history + latest price for a Mutual Fund via Financial Times Chart API.
 * Accepts: "FUND:DE0008491051:EUR", "DE0008491051:EUR", or plain ISIN "DE0008491051".
 */
async function fetchFtFundChart(rawInput, baseCurrency = 'EUR') {
  const cleaned = String(rawInput).trim().toUpperCase().replace(/^FUND:/, '');
  const [baseCode, explicitCurr] = cleaned.split(':');

  // Resolve FT xid via FT search
  const searchTerm = explicitCurr ? cleaned : baseCode;
  let searchRes = await fetchWithTimeout(
    `https://markets.ft.com/data/searchapi/searchsecurities?query=${encodeURIComponent(searchTerm)}`,
    {},
    9000
  );
  let searchData = searchRes.ok ? await searchRes.json() : null;
  let list = Array.isArray(searchData?.data?.security) ? searchData.data.security : [];

  if (list.length === 0 && explicitCurr) {
    // Retry with base ISIN without currency suffix
    searchRes = await fetchWithTimeout(
      `https://markets.ft.com/data/searchapi/searchsecurities?query=${encodeURIComponent(baseCode)}`,
      {},
      9000
    );
    searchData = searchRes.ok ? await searchRes.json() : null;
    list = Array.isArray(searchData?.data?.security) ? searchData.data.security : [];
  }

  if (list.length === 0) {
    throw new Error(`Fund not found on Financial Times: ${baseCode}`);
  }

  // Pick exact symbol match, or baseCurrency match, or first hit
  const chosen =
    list.find((x) => String(x.symbol).toUpperCase() === cleaned) ||
    list.find((x) => String(x.symbol).toUpperCase().endsWith(`:${baseCurrency.toUpperCase()}`)) ||
    list[0];

  const xid = chosen.xid;
  if (!xid) {
    throw new Error(`Missing chart identifier for fund ${chosen.name || baseCode}`);
  }

  const body = {
    days: 1825,
    dataNormalized: false,
    dataPeriod: 'Day',
    dataInterval: 1,
    realtime: false,
    yFormat: '0.###',
    timeServiceFormat: 'JSON',
    rulerIntradayStart: 26,
    rulerIntradayStop: 3,
    rulerInterdayStart: 10957,
    rulerInterdayStop: 365,
    returnDateType: 'ISO8601',
    elements: [{ Label: 'fund', Type: 'price', Symbol: String(xid) }],
  };

  const chartRes = await fetchWithTimeout('https://markets.ft.com/data/chartapi/series', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!chartRes.ok) {
    throw new Error(`FT Fund chart API returned HTTP ${chartRes.status}`);
  }

  const chartData = await chartRes.json();
  const dates = Array.isArray(chartData?.Dates) ? chartData.Dates : [];
  const element = chartData?.Elements?.[0];
  const closeSeries =
    element?.ComponentSeries?.find((c) => c.Type === 'Close')?.Values || [];

  const byDate = new Map();
  for (let i = 0; i < Math.min(dates.length, closeSeries.length); i++) {
    const val = closeSeries[i];
    const dateStr = typeof dates[i] === 'string' ? dates[i].slice(0, 10) : null;
    if (!dateStr || typeof val !== 'number' || !Number.isFinite(val) || val <= 0) continue;
    byDate.set(dateStr, Number(val.toFixed(6)));
  }

  const history = Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, close]) => ({ date, close }));

  if (history.length === 0) {
    throw new Error(`No historical NAV prices returned for ${chosen.name || baseCode}`);
  }

  const price = history[history.length - 1].close;
  const previousClose = history.length >= 2 ? history[history.length - 2].close : price;
  const currency =
    element?.Currency ||
    (String(chosen.symbol || '').includes(':') ? String(chosen.symbol).split(':')[1] : 'EUR');

  return {
    symbol: `FUND:${String(chosen.symbol || cleaned).toUpperCase()}`,
    name: chosen.name || element?.CompanyName || baseCode,
    shortName: chosen.name || element?.CompanyName || baseCode,
    exchange: `Fund NAV (${currency})`,
    currency: String(currency).toUpperCase(),
    price,
    previousClose,
    regularMarketTime: `${history[history.length - 1].date}T18:00:00.000Z`,
    fetchedAt: new Date().toISOString(),
    history,
  };
}

/**
 * Fetch live & 5Y daily Gold price per 1 GRAM of fine gold in the requested currency.
 * Uses Xetra-Gold (DE000A0S9GB0 = 1.000g physical gold) via justETF for rock-solid 5Y daily
 * history in EUR/USD/CHF/GBP, optionally enriched with real-time spot from Onvista when available.
 */
async function fetchGoldGramChart(baseCurrency = 'EUR') {
  const curr = baseCurrency.toUpperCase();

  // Primary 5Y daily gold price per gram (1 share of Xetra-Gold DE000A0S9GB0 = 1g fine gold)
  let baseSeries;
  try {
    baseSeries = await fetchJustEtfChart('DE000A0S9GB0', curr);
  } catch {
    // Fallback to StockAnalysis ETR-4GLD (1g fine gold in EUR)
    baseSeries = await fetchStockAnalysisChart('4GLD.DE');
  }

  let livePricePerGram = baseSeries.price;
  let regularMarketTime = baseSeries.regularMarketTime;

  // Try to enrich with live 24h Gold spot price from Onvista (XAU/USD -> convert to baseCurrency / 31.1034768)
  try {
    const snapRes = await fetchWithTimeout(
      'https://api.onvista.de/api/v1/precious_metals/1326189/snapshot',
      {},
      5000
    );
    if (snapRes.ok) {
      const snap = await snapRes.json();
      const usdPerOz = snap?.quote?.last;
      if (typeof usdPerOz === 'number' && Number.isFinite(usdPerOz) && usdPerOz > 0) {
        let fxRate = 1;
        if (curr !== 'USD') {
          const fx = await fetchFxSeries('USD', curr);
          fxRate = fx.rate || 1;
        }
        const spotPerGram = Number(((usdPerOz * fxRate) / TROY_OZ_TO_GRAMS).toFixed(4));
        // Sanity check: only apply if within 15% of Xetra-Gold reference
        if (!livePricePerGram || Math.abs(spotPerGram - livePricePerGram) / livePricePerGram < 0.15) {
          livePricePerGram = spotPerGram;
          regularMarketTime = snap?.quote?.datetimeLast || new Date().toISOString();
          const today = formatDateYmd(new Date());
          const history = [...baseSeries.history];
          if (history.length === 0 || history[history.length - 1].date < today) {
            history.push({ date: today, close: spotPerGram });
          } else {
            history[history.length - 1] = { date: today, close: spotPerGram };
          }
          baseSeries.history = history;
        }
      }
    }
  } catch {
    // Keep Xetra-Gold 1g price cleanly
  }

  return {
    symbol: GOLD_SYMBOL,
    name: 'Gold (Fine Gold per Gram)',
    shortName: 'Gold Spot',
    exchange: `Gold Spot (${curr}/g)`,
    currency: baseSeries.currency || curr,
    price: livePricePerGram,
    previousClose: baseSeries.previousClose,
    regularMarketTime,
    fetchedAt: new Date().toISOString(),
    history: baseSeries.history,
  };
}

/**
 * Convert a user/Yahoo symbol (e.g. "VWCE.DE", "ETR-VWCE", "VOO") into candidate StockAnalysis (type, id) pairs.
 */
function resolveStockAnalysisCandidates(symbol) {
  const sym = symbol.trim().toUpperCase();

  if (sym.includes('-')) {
    const prefix = sym.split('-')[0];
    return [
      {
        type: 'a',
        id: sym,
        currency: SA_PREFIX_TO_CURRENCY[prefix] || 'EUR',
        exchange: SA_PREFIX_TO_EXCHANGE_LABEL[prefix] || prefix,
      },
    ];
  }

  if (sym.includes('.')) {
    const [base, suffix] = sym.split('.');
    const saPrefix = SUFFIX_TO_SA_PREFIX[suffix];
    const candidates = [];
    if (saPrefix) {
      candidates.push({
        type: 'a',
        id: `${saPrefix}-${base}`,
        currency: SA_PREFIX_TO_CURRENCY[saPrefix] || 'EUR',
        exchange: SA_PREFIX_TO_EXCHANGE_LABEL[saPrefix] || saPrefix,
      });
      if (suffix === 'DE') {
        candidates.push({
          type: 'a',
          id: `FRA-${base}`,
          currency: 'EUR',
          exchange: 'Frankfurt',
        });
      }
    }
    return candidates;
  }

  return [
    { type: 'e', id: sym, currency: 'USD', exchange: 'US' },
    { type: 's', id: sym, currency: 'USD', exchange: 'US' },
  ];
}

/**
 * Fetch live quote + daily history from StockAnalysis.
 */
async function fetchStockAnalysisChart(symbol) {
  const candidates = resolveStockAnalysisCandidates(symbol);
  if (candidates.length === 0) {
    throw new Error(`Unsupported ticker format: ${symbol}`);
  }

  let lastErr = null;
  for (const cand of candidates) {
    try {
      const [quoteRes, histRes] = await Promise.all([
        fetchWithTimeout(`https://stockanalysis.com/api/quotes/${cand.type}/${encodeURIComponent(cand.id)}`),
        fetchWithTimeout(
          `https://stockanalysis.com/api/symbol/${cand.type}/${encodeURIComponent(cand.id)}/history?type=chart`
        ),
      ]);

      if (!quoteRes.ok && !histRes.ok) {
        lastErr = new Error(`Ticker ${symbol} not found (HTTP ${quoteRes.status})`);
        continue;
      }

      const quoteJson = quoteRes.ok ? await quoteRes.json() : null;
      const histJson = histRes.ok ? await histRes.json() : null;
      const qData = quoteJson?.data;
      const rawPoints = Array.isArray(histJson?.data) ? histJson.data : [];

      const byDate = new Map();
      const fiveYearsAgo = yearsAgoYmd(5);
      for (const pair of rawPoints) {
        if (!Array.isArray(pair) || pair.length < 2) continue;
        const [tsMs, close] = pair;
        if (typeof tsMs !== 'number' || typeof close !== 'number' || !Number.isFinite(close) || close <= 0) {
          continue;
        }
        const dateStr = formatDateYmd(new Date(tsMs));
        if (dateStr < fiveYearsAgo) continue;
        byDate.set(dateStr, Number(close.toFixed(6)));
      }

      const livePrice =
        typeof qData?.p === 'number' && Number.isFinite(qData.p) && qData.p > 0
          ? Number(qData.p.toFixed(6))
          : null;

      if (livePrice !== null) {
        const tradeDate =
          typeof qData?.td === 'string' && qData.td.length >= 10
            ? qData.td.slice(0, 10)
            : typeof qData?.ts === 'number'
              ? formatDateYmd(new Date(qData.ts))
              : formatDateYmd(new Date());
        byDate.set(tradeDate, livePrice);
      }

      const history = Array.from(byDate.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, close]) => ({ date, close }));

      if (history.length === 0 && livePrice === null) {
        lastErr = new Error(`No market data available for ${symbol}`);
        continue;
      }

      const price = livePrice ?? history[history.length - 1].close;
      const previousClose =
        typeof qData?.cl === 'number' && Number.isFinite(qData.cl) && qData.cl > 0
          ? Number(qData.cl.toFixed(6))
          : history.length >= 2
            ? history[history.length - 2].close
            : price;

      let displayName = symbol;
      try {
        const sr = await fetchWithTimeout(
          `https://stockanalysis.com/api/search?q=${encodeURIComponent(cand.id.includes('-') ? cand.id.split('-')[1] : cand.id)}`,
          {},
          5000
        );
        if (sr.ok) {
          const sj = await sr.json();
          const hit = (sj?.data || []).find(
            (x) => String(x.id).toUpperCase() === cand.id.toUpperCase()
          );
          if (hit?.n) displayName = hit.n;
        }
      } catch {
        // fallback to symbol
      }

      return {
        symbol: symbol.trim().toUpperCase(),
        name: displayName,
        shortName: displayName,
        exchange: qData?.ex || cand.exchange,
        currency: cand.currency,
        price,
        previousClose,
        regularMarketTime:
          typeof qData?.ts === 'number'
            ? new Date(qData.ts).toISOString()
            : new Date().toISOString(),
        fetchedAt: new Date().toISOString(),
        history,
      };
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr || new Error(`Could not fetch quote for ${symbol}`);
}

/**
 * Search ETFs, Mutual Funds (Fonds), or Stocks by ISIN, WKN, ticker, or name.
 * kind: 'etf' | 'fund' | 'all'
 */
export async function searchSecurities(query, baseCurrency = 'EUR', kind = 'all') {
  const q = String(query || '').trim();
  if (!q) return [];
  const upper = q.toUpperCase();

  // Dedicated Mutual Fund (Fonds) search
  if (kind === 'fund') {
    const ftFunds = await searchFtFunds(q, baseCurrency);
    if (ftFunds.length > 0) return ftFunds;
    // Fallback: if user pasted an ETF ISIN into Fund tab, check justETF too
    if (ISIN_REGEX.test(upper)) {
      try {
        const quoteRes = await fetchWithTimeout(
          `https://www.justetf.com/api/etfs/${encodeURIComponent(upper)}/quote?locale=en&currency=${baseCurrency}`
        );
        if (quoteRes.ok) {
          const name = await fetchJustEtfName(upper);
          return [
            {
              symbol: upper,
              name,
              shortName: name,
              exchange: `justETF (${baseCurrency})`,
              exchangeCode: 'JUSTETF',
              quoteType: 'ETF',
              isin: upper,
            },
          ];
        }
      } catch {
        // ignore
      }
    }
    return [];
  }

  // 1. Direct ISIN search: try justETF first (ETFs), then Financial Times (Fonds)
  if (ISIN_REGEX.test(upper)) {
    try {
      const quoteRes = await fetchWithTimeout(
        `https://www.justetf.com/api/etfs/${encodeURIComponent(upper)}/quote?locale=en&currency=${baseCurrency}`
      );
      if (quoteRes.ok) {
        const name = await fetchJustEtfName(upper);
        return [
          {
            symbol: upper,
            name,
            shortName: name,
            exchange: `justETF (${baseCurrency})`,
            exchangeCode: 'JUSTETF',
            quoteType: 'ETF',
            isin: upper,
          },
        ];
      }
    } catch {
      // fall through
    }
    const ftFallback = await searchFtFunds(upper, baseCurrency);
    if (ftFallback.length > 0) return ftFallback;
  }

  // 2. StockAnalysis search (European ETFs + US ETFs & Stocks)
  const cleanQuery = upper.includes('.') ? upper.split('.')[0] : q;
  const res = await fetchWithTimeout(
    `https://stockanalysis.com/api/search?q=${encodeURIComponent(cleanQuery)}`
  );
  if (!res.ok) {
    throw new Error(`Market search returned HTTP ${res.status}`);
  }
  const data = await res.json();
  const rows = Array.isArray(data?.data) ? data.data : [];

  const mapped = [];
  const seen = new Set();

  for (const item of rows) {
    if (!item?.id || !item?.n) continue;
    const rawId = String(item.id).toUpperCase();
    const isIntl = rawId.includes('-');
    let displaySymbol = rawId;
    let exchange = 'US';
    let exchangeCode = 'US';

    if (isIntl) {
      const [prefix, ticker] = rawId.split('-');
      const suffix = SA_PREFIX_TO_SUFFIX[prefix];
      if (!suffix) continue;
      displaySymbol = `${ticker}.${suffix}`;
      exchange = SA_PREFIX_TO_EXCHANGE_LABEL[prefix] || prefix;
      exchangeCode = prefix;
    }

    if (seen.has(displaySymbol)) continue;
    seen.add(displaySymbol);

    const quoteType = item.t === 'e' || item.st === 'e' ? 'ETF' : item.st === 'f' ? 'FUND' : 'EQUITY';
    mapped.push({
      symbol: displaySymbol,
      name: item.n,
      shortName: item.n,
      exchange,
      exchangeCode,
      quoteType,
    });
  }

  const isEur = baseCurrency.toUpperCase() === 'EUR';
  const score = (item) => {
    let s = 0;
    if (item.quoteType === 'ETF') s += 40;
    if (item.symbol === upper) s += 100;
    if (isEur) {
      if (item.symbol.endsWith('.DE')) s += 35;
      else if (item.symbol.endsWith('.F')) s += 25;
      else if (item.symbol.endsWith('.AS') || item.symbol.endsWith('.PA') || item.symbol.endsWith('.MI')) s += 20;
      else if (item.symbol.endsWith('.SW') || item.symbol.endsWith('.L')) s += 10;
    } else if (baseCurrency.toUpperCase() === 'USD') {
      if (!item.symbol.includes('.')) s += 30;
    }
    return s;
  };

  mapped.sort((a, b) => score(b) - score(a));
  return mapped.slice(0, 12);
}

/**
 * Fetch quote + 5Y historical chart for an ETF, Mutual Fund ("FUND:..."), ISIN, or Gold ("XAU_GRAM").
 */
export async function fetchSecurityChart(symbol, { baseCurrency = 'EUR', force = false } = {}) {
  const key = String(symbol).trim().toUpperCase();
  const isGold = key === GOLD_SYMBOL;
  const isFund = key.startsWith('FUND:');
  const isIsin = ISIN_REGEX.test(key);
  const cacheKey = isGold || isIsin ? `${key}:${baseCurrency.toUpperCase()}` : key;

  const cache = readMarketCache();
  const cached = cache.quotes[cacheKey];

  if (!force && cached && cached.fetchedAt) {
    const age = Date.now() - new Date(cached.fetchedAt).getTime();
    if (age < CACHE_TTL_MS && Array.isArray(cached.history) && cached.history.length > 0) {
      return { data: cached, fromCache: true, stale: false };
    }
  }

  try {
    let parsed;
    if (isGold) {
      parsed = await fetchGoldGramChart(baseCurrency);
    } else if (isFund) {
      parsed = await fetchFtFundChart(key, baseCurrency);
    } else if (isIsin) {
      // Try justETF first (UCITS ETFs), then fall back to FT (Mutual Funds)
      try {
        parsed = await fetchJustEtfChart(key, baseCurrency);
      } catch {
        parsed = await fetchFtFundChart(key, baseCurrency);
        parsed.symbol = key;
      }
    } else {
      parsed = await fetchStockAnalysisChart(key);
    }

    const latestCache = readMarketCache();
    latestCache.quotes[cacheKey] = parsed;
    writeMarketCache(latestCache);
    return { data: parsed, fromCache: false, stale: false };
  } catch (err) {
    if (cached) {
      return { data: cached, fromCache: true, stale: true, error: err.message };
    }
    throw err;
  }
}

/**
 * Fetch 5Y daily FX series from Frankfurter (ECB official rates).
 */
export async function fetchFxSeries(fromCurrency, toCurrency, { force = false } = {}) {
  const from = String(fromCurrency || '').toUpperCase();
  const to = String(toCurrency || '').toUpperCase();
  if (!from || !to || from === to) {
    return {
      pair: `${from}${to}`,
      from,
      to,
      rate: 1,
      history: [],
      fetchedAt: new Date().toISOString(),
    };
  }

  const pairKey = `${from}${to}`;
  const cache = readMarketCache();
  const cached = cache.fx[pairKey];

  if (!force && cached && cached.fetchedAt) {
    const age = Date.now() - new Date(cached.fetchedAt).getTime();
    if (age < CACHE_TTL_MS && Array.isArray(cached.history) && cached.history.length > 0) {
      return { ...cached, fromCache: true, stale: false };
    }
  }

  try {
    const dateFrom = yearsAgoYmd(5);
    const dateTo = formatDateYmd(new Date());
    const url = `https://api.frankfurter.dev/v1/${dateFrom}..${dateTo}?base=${encodeURIComponent(from)}&symbols=${encodeURIComponent(to)}`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) {
      throw new Error(`Frankfurter FX API returned HTTP ${res.status}`);
    }
    const data = await res.json();
    const ratesObj = data?.rates || {};
    const history = Object.entries(ratesObj)
      .map(([date, obj]) => ({ date, close: Number(obj?.[to]) }))
      .filter((p) => Number.isFinite(p.close) && p.close > 0)
      .sort((a, b) => a.date.localeCompare(b.date));

    const rate = history.length > 0 ? history[history.length - 1].close : 1;
    const entry = {
      pair: pairKey,
      from,
      to,
      rate,
      history,
      fetchedAt: new Date().toISOString(),
    };

    const latestCache = readMarketCache();
    latestCache.fx[pairKey] = entry;
    writeMarketCache(latestCache);
    return { ...entry, fromCache: false, stale: false };
  } catch (err) {
    if (cached) {
      return { ...cached, fromCache: true, stale: true, error: err.message };
    }
    throw err;
  }
}

export async function syncPortfolioMarketData(symbols, baseCurrency = 'EUR', force = false) {
  const uniqueSymbols = Array.from(
    new Set(
      (Array.isArray(symbols) ? symbols : [])
        .map((s) => String(s || '').trim().toUpperCase())
        .filter(Boolean)
    )
  );

  const quotes = {};
  const errors = {};
  const currenciesNeeded = new Set();

  const batchSize = 4;
  for (let i = 0; i < uniqueSymbols.length; i += batchSize) {
    const batch = uniqueSymbols.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (sym) => {
        try {
          const result = await fetchSecurityChart(sym, { baseCurrency, force });
          quotes[sym] = {
            ...result.data,
            stale: result.stale,
            error: result.error || null,
          };
          if (result.data.currency && result.data.currency.toUpperCase() !== baseCurrency.toUpperCase()) {
            currenciesNeeded.add(result.data.currency.toUpperCase());
          }
          if (result.error) {
            errors[sym] = result.error;
          }
        } catch (err) {
          errors[sym] = err.message || 'Failed to fetch quote';
        }
      })
    );
  }

  const fx = {};
  await Promise.all(
    Array.from(currenciesNeeded).map(async (curr) => {
      try {
        const fxData = await fetchFxSeries(curr, baseCurrency, { force });
        fx[`${curr}${baseCurrency.toUpperCase()}`] = fxData;
      } catch (err) {
        errors[`FX:${curr}->${baseCurrency}`] = err.message || 'Failed to fetch FX rate';
      }
    })
  );

  return {
    baseCurrency: baseCurrency.toUpperCase(),
    quotes,
    fx,
    errors,
    syncedAt: new Date().toISOString(),
  };
}
