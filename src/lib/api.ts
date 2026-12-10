import type {
  CurrencyCode,
  MarketDataState,
  MarketQuote,
  Portfolio,
  SecuritySearchResult,
} from '../types';

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.error) message = err.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export async function fetchPortfolio(): Promise<Portfolio> {
  const res = await fetch('/api/portfolio');
  return handleJson<Portfolio>(res);
}

export async function savePortfolio(portfolio: Portfolio): Promise<Portfolio> {
  const res = await fetch('/api/portfolio', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(portfolio),
  });
  return handleJson<Portfolio>(res);
}

export async function importPortfolio(data: unknown): Promise<Portfolio> {
  const res = await fetch('/api/portfolio/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return handleJson<Portfolio>(res);
}

export async function searchSecurities(
  query: string,
  baseCurrency: CurrencyCode,
  kind: 'all' | 'etf' | 'fund' = 'all'
): Promise<SecuritySearchResult[]> {
  const params = new URLSearchParams({ q: query, baseCurrency, kind });
  const res = await fetch(`/api/market/search?${params.toString()}`);
  const data = await handleJson<{ results: SecuritySearchResult[] }>(res);
  return data.results || [];
}

export async function fetchQuote(
  symbol: string,
  baseCurrency: CurrencyCode = 'EUR',
  force = false
): Promise<MarketQuote> {
  const params = new URLSearchParams({ baseCurrency });
  if (force) params.set('force', '1');
  const res = await fetch(
    `/api/market/quote/${encodeURIComponent(symbol)}?${params.toString()}`
  );
  return handleJson<MarketQuote>(res);
}

export async function syncMarketData(
  symbols: string[],
  baseCurrency: CurrencyCode,
  force = false
): Promise<MarketDataState> {
  const res = await fetch('/api/market/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ symbols, baseCurrency, force }),
  });
  return handleJson<MarketDataState>(res);
}
