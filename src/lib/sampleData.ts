import type { Portfolio } from '../types';

function yearsAgoIso(years: number, monthOffset = 0): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  d.setMonth(d.getMonth() + monthOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createDemoPortfolio(): Portfolio {
  const now = new Date().toISOString();
  return {
    version: 1,
    updatedAt: now,
    isDemo: true,
    settings: {
      currency: 'EUR',
      defaultRange: '1Y',
      interpolationMode: 'linear',
      theme: 'dark',
    },
    assets: [
      {
        id: 'demo-vwce',
        type: 'etf',
        name: 'Vanguard FTSE All-World (Acc)',
        ticker: 'VWCE.DE',
        isin: 'IE00BK5BQT80',
        shares: 215,
        totalInvested: 21800,
        color: '#10b981',
        notes: 'Core global equity ETF (Xetra)',
        createdAt: now,
      },
      {
        id: 'demo-eunl',
        type: 'etf',
        name: 'iShares Core MSCI World (Acc)',
        ticker: 'EUNL.DE',
        isin: 'IE00B4L5Y983',
        shares: 140,
        totalInvested: 11200,
        color: '#0ea5e9',
        notes: 'Developed markets ETF',
        createdAt: now,
      },
      {
        id: 'demo-sxr8',
        type: 'etf',
        name: 'iShares Core S&P 500 (Acc)',
        ticker: 'SXR8.DE',
        isin: 'IE00B5BMR087',
        shares: 18,
        totalInvested: 8400,
        color: '#14b8a6',
        notes: 'US large cap allocation',
        createdAt: now,
      },
      {
        id: 'demo-fund-uniglobal',
        type: 'fund',
        name: 'UniGlobal',
        ticker: 'FUND:DE0008491051:EUR',
        isin: 'DE0008491051',
        shares: 24,
        totalInvested: 9600,
        color: '#a855f7',
        notes: 'Union Investment global equity fund',
        createdAt: now,
      },
      {
        id: 'demo-gold',
        type: 'gold',
        name: 'Physical Gold (Krügerrand & Bars)',
        ticker: 'XAU_GRAM',
        goldWeight: 2,
        goldUnit: 'oz',
        totalInvested: 4900,
        color: '#eab308',
        notes: '2 × 1 oz fine gold coins',
        createdAt: now,
      },
      {
        id: 'demo-ins-1',
        type: 'insurance',
        name: 'Allianz Private Rentenversicherung',
        provider: 'Allianz',
        policyNumber: 'RV-482910',
        updateIntervalMonths: 12,
        color: '#6366f1',
        notes: 'Annual statement received every December',
        createdAt: now,
        valuations: [
          {
            id: 'v1',
            date: yearsAgoIso(3),
            value: 14200,
            contributed: 12600,
            note: 'Annual statement',
          },
          {
            id: 'v2',
            date: yearsAgoIso(2),
            value: 16450,
            contributed: 14400,
            note: 'Annual statement',
          },
          {
            id: 'v3',
            date: yearsAgoIso(1),
            value: 18920,
            contributed: 16200,
            note: 'Annual statement',
          },
          {
            id: 'v4',
            date: yearsAgoIso(0, -1),
            value: 21680,
            contributed: 18000,
            note: 'Latest annual statement',
          },
        ],
      },
      {
        id: 'demo-ins-2',
        type: 'insurance',
        name: 'Betriebliche Altersvorsorge (bAV)',
        provider: 'Debeka',
        policyNumber: 'BAV-10492',
        updateIntervalMonths: 12,
        color: '#8b5cf6',
        notes: 'Employer pension — update once per year',
        createdAt: now,
        valuations: [
          {
            id: 'b1',
            date: yearsAgoIso(3, -1),
            value: 7800,
            contributed: 7200,
          },
          {
            id: 'b2',
            date: yearsAgoIso(2, -1),
            value: 9350,
            contributed: 8600,
          },
          {
            id: 'b3',
            date: yearsAgoIso(1, -1),
            value: 10980,
            contributed: 10000,
            note: 'Needs upcoming annual update!',
          },
        ],
      },
      {
        id: 'demo-cash',
        type: 'cash',
        name: 'Tagesgeld Emergency Fund',
        provider: 'ING',
        color: '#f59e0b',
        notes: 'Liquid savings reserve',
        createdAt: now,
        valuations: [
          { id: 'c1', date: yearsAgoIso(2), value: 9500 },
          { id: 'c2', date: yearsAgoIso(1), value: 11200 },
          { id: 'c3', date: yearsAgoIso(0, -1), value: 12500 },
        ],
      },
    ],
  };
}
