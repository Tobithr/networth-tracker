import { Briefcase, Coins, Globe, Shield, Sparkles, TrendingUp } from 'lucide-react';
import type { AssetType } from '../types';

interface EmptyStateProps {
  theme: 'dark' | 'light';
  onAddAsset: (type: AssetType) => void;
  onLoadDemo: () => void;
}

export function EmptyState({ theme, onAddAsset, onLoadDemo }: EmptyStateProps) {
  const isDark = theme === 'dark';

  return (
    <div
      className={`mx-auto my-10 max-w-3xl rounded-3xl border p-8 text-center sm:p-12 ${
        isDark
          ? 'border-slate-800/80 bg-gradient-to-b from-slate-900/90 to-slate-950'
          : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
        <TrendingUp className="h-7 w-7" />
      </div>

      <h2 className="mt-5 text-2xl font-bold tracking-tight sm:text-3xl">
        Track Your Entire Net Worth in One Place
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-400">
        Add your ETFs, Fonds (mutual funds), and physical Gold for automatic live &amp; historical
        price updates, track your annual insurance policies and cash reserves, and compare how
        everything performed — saved privately on your Mac.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
        <button
          onClick={() => onAddAsset('etf')}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
        >
          <Globe className="h-4 w-4" />
          Add ETF
        </button>

        <button
          onClick={() => onAddAsset('fund')}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
            isDark
              ? 'border-purple-500/30 bg-purple-500/10 text-purple-300 hover:bg-purple-500/20'
              : 'border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100'
          }`}
        >
          <Briefcase className="h-4 w-4" />
          Add Fonds
        </button>

        <button
          onClick={() => onAddAsset('gold')}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
            isDark
              ? 'border-yellow-500/30 bg-yellow-500/10 text-yellow-300 hover:bg-yellow-500/20'
              : 'border-yellow-300 bg-yellow-50 text-yellow-700 hover:bg-yellow-100'
          }`}
        >
          <Coins className="h-4 w-4" />
          Add Gold
        </button>

        <button
          onClick={() => onAddAsset('insurance')}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
            isDark
              ? 'border-slate-700 bg-slate-800/80 text-slate-100 hover:bg-slate-800'
              : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
          }`}
        >
          <Shield className="h-4 w-4 text-indigo-400" />
          Add Insurance
        </button>

        <button
          onClick={onLoadDemo}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
            isDark
              ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20'
              : 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
          }`}
        >
          <Sparkles className="h-4 w-4" />
          Sample Portfolio
        </button>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-4 text-left sm:grid-cols-3">
        <div
          className={`rounded-2xl border p-4 ${
            isDark ? 'border-slate-800/80 bg-slate-900/50' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="text-xs font-bold text-emerald-400">Live ETFs, Fonds &amp; Gold</div>
          <p className="mt-1 text-xs text-slate-400">
            Search ETFs &amp; Fonds by ISIN, WKN, or name, or enter Gold in grams/ounces — prices
            update online automatically.
          </p>
        </div>
        <div
          className={`rounded-2xl border p-4 ${
            isDark ? 'border-slate-800/80 bg-slate-900/50' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="text-xs font-bold text-indigo-400">Annual Insurance Log</div>
          <p className="mt-1 text-xs text-slate-400">
            Record yearly statements with reminders when an annual update is due.
          </p>
        </div>
        <div
          className={`rounded-2xl border p-4 ${
            isDark ? 'border-slate-800/80 bg-slate-900/50' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="text-xs font-bold text-sky-400">100% Local &amp; Private</div>
          <p className="mt-1 text-xs text-slate-400">
            Every change saves automatically to a local JSON file on your Mac. No cloud account needed.
          </p>
        </div>
      </div>
    </div>
  );
}
