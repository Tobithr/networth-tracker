import {
  CheckCircle2,
  Database,
  Download,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import type { CurrencyCode } from '../types';

interface HeaderProps {
  currency: CurrencyCode;
  theme: 'dark' | 'light';
  isDemo: boolean;
  isSyncing: boolean;
  isSaving: boolean;
  syncedAt: string | null;
  lastSavedAt: string | null;
  hasEtfs: boolean;
  onRefreshPrices: () => void;
  onAddAsset: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
  onClearDemo: () => void;
}

function formatTimeAgo(iso: string | null): string {
  if (!iso) return 'Not synced yet';
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function Header({
  currency,
  theme,
  isDemo,
  isSyncing,
  isSaving,
  syncedAt,
  hasEtfs,
  onRefreshPrices,
  onAddAsset,
  onOpenSettings,
  onToggleTheme,
  onClearDemo,
}: HeaderProps) {
  const isDark = theme === 'dark';

  return (
    <header
      className={`sticky top-0 z-30 border-b backdrop-blur-xl transition-colors ${
        isDark
          ? 'border-slate-800/80 bg-slate-950/85'
          : 'border-slate-200/90 bg-white/85'
      }`}
    >
      {isDemo && (
        <div className="bg-indigo-600/90 px-4 py-2 text-xs font-medium text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>
                You are viewing the <strong>Sample Portfolio</strong> (with live online ETF, Fund &amp; Gold prices).
                Replace or clear it anytime to track your own net worth.
              </span>
            </div>
            <button
              onClick={onClearDemo}
              className="inline-flex items-center gap-1.5 rounded-md bg-white/15 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-white/25"
            >
              <Trash2 className="h-3 w-3" />
              Clear Demo & Start Fresh
            </button>
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-500/20">
            <svg className="h-5 w-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 17l6-6 4 4 8-8" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 7h4v4" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight sm:text-lg">NetWorth</h1>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase ${
                  isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {currency}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                {isSaving ? (
                  <>
                    <Database className="h-3 w-3 animate-pulse text-amber-400" />
                    Saving locally…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                    Saved locally
                  </>
                )}
              </span>
              {hasEtfs && (
                <>
                  <span>•</span>
                  <span>
                    {isSyncing ? 'Updating live prices…' : `Prices: ${formatTimeAgo(syncedAt)}`}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {hasEtfs && (
            <button
              onClick={onRefreshPrices}
              disabled={isSyncing}
              title="Refresh live ETF prices & exchange rates"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition disabled:opacity-50 ${
                isDark
                  ? 'border-slate-800 bg-slate-900 text-slate-200 hover:border-slate-700 hover:bg-slate-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin text-emerald-400' : ''}`} />
              <span className="hidden sm:inline">{isSyncing ? 'Syncing…' : 'Refresh Prices'}</span>
            </button>
          )}

          <a
            href="/api/portfolio/export"
            title="Download local JSON backup"
            className={`inline-flex items-center justify-center rounded-lg border p-2 transition ${
              isDark
                ? 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:bg-slate-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Download className="h-4 w-4" />
          </a>

          <button
            onClick={onToggleTheme}
            title={`Switch to ${isDark ? 'light' : 'dark'} theme`}
            className={`inline-flex items-center justify-center rounded-lg border p-2 transition ${
              isDark
                ? 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:bg-slate-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            onClick={onOpenSettings}
            title="Settings & Backup"
            className={`inline-flex items-center justify-center rounded-lg border p-2 transition ${
              isDark
                ? 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:bg-slate-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Settings className="h-4 w-4" />
          </button>

          <button
            onClick={onAddAsset}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            Add Asset
          </button>
        </div>
      </div>
    </header>
  );
}
