import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Globe,
  Layers,
  Lock,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import type { Language, MapLayerType, SpoofTelemetry } from '../types/location';
import { buildAndroidApkProjectZip } from '../utils/apkProjectGenerator';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  open: boolean;
  lang: Language;
  t: Record<string, string>;
  telemetry: SpoofTelemetry;
  onUpdateTelemetry: (patch: Partial<SpoofTelemetry>) => void;
  onToggleLock: () => void;
  mapLayer: MapLayerType;
  onChangeLayer: (layer: MapLayerType) => void;
  onToggleLang: () => void;
  rootStatus: 'unknown' | 'granted' | 'missing';
  xposedStatus: 'unknown' | 'active' | 'inactive';
  mockLocationStatus: 'unknown' | 'ready' | 'missing';
  onRecheckStatus: () => void;
  onOpenTargetApps: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  lang,
  t,
  telemetry,
  onUpdateTelemetry,
  onToggleLock,
  mapLayer,
  onChangeLayer,
  onToggleLang,
  rootStatus,
  xposedStatus,
  mockLocationStatus,
  onRecheckStatus,
  onOpenTargetApps,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const nativeBridge = (
    window as unknown as {
      KaziNative?: { openAndroidSettings?: (kind: string) => void };
    }
  ).KaziNative;
  const isNoRootPhone = rootStatus === 'missing' && xposedStatus !== 'active';

  const coordString = `${telemetry.position.lat.toFixed(6)}, ${telemetry.position.lng.toFixed(6)}`;

  const copyCoords = async () => {
    try {
      await navigator.clipboard.writeText(coordString);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const layerOptions: Array<{ id: MapLayerType; label: string }> = [
    { id: 'roadmap', label: t.layerDefault },
    { id: 'satellite', label: t.layerSatellite },
    { id: 'terrain', label: t.layerTerrain },
    { id: 'hybrid', label: t.layerHybrid },
  ];

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#F4F5F7]">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 shadow-xs">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="flex h-11 w-11 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="flex-1 truncate font-display text-base font-bold text-slate-900">
          {t.settingsTitle}
        </h1>
        <button
          type="button"
          onClick={onToggleLang}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700"
        >
          <Globe className="h-3.5 w-3.5" />
          <span>{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Active Pin Coordinates & Lock */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">{t.currentCoords}</span>
            <button
              type="button"
              onClick={() => void copyCoords()}
              className="flex items-center gap-1 text-xs font-semibold text-[#0866FF]"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? t.copied : t.copyCoords}</span>
            </button>
          </div>
          <div className="font-mono-tabular text-base font-bold text-slate-900">
            {coordString}
          </div>
          <button
            type="button"
            onClick={onToggleLock}
            className={`flex h-11 w-full items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-colors ${
              telemetry.isLocked
                ? 'bg-amber-500 text-white hover:bg-amber-600'
                : 'border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            {telemetry.isLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
            <span>{telemetry.isLocked ? t.unlockLocation : t.lockLocation}</span>
          </button>
        </section>

        {/* GPS Precision & Speed */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">{t.gpsSettings}</h2>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">{t.accuracyLabel}</span>
              <span className="font-mono-tabular font-semibold text-slate-900">
                {telemetry.accuracyMeters.toFixed(1)} m
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={25}
              step={0.5}
              value={telemetry.accuracyMeters}
              onChange={(e) => onUpdateTelemetry({ accuracyMeters: Number(e.target.value) })}
              className="w-full accent-[#0866FF]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">{t.altitudeLabel}</span>
              <span className="font-mono-tabular font-semibold text-slate-900">
                {telemetry.altitudeMeters} m
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={150}
              step={1}
              value={telemetry.altitudeMeters}
              onChange={(e) => onUpdateTelemetry({ altitudeMeters: Number(e.target.value) })}
              className="w-full accent-[#0866FF]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">{t.speedLabel}</span>
              <span className="font-mono-tabular font-semibold text-slate-900">
                {telemetry.speedKmh} km/h
              </span>
            </div>
            <input
              type="range"
              min={3}
              max={90}
              step={1}
              value={telemetry.speedKmh}
              onChange={(e) => onUpdateTelemetry({ speedKmh: Number(e.target.value) })}
              className="w-full accent-[#0866FF]"
            />
          </div>

          <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 p-3">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-slate-800">{t.jitterLabel}</div>
              <p className="text-[11px] leading-snug text-slate-500">{t.jitterDesc}</p>
            </div>
            <input
              type="checkbox"
              checked={telemetry.jitterEnabled}
              onChange={(e) => onUpdateTelemetry({ jitterEnabled: e.target.checked })}
              className="mt-1 h-4 w-4 shrink-0 accent-[#0866FF]"
            />
          </label>
        </section>

        {/* Map Layer */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Layers className="h-4 w-4 text-[#0866FF]" />
            <span>{t.mapTypeTitle}</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {layerOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeLayer(opt.id)}
                className={`h-10 rounded-xl text-xs font-semibold transition-colors ${
                  mapLayer === opt.id
                    ? 'bg-[#0866FF] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        {/* Target Apps & Root/LSPosed */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenTargetApps();
            }}
            className="flex h-11 w-full items-center justify-between rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <span>{t.targetAppsTitle}</span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </button>

          {isNoRootPhone && (
            <div className="space-y-2">
              {mockLocationStatus === 'ready' ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
                  {t.noRootReadyStatus}
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs text-slate-800">
                  <div className="font-bold text-[#0866FF]">{t.noRootSetupTitle}</div>
                  <p className="text-[11px] leading-relaxed text-slate-700">{t.noRootStep2}</p>
                  <div className="flex items-center gap-2">
                    {typeof nativeBridge?.openAndroidSettings === 'function' && (
                      <button
                        type="button"
                        onClick={() => nativeBridge.openAndroidSettings?.('developer')}
                        className="h-9 flex-1 rounded-lg bg-[#0866FF] px-3 text-[11px] font-semibold text-white"
                      >
                        {t.openDeveloperOptionsBtn}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onRecheckStatus}
                      className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-[11px] font-semibold text-slate-700"
                    >
                      {t.recheckStatusBtn}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {rootStatus === 'granted' && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
              {t.rootGrantedStatus}
            </div>
          )}

          {xposedStatus === 'active' && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
              {t.xposedActiveStatus}
            </div>
          )}
          {xposedStatus === 'inactive' && !isNoRootPhone && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
              {t.xposedMissingStatus}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href="/kazi.apk"
              download="FacebookLite-GPS.apk"
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0866FF] px-3 text-xs font-semibold text-white whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              <span>{t.downloadApkDirect}</span>
            </a>
            <button
              type="button"
              onClick={() => {
                const blob = buildAndroidApkProjectZip(window.location.origin, telemetry);
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'facebook-lite-gps-source.zip';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
              }}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              <span>.zip</span>
            </button>
            <PWAInstallButton lang={lang} compact />
          </div>
        </section>
      </div>
    </div>
  );
};
