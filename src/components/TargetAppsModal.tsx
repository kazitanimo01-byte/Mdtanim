import React, { useState } from 'react';
import { ArrowLeft, RefreshCw, RotateCcw, ShieldAlert, ShieldCheck, Smartphone, Wrench } from 'lucide-react';
import type { TargetAppEntry, TargetAppMode } from '../types/location';

interface OverlayDiagnostics {
  active: string[];
  allowed: string[];
  accessibility: string[];
}

interface KaziOverlayBridge {
  getOverlayDiagnosticsJson?: () => string;
  fixObscuringOverlaysJson?: (csvPackages: string) => string;
  openAndroidSettings?: (kind: string) => void;
}

interface TargetAppsModalProps {
  open: boolean;
  t: Record<string, string>;
  rootStatus: 'unknown' | 'granted' | 'missing';
  xposedStatus: 'unknown' | 'active' | 'inactive';
  mockLocationStatus: 'unknown' | 'ready' | 'missing';
  onRecheckStatus: () => void;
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
  mockLocationStatus,
  onRecheckStatus,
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
  const [diag, setDiag] = useState<OverlayDiagnostics | null>(null);
  const [fixMessage, setFixMessage] = useState<string | null>(null);

  if (!open) return null;

  const nativeBridge = (window as unknown as { KaziNative?: KaziOverlayBridge }).KaziNative;
  const hasOverlayFixer = typeof nativeBridge?.getOverlayDiagnosticsJson === 'function';
  const isNoRootPhone = rootStatus === 'missing' && xposedStatus !== 'active';

  const handleScanOverlays = () => {
    setFixMessage(null);
    if (!nativeBridge?.getOverlayDiagnosticsJson) return;
    try {
      const parsed = JSON.parse(nativeBridge.getOverlayDiagnosticsJson()) as Partial<OverlayDiagnostics>;
      const next: OverlayDiagnostics = {
        active: Array.isArray(parsed.active) ? parsed.active : [],
        allowed: Array.isArray(parsed.allowed) ? parsed.allowed : [],
        accessibility: Array.isArray(parsed.accessibility) ? parsed.accessibility : [],
      };
      setDiag(next);
      if (next.active.length === 0 && next.allowed.length === 0 && next.accessibility.length === 0) {
        setFixMessage(t.overlayNoneDetected);
      }
    } catch {
      setDiag({ active: [], allowed: [], accessibility: [] });
      setFixMessage(t.overlayNoneDetected);
    }
  };

  const handleFixOverlays = () => {
    if (!nativeBridge?.fixObscuringOverlaysJson) return;
    try {
      const candidates = diag ? [...diag.active, ...diag.allowed] : [];
      const res = JSON.parse(
        nativeBridge.fixObscuringOverlaysJson(candidates.join(','))
      ) as Partial<OverlayDiagnostics> & { disabledCount?: number };
      setDiag({
        active: Array.isArray(res.active) ? res.active : [],
        allowed: Array.isArray(res.allowed) ? res.allowed : [],
        accessibility: Array.isArray(res.accessibility) ? res.accessibility : [],
      });
      setFixMessage(
        t.overlayFixedSuccess.replace('{count}', String(res.disabledCount ?? 0))
      );
    } catch {
      setFixMessage(t.overlayNoneDetected);
    }
  };

  const detectedPackages = diag
    ? Array.from(new Set([...diag.active, ...diag.allowed, ...diag.accessibility]))
    : [];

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
        {/* No-Root Developer Options Mock Location Status & Setup */}
        {isNoRootPhone && (
          <div className="space-y-2.5">
            {mockLocationStatus === 'ready' ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{t.noRootReadyStatus}</span>
              </div>
            ) : (
              <div className="space-y-2.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-xs text-slate-800">
                <div className="flex items-center gap-2 font-bold text-[#0866FF]">
                  <Smartphone className="h-4 w-4 shrink-0" />
                  <span>{t.noRootSetupTitle}</span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-700">
                  {t.noRootSetupDesc}
                </p>
                <div className="space-y-1 rounded-lg bg-white/90 p-2.5 text-[11px] leading-relaxed text-slate-700">
                  <div>{t.noRootStep1}</div>
                  <div>{t.noRootStep2}</div>
                </div>
                <div className="flex items-center gap-2">
                  {typeof nativeBridge?.openAndroidSettings === 'function' && (
                    <button
                      type="button"
                      onClick={() => nativeBridge.openAndroidSettings?.('developer')}
                      className="h-9 flex-1 rounded-lg bg-[#0866FF] px-3 text-[11px] font-semibold text-white hover:bg-blue-700"
                    >
                      {t.openDeveloperOptionsBtn}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onRecheckStatus}
                    className="flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{t.recheckStatusBtn}</span>
                  </button>
                </div>
              </div>
            )}
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-3 text-xs text-slate-800">
              <div className="flex items-center gap-2 font-bold text-emerald-900">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{t.noRootAntiDetectTitle}</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-700">
                {t.noRootAntiDetectDesc}
              </p>
              <div className="space-y-1 rounded-lg bg-white/95 p-2.5 text-[11px] leading-relaxed text-slate-700">
                <div>{t.noRootAntiDetectStep1}</div>
                <div>{t.noRootAntiDetectStep2}</div>
                <div>{t.noRootAntiDetectStep3}</div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-600">
              {t.noRootTargetNote}
            </div>
          </div>
        )}

        {/* Root & LSPosed Bridge Status */}
        <div className="space-y-2">
          {xposedStatus === 'active' && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{t.xposedActiveStatus}</span>
            </div>
          )}
          {xposedStatus === 'inactive' && !isNoRootPhone && (
            <div className="space-y-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-950">
              <div className="flex items-start gap-2 font-medium">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{t.xposedMissingStatus}</span>
              </div>

              {hasOverlayFixer && (
                <div className="space-y-2 rounded-lg border border-red-200/80 bg-white p-3 text-slate-800">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <Wrench className="h-3.5 w-3.5 text-[#0866FF]" />
                    <span>{t.overlayFixerTitle}</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-600">
                    {t.overlayFixerDesc}
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleScanOverlays}
                      className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      {t.overlayScanBtn}
                    </button>
                    <button
                      type="button"
                      onClick={handleFixOverlays}
                      className="h-9 rounded-lg bg-[#0866FF] px-2.5 text-[11px] font-semibold text-white hover:bg-blue-700"
                    >
                      {t.overlayFixBtn}
                    </button>
                  </div>

                  {typeof nativeBridge?.openAndroidSettings === 'function' && (
                    <button
                      type="button"
                      onClick={() => nativeBridge.openAndroidSettings?.('overlay')}
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {t.openDisplayOverlayBtn}
                    </button>
                  )}

                  {detectedPackages.length > 0 && (
                    <div className="rounded-md bg-slate-100 p-2 font-mono-tabular text-[11px] text-slate-700">
                      <div className="mb-1 font-sans font-semibold text-slate-800">
                        {t.overlayDetectedPrefix}
                      </div>
                      <div className="break-all">{detectedPackages.join(', ')}</div>
                    </div>
                  )}

                  {fixMessage && (
                    <p className="text-[11px] font-medium text-emerald-700">
                      {fixMessage}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
          {rootStatus === 'granted' && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{t.rootGrantedStatus}</span>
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
