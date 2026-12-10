import { useEffect, useState } from 'react';
import { CalendarPlus, X } from 'lucide-react';
import type { Asset, CurrencyCode, ValuationEntry } from '../types';
import { sortValuations } from '../lib/analytics';
import { formatDateShort, formatMoney, formatPercent, todayIso } from '../lib/format';

interface QuickValuationModalProps {
  asset: Asset | null;
  currency: CurrencyCode;
  theme: 'dark' | 'light';
  onClose: () => void;
  onSaveValuation: (assetId: string, entry: ValuationEntry) => void;
}

export function QuickValuationModal({
  asset,
  currency,
  theme,
  onClose,
  onSaveValuation,
}: QuickValuationModalProps) {
  const [date, setDate] = useState(todayIso());
  const [value, setValue] = useState('');
  const [contributed, setContributed] = useState('');
  const [note, setNote] = useState('');
  const isDark = theme === 'dark';

  const latest = asset ? sortValuations(asset.valuations).at(-1) : undefined;

  useEffect(() => {
    if (asset) {
      setDate(todayIso());
      setValue('');
      setContributed(latest?.contributed ? String(latest.contributed) : '');
      setNote(asset.type === 'insurance' ? 'Annual statement' : '');
    }
  }, [asset, latest?.contributed]);

  if (!asset) return null;

  const parsedValue = Number(value.replace(',', '.'));
  const hasPreview = Number.isFinite(parsedValue) && value.trim() !== '' && latest;
  const diffAbs = hasPreview ? parsedValue - latest.value : null;
  const diffPct =
    hasPreview && latest.value > 0 && diffAbs !== null ? (diffAbs / latest.value) * 100 : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(parsedValue) || parsedValue < 0) return;

    const parsedContrib = contributed.trim() ? Number(contributed.replace(',', '.')) : undefined;

    onSaveValuation(asset.id, {
      id: `val-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      date: date || todayIso(),
      value: parsedValue,
      contributed:
        parsedContrib !== undefined && Number.isFinite(parsedContrib) && parsedContrib > 0
          ? parsedContrib
          : undefined,
      note: note.trim() || undefined,
    });
    onClose();
  };

  const inputClass = `w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition ${
    isDark
      ? 'border-slate-700/80 bg-slate-950 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500'
      : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-emerald-500'
  }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div
        className={`w-full max-w-md rounded-2xl border shadow-2xl ${
          isDark ? 'border-slate-800 bg-slate-900 text-slate-100' : 'border-slate-200 bg-white text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800/60 px-6 py-4">
          <div className="flex items-center gap-2">
            <CalendarPlus className="h-5 w-5 text-indigo-400" />
            <div>
              <h3 className="text-sm font-bold">Log New Valuation</h3>
              <p className="text-xs text-slate-400">{asset.name}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {latest && (
            <div
              className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs ${
                isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
              }`}
            >
              <span className="text-slate-400">
                Previous ({formatDateShort(latest.date)})
              </span>
              <span className="font-semibold tabular-nums">
                {formatMoney(latest.value, currency)}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">
                New Value ({currency}) *
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={latest ? String(latest.value) : '0'}
                className={inputClass}
                autoFocus
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">
                Statement Date *
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={inputClass}
                required
              />
            </div>
          </div>

          {hasPreview && diffAbs !== null && (
            <div
              className={`rounded-xl border px-4 py-2.5 text-xs tabular-nums ${
                diffAbs >= 0
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              Change since last entry:{' '}
              <strong>{formatMoney(diffAbs, currency, { showSign: true })}</strong>
              {diffPct !== null && (
                <span> ({formatPercent(diffPct, { showSign: true })})</span>
              )}
            </div>
          )}

          {asset.type === 'insurance' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">
                Cumulative Premiums Paid ({currency}, optional)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={contributed}
                onChange={(e) => setContributed(e.target.value)}
                placeholder="Total paid into this policy so far"
                className={inputClass}
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">
              Note (optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. 2026 annual statement"
              className={inputClass}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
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
              className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              Save Valuation
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
