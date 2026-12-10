import { useRef, useState } from 'react';
import { Download, Settings, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type { CurrencyCode, PortfolioSettings } from '../types';

interface SettingsModalProps {
  isOpen: boolean;
  settings: PortfolioSettings;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<PortfolioSettings>) => void;
  onImportFile: (data: unknown) => Promise<void>;
  onLoadDemo: () => void;
  onClearAll: () => void;
}

const CURRENCIES: { code: CurrencyCode; label: string }[] = [
  { code: 'EUR', label: 'EUR (€) — Euro' },
  { code: 'USD', label: 'USD ($) — US Dollar' },
  { code: 'CHF', label: 'CHF (Fr.) — Swiss Franc' },
  { code: 'GBP', label: 'GBP (£) — British Pound' },
];

export function SettingsModal({
  isOpen,
  settings,
  onClose,
  onUpdateSettings,
  onImportFile,
  onLoadDemo,
  onClearAll,
}: SettingsModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const isDark = settings.theme === 'dark';

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportStatus(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await onImportFile(parsed);
      setImportStatus('Backup imported and saved locally!');
    } catch (err) {
      setImportStatus(err instanceof Error ? `Error: ${err.message}` : 'Invalid JSON backup file');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div
        className={`w-full max-w-lg rounded-2xl border shadow-2xl ${
          isDark
            ? 'border-slate-800 bg-slate-900 text-slate-100'
            : 'border-slate-200 bg-white text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800/60 px-6 py-4">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-slate-400" />
            <h3 className="text-base font-bold">Settings & Local Data</h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6 text-sm">
          {/* Display Currency */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-400">
              Primary Display Currency
            </label>
            <select
              value={settings.currency}
              onChange={(e) => onUpdateSettings({ currency: e.target.value as CurrencyCode })}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none ${
                isDark
                  ? 'border-slate-700 bg-slate-950 text-slate-100'
                  : 'border-slate-300 bg-white text-slate-900'
              }`}
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-500">
              ETFs quoted in other currencies automatically convert using live &amp; historical FX rates.
            </p>
          </div>

          {/* Interpolation Mode */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-400">
              Manual / Insurance Chart Interpolation
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdateSettings({ interpolationMode: 'linear' })}
                className={`rounded-xl border p-3 text-left text-xs transition ${
                  settings.interpolationMode === 'linear'
                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300'
                    : isDark
                      ? 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                <div className="font-semibold">Smooth Linear</div>
                <div className="mt-0.5 text-[11px] opacity-80">
                  Smoothly connects annual insurance statements
                </div>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ interpolationMode: 'step' })}
                className={`rounded-xl border p-3 text-left text-xs transition ${
                  settings.interpolationMode === 'step'
                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300'
                    : isDark
                      ? 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                <div className="font-semibold">Step Jumps</div>
                <div className="mt-0.5 text-[11px] opacity-80">
                  Holds last value flat until next valuation date
                </div>
              </button>
            </div>
          </div>

          {/* Local Backup & Import */}
          <div
            className={`rounded-xl border p-4 ${
              isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="text-xs font-bold">Local Storage & Backups</div>
            <p className="mt-1 text-xs text-slate-400">
              Your portfolio is saved automatically to{' '}
              <code className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[11px] text-emerald-400">
                data/portfolio.json
              </code>{' '}
              on your Mac.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href="/api/portfolio/export"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                  isDark
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON Backup
              </a>

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                  isDark
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                Import JSON Backup
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
            {importStatus && (
              <p className="mt-2 text-xs font-medium text-emerald-400">{importStatus}</p>
            )}
          </div>

          {/* Demo & Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/60 pt-4">
            <button
              type="button"
              onClick={() => {
                onLoadDemo();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/20"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Load Sample Data
            </button>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear All Assets
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmReset(false);
                    onClose();
                  }}
                  className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-400"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="text-xs text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
