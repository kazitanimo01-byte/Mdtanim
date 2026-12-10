import React, { useState } from 'react';
import { ArrowLeft, RotateCcw, ShieldCheck } from 'lucide-react';
import type { TargetAppEntry, TargetAppMode } from '../types/location';

interface TargetAppsModalProps {
  open: boolean;
  t: Record<string, string>;
  rootStatus: 'unknown' | 'granted' | 'missing';
  xposedStatus: 'unknown' | 'active' | 'inactive';
  targetMode: TargetAppMode;
  onChangeTargetMode: (mode: TargetAppMode) => void;
  targetApps: TargetAppEntry[];
  onToggleTargetApp: (packageName: string) => void;
  onAddCustomTargetApp: (packageName: string) => void;
  onReloadPhoneApps: () => void;
  onClose: () => void;
}

export const TargetAppsModal: React.FC<TargetAppsModalProps> = ({
  open,
  t,
  rootStatus,
  xposedStatus,
  targetMode,
  onChangeTargetMode,
  targetApps,
  onToggleTargetApp,
  onAddCustomTargetApp,
  onReloadPhoneApps,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [customPkg, setCustomPkg] = useState('');

  if (!open) return null;

  const selectedCount = targetApps.filter((a) => a.selected).length;
  const filteredApps = targetApps.filter((a) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return a.label.toLowerCase().includes(q) || a.packageName.toLowerCase().includes(q);
  });

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#F4F5F7]">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-3 shadow-xs">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="flex h-11 w-11 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-base font-bold text-slate-900">
            {t.targetAppsTitle}
          </h1>
        </div>
        <span className="shrink-0 text-xs font-semibold text-slate-500">
          {targetMode === 'all'
            ? t.targetAllActive
            : t.targetSelectedCount.replace('{count}', String(selectedCount))}
        </span>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Root & LSPosed Bridge Status */}
        <div className="space-y-2">
          {xposedStatus === 'active' && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{t.xposedActiveStatus}</span>
            </div>
          )}
          {xposedStatus === 'inactive' && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{t.xposedMissingStatus}</span>
            </div>
          )}
          {rootStatus !== 'unknown' && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                rootStatus === 'granted'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>
                {rootStatus === 'granted' ? t.rootGrantedStatus : t.rootMissingStatus}
              </span>
            </div>
          )}
        </div>

        {/* Mode Toggle */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/80 p-1">
          <button
            type="button"
            onClick={() => onChangeTargetMode('all')}
            className={`h-10 rounded-lg text-xs font-semibold transition-colors ${
              targetMode === 'all'
                ? 'bg-white text-[#0866FF] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.targetModeAll}
          </button>
          <button
            type="button"
            onClick={() => onChangeTargetMode('selected')}
            className={`h-10 rounded-lg text-xs font-semibold transition-colors ${
              targetMode === 'selected'
                ? 'bg-white text-[#0866FF] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.targetModeSelected}
          </button>
        </div>

        {targetMode === 'selected' ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.targetSearchPlaceholder}
                className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0866FF] focus:outline-none"
              />
              <button
                type="button"
                onClick={onReloadPhoneApps}
                title={t.targetRefreshApps}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>

            {selectedCount === 0 && (
              <p className="text-xs font-medium text-amber-700">{t.targetNoSelected}</p>
            )}

            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {filteredApps.map((app) => (
                <li key={app.packageName}>
                  <label className="flex min-h-[54px] cursor-pointer items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900">
                        {app.label}
                      </div>
                      <div className="truncate font-mono-tabular text-[11px] text-slate-500">
                        {app.packageName}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={app.selected}
                      onChange={() => onToggleTargetApp(app.packageName)}
                      className="h-5 w-5 shrink-0 accent-[#0866FF]"
                    />
                  </label>
                </li>
              ))}
            </ul>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={customPkg}
                onChange={(e) => setCustomPkg(e.target.value)}
                placeholder={t.targetCustomPlaceholder}
                className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 font-mono-tabular text-xs text-slate-900 placeholder:font-sans focus:border-[#0866FF] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!customPkg.trim()) return;
                  onAddCustomTargetApp(customPkg);
                  setCustomPkg('');
                }}
                className="h-11 shrink-0 rounded-xl bg-[#0866FF] px-4 text-xs font-semibold text-white hover:bg-blue-700"
              >
                {t.targetAddBtn}
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600">
            {t.targetAppsDesc}
          </div>
        )}
      </div>
    </div>
  );
};
