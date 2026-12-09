import React, { useState } from 'react';
import {
  Bike,
  Bookmark,
  Car,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Footprints,
  Gamepad2,
  Globe,
  Lock,
  MapPin,
  Navigation,
  Pause,
  Play,
  Power,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Unlock,
} from 'lucide-react';
import { RIDER_MODE_SPEEDS } from '../i18n/translations';
import type {
  DrawerTab,
  Language,
  LatLngLiteral,
  MapPickTarget,
  RiderMode,
  RootMethod,
  RouteSummary,
  SavedSpot,
  SpoofTelemetry,
  TargetAppEntry,
  TargetAppMode,
} from '../types/location';
import { buildAndroidApkProjectZip } from '../utils/apkProjectGenerator';
import { generateGpxXml } from '../utils/geo';
import { buildRootPayload } from '../utils/rootPayloads';
import { PlaceInputField } from './PlaceInputField';
import { PWAInstallButton } from './PWAInstallButton';

interface ControlDrawerProps {
  lang: Language;
  t: Record<string, string>;
  open: boolean;
  onToggleOpen: () => void;
  activeTab: DrawerTab;
  onChangeTab: (tab: DrawerTab) => void;
  telemetry: SpoofTelemetry;
  onToggleSpoofing: () => void;
  onToggleLock: () => void;
  rootStatus: 'unknown' | 'granted' | 'missing';
  xposedStatus: 'unknown' | 'active' | 'inactive';
  targetMode: TargetAppMode;
  onChangeTargetMode: (mode: TargetAppMode) => void;
  targetApps: TargetAppEntry[];
  onToggleTargetApp: (packageName: string) => void;
  onAddCustomTargetApp: (packageName: string) => void;
  onReloadPhoneApps: () => void;
  onJumpToCoords: (coords: LatLngLiteral, lockAfter?: boolean) => void;
  onUpdateTelemetry: (patch: Partial<SpoofTelemetry>) => void;
  savedSpots: SavedSpot[];
  onSaveCurrentSpot: (name: string) => void;
  onDeleteSpot: (id: string) => void;
  // Route props
  origin: LatLngLiteral | null;
  originLabel: string;
  onChangeOriginText: (txt: string) => void;
  onSetOrigin: (coords: LatLngLiteral, label: string) => void;
  destination: LatLngLiteral | null;
  destinationLabel: string;
  onChangeDestText: (txt: string) => void;
  onSetDestination: (coords: LatLngLiteral, label: string) => void;
  pickTarget: MapPickTarget;
  onChangePickTarget: (target: MapPickTarget) => void;
  riderMode: RiderMode;
  onChangeRiderMode: (mode: RiderMode) => void;
  onComputeRoute: () => void;
  routeSummary: RouteSummary | null;
  routeLoading: boolean;
  routeError: string | null;
  isSimulating: boolean;
  onToggleSimulate: () => void;
  onResetSimulation: () => void;
  loopRoute: boolean;
  onToggleLoop: () => void;
  routeProgressPct: number;
  remainingMeters: number;
  // Mobile quick controls
  joystickOpen: boolean;
  onToggleJoystick: () => void;
  onToggleLang: () => void;
}

export const ControlDrawer: React.FC<ControlDrawerProps> = ({
  lang,
  t,
  open,
  onToggleOpen,
  activeTab,
  onChangeTab,
  telemetry,
  onToggleSpoofing,
  onToggleLock,
  rootStatus,
  xposedStatus,
  targetMode,
  onChangeTargetMode,
  targetApps,
  onToggleTargetApp,
  onAddCustomTargetApp,
  onReloadPhoneApps,
  onJumpToCoords,
  onUpdateTelemetry,
  savedSpots,
  onSaveCurrentSpot,
  onDeleteSpot,
  origin,
  originLabel,
  onChangeOriginText,
  onSetOrigin,
  destination,
  destinationLabel,
  onChangeDestText,
  onSetDestination,
  pickTarget,
  onChangePickTarget,
  riderMode,
  onChangeRiderMode,
  onComputeRoute,
  routeSummary,
  routeLoading,
  routeError,
  isSimulating,
  onToggleSimulate,
  onResetSimulation,
  loopRoute,
  onToggleLoop,
  routeProgressPct,
  remainingMeters,
  joystickOpen,
  onToggleJoystick,
  onToggleLang,
}) => {
  const [manualInput, setManualInput] = useState('');
  const [manualError, setManualError] = useState('');
  const [spotNameInput, setSpotNameInput] = useState('');
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [rootMethod, setRootMethod] = useState<RootMethod>('magisk_privapp');
  const [appSearch, setAppSearch] = useState('');
  const [customPkgInput, setCustomPkgInput] = useState('');

  const selectedTargetCount = targetApps.filter((a) => a.selected).length;
  const filteredTargetApps = targetApps.filter((a) => {
    const q = appSearch.trim().toLowerCase();
    if (!q) return true;
    return a.label.toLowerCase().includes(q) || a.packageName.toLowerCase().includes(q);
  });

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const downloadTextFile = (filename: string, content: string, mime = 'text/plain') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const parseManualCoords = (): LatLngLiteral | null => {
    const parts = manualInput
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length !== 2) {
      setManualError(t.invalidCoords);
      return null;
    }
    const lat = Number(parts[0]);
    const lng = Number(parts[1]);
    if (
      Number.isNaN(lat) ||
      Number.isNaN(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      setManualError(t.invalidCoords);
      return null;
    }
    setManualError('');
    return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
  };

  const handleApplyManual = (e: React.FormEvent, lockAfter = false) => {
    e.preventDefault();
    const coords = parseManualCoords();
    if (!coords) return;
    onJumpToCoords(coords, lockAfter);
    setManualInput('');
  };

  const handleSaveSpot = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = spotNameInput.trim();
    if (!clean) return;
    onSaveCurrentSpot(clean);
    setSpotNameInput('');
    setShowSaveForm(false);
  };

  const coordString = `${telemetry.position.lat.toFixed(6)}, ${telemetry.position.lng.toFixed(6)}`;
  const rootPayload = buildRootPayload(rootMethod, telemetry, routeSummary?.path ?? []);

  const tabs: Array<{ id: DrawerTab; label: string; icon: React.ReactNode }> = [
    { id: 'location', label: t.tabLocation, icon: <MapPin className="h-4 w-4" /> },
    { id: 'route', label: t.tabRoute, icon: <Navigation className="h-4 w-4" /> },
    { id: 'saved', label: t.tabSaved, icon: <Bookmark className="h-4 w-4" /> },
    { id: 'root', label: t.tabRoot, icon: <ShieldCheck className="h-4 w-4" /> },
  ];

  const riderModes: Array<{ id: RiderMode; label: string; icon: React.ReactNode }> = [
    { id: 'walk', label: t.walk, icon: <Footprints className="h-4 w-4" /> },
    { id: 'bicycle', label: t.bicycle, icon: <Bike className="h-4 w-4" /> },
    { id: 'scooter', label: t.scooter, icon: <Navigation className="h-4 w-4" /> },
    { id: 'car', label: t.car, icon: <Car className="h-4 w-4" /> },
  ];

  const drawerContent = (
    <div className="flex h-full flex-col bg-white">
      {/* Header Brand & Primary Status (Desktop) */}
      <div className="hidden items-center justify-between border-b border-slate-200 px-5 pt-4 pb-3 md:flex">
        <div className="flex items-baseline gap-2">
          <h1 className="font-display text-lg font-bold tracking-tight text-slate-900">
            {t.appName}
          </h1>
          <span className="text-xs text-slate-400">·</span>
          <span className="text-xs font-medium text-slate-500">
            {telemetry.isSpoofing ? t.spoofActive : t.spoofPaused}
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleLang}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
        >
          <Globe className="h-3.5 w-3.5" />
          <span>{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
        </button>
      </div>

      {/* Segmented Tab Strip */}
      <div className="grid grid-cols-4 border-b border-slate-200 bg-slate-50/70 px-2 pt-2">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`flex flex-col items-center gap-1 border-b-2 px-1 pb-2.5 pt-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'border-[#1A73E8] text-[#1A73E8]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.icon}
              <span className="truncate max-w-full">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {activeTab === 'location' && (
          <>
            {/* Active Coordinates + Spoof CTA */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{t.currentCoords}</span>
                <button
                  type="button"
                  onClick={() => void copyText(coordString, 'coords')}
                  className="flex items-center gap-1 text-xs font-semibold text-[#1A73E8] hover:underline whitespace-nowrap"
                >
                  {copiedKey === 'coords' ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>{t.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{t.copyCoords}</span>
                    </>
                  )}
                </button>
              </div>

              <div className="font-mono-tabular text-base font-semibold text-slate-900">
                {coordString}
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500 font-mono-tabular">
                <span>±{telemetry.accuracyMeters.toFixed(1)}m</span>
                <span aria-hidden="true">·</span>
                <span>{Math.round(telemetry.bearing)}°</span>
                <span aria-hidden="true">·</span>
                <span>{telemetry.speedKmh} km/h</span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onToggleSpoofing}
                  className={`flex h-10 min-w-[140px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-white transition-colors whitespace-nowrap ${
                    telemetry.isSpoofing
                      ? 'bg-slate-800 hover:bg-slate-900'
                      : 'bg-[#1A73E8] hover:bg-[#1557B0]'
                  }`}
                >
                  <Power className="h-4 w-4 shrink-0" />
                  <span>{telemetry.isSpoofing ? t.stopSpoofing : t.startSpoofing}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleLock}
                  className={`flex h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    telemetry.isLocked
                      ? 'bg-amber-500 text-white hover:bg-amber-600'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {telemetry.isLocked ? (
                    <Lock className="h-4 w-4" />
                  ) : (
                    <Unlock className="h-4 w-4 text-slate-600" />
                  )}
                  <span>{telemetry.isLocked ? t.unlockLocation : t.lockLocation}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowSaveForm((v) => !v)}
                  title={t.saveSpot}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Bookmark className="h-4 w-4 text-[#1A73E8]" />
                  <span>{t.save}</span>
                </button>
              </div>

              {telemetry.isLocked && (
                <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>{t.lockedNotice}</span>
                </div>
              )}

              {xposedStatus === 'inactive' && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-900">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                  <span>{t.xposedMissingStatus}</span>
                </div>
              )}

              {xposedStatus === 'active' && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-900">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{t.xposedActiveStatus}</span>
                </div>
              )}

              {showSaveForm && (
                <form onSubmit={handleSaveSpot} className="flex items-center gap-2 pt-2">
                  <input
                    type="text"
                    value={spotNameInput}
                    onChange={(e) => setSpotNameInput(e.target.value)}
                    placeholder={t.spotNamePlaceholder}
                    className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#1A73E8] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="h-9 rounded-lg bg-[#1A73E8] px-3 text-xs font-semibold text-white hover:bg-[#1557B0] whitespace-nowrap"
                  >
                    {t.save}
                  </button>
                </form>
              )}
            </div>

            <p className="text-xs leading-relaxed text-slate-500">{t.tapMapHint}</p>

            {/* Manual Coordinate Entry */}
            <form
              onSubmit={(e) => handleApplyManual(e, false)}
              className="space-y-2 border-t border-slate-100 pt-4"
            >
              <label className="block text-xs font-semibold text-slate-700">
                {t.manualCoordsLabel}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder={t.manualCoordsPlaceholder}
                  className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 font-mono-tabular text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#1A73E8] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  {t.applyCoords}
                </button>
                <button
                  type="button"
                  onClick={(e) => handleApplyManual(e, true)}
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-semibold text-white hover:bg-amber-600 whitespace-nowrap"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>{t.setAndLock}</span>
                </button>
              </div>
              {manualError && <p className="text-xs text-red-600">{manualError}</p>}
            </form>

            {/* Precision & Anti-Detection Settings */}
            <div className="space-y-4 border-t border-slate-100 pt-4">
              <h2 className="text-xs font-semibold text-slate-800">{t.gpsSettings}</h2>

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
                  onChange={(e) =>
                    onUpdateTelemetry({ accuracyMeters: Number(e.target.value) })
                  }
                  className="w-full accent-[#1A73E8]"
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
                  onChange={(e) =>
                    onUpdateTelemetry({ altitudeMeters: Number(e.target.value) })
                  }
                  className="w-full accent-[#1A73E8]"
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
                  className="mt-1 h-4 w-4 shrink-0 accent-[#1A73E8]"
                />
              </label>
            </div>

            {/* Target Apps Setting */}
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-xs font-semibold text-slate-800">{t.targetAppsTitle}</h2>
                  <p className="text-[11px] leading-snug text-slate-500">{t.targetAppsDesc}</p>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-700">
                  {targetMode === 'all'
                    ? t.targetAllActive
                    : t.targetSelectedCount.replace('{count}', String(selectedTargetCount))}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => onChangeTargetMode('all')}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                    targetMode === 'all'
                      ? 'bg-white text-[#1A73E8] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.targetModeAll}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTargetMode('selected')}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                    targetMode === 'selected'
                      ? 'bg-white text-[#1A73E8] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.targetModeSelected}
                </button>
              </div>

              {targetMode === 'selected' && (
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={appSearch}
                      onChange={(e) => setAppSearch(e.target.value)}
                      placeholder={t.targetSearchPlaceholder}
                      className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-[#1A73E8] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={onReloadPhoneApps}
                      title={t.targetRefreshApps}
                      className="flex h-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {selectedTargetCount === 0 && (
                    <p className="text-[11px] font-medium text-amber-700">
                      {t.targetNoSelected}
                    </p>
                  )}

                  <ul className="max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                    {filteredTargetApps.map((app) => (
                      <li key={app.packageName}>
                        <label className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 hover:bg-slate-50">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-slate-800">
                              {app.label}
                            </div>
                            <div className="truncate font-mono-tabular text-[10px] text-slate-400">
                              {app.packageName}
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            checked={app.selected}
                            onChange={() => onToggleTargetApp(app.packageName)}
                            className="h-4 w-4 shrink-0 accent-[#1A73E8]"
                          />
                        </label>
                      </li>
                    ))}
                  </ul>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={customPkgInput}
                      onChange={(e) => setCustomPkgInput(e.target.value)}
                      placeholder={t.targetCustomPlaceholder}
                      className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 font-mono-tabular text-[11px] text-slate-900 placeholder:font-sans focus:border-[#1A73E8] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!customPkgInput.trim()) return;
                        onAddCustomTargetApp(customPkgInput);
                        setCustomPkgInput('');
                      }}
                      className="h-8 shrink-0 rounded-lg bg-[#1A73E8] px-3 text-[11px] font-semibold text-white hover:bg-[#1557B0]"
                    >
                      {t.targetAddBtn}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'route' && (
          <>
            <div className="space-y-3">
              <PlaceInputField
                label={t.originLabel}
                placeholder={t.originPlaceholder}
                valueText={originLabel}
                onChangeText={onChangeOriginText}
                onSelectPlace={onSetOrigin}
                onPickOnMap={() =>
                  onChangePickTarget(pickTarget === 'origin' ? 'none' : 'origin')
                }
                onUseCurrentPin={() =>
                  onSetOrigin(
                    telemetry.position,
                    `${telemetry.position.lat.toFixed(5)}, ${telemetry.position.lng.toFixed(5)}`
                  )
                }
                pickActive={pickTarget === 'origin'}
                pickOnMapLabel={t.pickOnMap}
                useCurrentPinLabel={t.useCurrentPin}
                dotColorClass="bg-emerald-600"
              />

              <PlaceInputField
                label={t.destinationLabel}
                placeholder={t.destPlaceholder}
                valueText={destinationLabel}
                onChangeText={onChangeDestText}
                onSelectPlace={onSetDestination}
                onPickOnMap={() =>
                  onChangePickTarget(pickTarget === 'destination' ? 'none' : 'destination')
                }
                onUseCurrentPin={() =>
                  onSetDestination(
                    telemetry.position,
                    `${telemetry.position.lat.toFixed(5)}, ${telemetry.position.lng.toFixed(5)}`
                  )
                }
                pickActive={pickTarget === 'destination'}
                pickOnMapLabel={t.pickOnMap}
                useCurrentPinLabel={t.useCurrentPin}
                dotColorClass="bg-red-500"
              />
            </div>

            {/* Rider Mode & Speed */}
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <label className="block text-xs font-semibold text-slate-700">
                {t.riderModeLabel}
              </label>
              <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-slate-100 p-1">
                {riderModes.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onChangeRiderMode(m.id);
                      onUpdateTelemetry({ speedKmh: RIDER_MODE_SPEEDS[m.id] });
                    }}
                    className={`flex flex-col items-center gap-1 rounded-lg py-2 text-[11px] font-medium transition-colors ${
                      riderMode === m.id
                        ? 'bg-white text-[#1A73E8] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m.icon}
                    <span className="truncate">{m.label}</span>
                  </button>
                ))}
              </div>

              <div className="space-y-1">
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
                  className="w-full accent-[#1A73E8]"
                />
              </div>

              <button
                type="button"
                disabled={!origin || !destination || routeLoading}
                onClick={onComputeRoute}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#1A73E8] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1557B0] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
              >
                <Navigation className="h-4 w-4" />
                <span>{routeLoading ? t.calculatingRoute : t.calculateRoute}</span>
              </button>

              {routeError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {routeError}
                </p>
              )}
            </div>

            {/* Route Simulation Playback */}
            {routeSummary && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div>
                    <div className="text-[11px] text-slate-500">{t.routeDistance}</div>
                    <div className="font-mono-tabular text-sm font-bold text-slate-900">
                      {(remainingMeters / 1000).toFixed(2)} km
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">{t.routeDuration}</div>
                    <div className="font-mono-tabular text-sm font-bold text-slate-900">
                      {Math.max(1, Math.round(routeSummary.durationMillis / 60000))} min
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">{t.routeProgress}</div>
                    <div className="font-mono-tabular text-sm font-bold text-[#1A73E8]">
                      {Math.round(routeProgressPct)}%
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    style={{ width: `${Math.min(100, Math.max(0, routeProgressPct))}%` }}
                    className="h-full bg-[#1A73E8] transition-all duration-150"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleSimulate}
                    className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1A73E8] px-3 text-xs font-semibold text-white hover:bg-[#1557B0] whitespace-nowrap"
                  >
                    {isSimulating ? (
                      <>
                        <Pause className="h-4 w-4" />
                        <span>{t.pauseRoute}</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" />
                        <span>{t.playRoute}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onResetSimulation}
                    title={t.resetRoute}
                    className="flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-slate-700 hover:bg-slate-100"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'kazi_delivery_route.gpx',
                        generateGpxXml(routeSummary.path, 'kazi Delivery Route'),
                        'application/gpx+xml'
                      )
                    }
                    title={t.exportGpx}
                    className="flex h-10 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    <Download className="h-4 w-4" />
                    <span>GPX</span>
                  </button>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={loopRoute}
                    onChange={onToggleLoop}
                    className="h-4 w-4 accent-[#1A73E8]"
                  />
                  <span>{t.loopRoute}</span>
                </label>
              </div>
            )}
          </>
        )}

        {activeTab === 'saved' && (
          <div className="space-y-3">
            {savedSpots.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center space-y-2">
                <Bookmark className="mx-auto h-7 w-7 text-slate-300" />
                <p className="text-sm font-semibold text-slate-700">{t.noSavedSpots}</p>
                <p className="text-xs leading-relaxed text-slate-500">{t.noSavedSpotsDesc}</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {savedSpots.map((spot) => (
                  <li key={spot.id} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {spot.name}
                        </div>
                        <div className="font-mono-tabular text-[11px] text-slate-500">
                          {spot.lat.toFixed(6)}, {spot.lng.toFixed(6)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteSpot(spot.id)}
                        aria-label={t.deleteSpot}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onJumpToCoords({ lat: spot.lat, lng: spot.lng })}
                        className="rounded-md bg-blue-50 px-2.5 py-1 font-semibold text-[#1A73E8] hover:bg-blue-100 whitespace-nowrap"
                      >
                        {t.teleportHere}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSetOrigin({ lat: spot.lat, lng: spot.lng }, spot.name);
                          onChangeTab('route');
                        }}
                        className="rounded-md border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        {t.setOrigin}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSetDestination({ lat: spot.lat, lng: spot.lng }, spot.name);
                          onChangeTab('route');
                        }}
                        className="rounded-md border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        {t.setDest}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {activeTab === 'root' && (
          <div className="space-y-4">
            {rootStatus !== 'unknown' && (
              <div
                className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-semibold ${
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

            {/* Android APK & Direct Install Card */}
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <Smartphone className="h-4 w-4 text-[#1A73E8]" />
                <span>{t.apkSectionTitle}</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-600">{t.apkSectionDesc}</p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <a
                  href="/kazi.apk"
                  download="kazi.apk"
                  className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#1A73E8] px-3 text-xs font-semibold text-white hover:bg-[#1557B0] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t.downloadApkDirect}</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const blob = buildAndroidApkProjectZip(window.location.origin, telemetry);
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'kazi-android-apk-project.zip';
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                  }}
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t.downloadApkZip}</span>
                </button>
                <PWAInstallButton lang={lang} compact />
              </div>
            </div>

            <div className="space-y-1.5">
              <h2 className="font-display text-sm font-bold text-slate-900">{t.rootTitle}</h2>
              <p className="text-xs leading-relaxed text-slate-600">{t.rootSubtitle}</p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                <span>{t.noDevOptionsTitle}</span>
              </div>
              <p className="text-[11px] leading-relaxed text-emerald-900/90">
                {t.noDevOptionsBody}
              </p>
            </div>

            {/* Method Selector */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
              {(
                [
                  { id: 'magisk_privapp', label: t.methodMagisk },
                  { id: 'termux_su', label: t.methodTermux },
                  { id: 'kotlin_service', label: t.methodKotlin },
                  { id: 'lsposed_hide', label: t.methodLsposed },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setRootMethod(m.id)}
                  className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    rootMethod === m.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Method Instructions & Live Code */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-800">{rootPayload.title}</div>
              <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600">
                {lang === 'bn' ? rootPayload.instructionsBn : rootPayload.instructionsEn}
              </p>

              <pre className="max-h-56 overflow-auto rounded-xl bg-slate-900 p-3.5 font-mono-tabular text-[11px] leading-relaxed text-slate-100">
                {rootPayload.content}
              </pre>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void copyText(rootPayload.content, 'rootScript')}
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1A73E8] px-3 text-xs font-semibold text-white hover:bg-[#1557B0] whitespace-nowrap"
                >
                  {copiedKey === 'rootScript' ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedKey === 'rootScript' ? t.copied : t.copyScript}</span>
                </button>

                <button
                  type="button"
                  onClick={() => downloadTextFile(rootPayload.filename, rootPayload.content)}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t.downloadFile}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      JSON.stringify(
                        {
                          app: 'kazi',
                          lat: Number(telemetry.position.lat.toFixed(6)),
                          lng: Number(telemetry.position.lng.toFixed(6)),
                          accuracy: telemetry.accuracyMeters,
                          altitude: telemetry.altitudeMeters,
                          speed_kmh: telemetry.speedKmh,
                          bearing: Math.round(telemetry.bearing),
                          jitter: telemetry.jitterEnabled,
                        },
                        null,
                        2
                      ),
                      'liveJson'
                    )
                  }
                  className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{copiedKey === 'liveJson' ? t.copied : t.copyJson}</span>
                </button>
              </div>

              <p className="text-[11px] text-slate-500">
                {t.liveSyncNote
                  .replace('{lat}', telemetry.position.lat.toFixed(5))
                  .replace('{lng}', telemetry.position.lng.toFixed(5))}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Left Side Rail (Google Maps Panel) */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-30 hidden w-[384px] border-r border-slate-200 bg-white shadow-[2px_0_12px_rgba(0,0,0,0.12)] transition-transform duration-200 md:block ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {drawerContent}

        {/* Collapse / Expand Side Handle (Google Maps signature tab) */}
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label={open ? t.hidePanel : t.showPanel}
          title={open ? t.hidePanel : t.showPanel}
          className="absolute top-1/2 -right-6 flex h-12 w-6 -translate-y-1/2 items-center justify-center rounded-r-lg border border-l-0 border-slate-200 bg-white text-slate-600 shadow-[2px_0_6px_rgba(0,0,0,0.12)] hover:bg-slate-50"
        >
          {open ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
      </aside>

      {/* Mobile Compact Bottom Sheet (< 768px) */}
      <div className="fixed inset-x-0 bottom-0 z-30 md:hidden">
        {!open ? (
          <div className="flex h-14 items-center justify-between gap-1.5 border-t border-slate-200 bg-white/95 px-2.5 shadow-[0_-4px_16px_rgba(0,0,0,0.12)] backdrop-blur-md">
            <button
              type="button"
              onClick={onToggleSpoofing}
              className={`flex h-9 min-w-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold whitespace-nowrap ${
                telemetry.isSpoofing
                  ? 'bg-[#1A73E8] text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              <Power className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate font-mono-tabular">
                {telemetry.position.lat.toFixed(3)}, {telemetry.position.lng.toFixed(3)}
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onToggleLock}
                aria-label={telemetry.isLocked ? t.unlockLocation : t.lockLocation}
                title={telemetry.isLocked ? t.unlockLocation : t.lockLocation}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                  telemetry.isLocked
                    ? 'bg-amber-500 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {telemetry.isLocked ? (
                  <Lock className="h-4 w-4" />
                ) : (
                  <Unlock className="h-4 w-4" />
                )}
              </button>
              <PWAInstallButton
                lang={lang}
                compact
                onOpenApkTab={() => {
                  onChangeTab('root');
                  onToggleOpen();
                }}
              />
              <button
                type="button"
                onClick={onToggleJoystick}
                aria-label={t.joystickToggle}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                  joystickOpen ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                <Gamepad2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onToggleLang}
                className="flex h-9 shrink-0 items-center justify-center rounded-full bg-slate-100 px-2 text-xs font-bold text-slate-700"
              >
                {lang === 'bn' ? 'EN' : 'বাং'}
              </button>
              <button
                type="button"
                onClick={onToggleOpen}
                aria-label={t.showPanel}
                className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-slate-900 px-2.5 text-xs font-semibold text-white whitespace-nowrap"
              >
                <ChevronUp className="h-4 w-4" />
                <span>{t.appShortName || t.appName}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex max-h-[72vh] flex-col rounded-t-3xl border-t border-slate-200 bg-white shadow-[0_-8px_28px_rgba(0,0,0,0.22)]">
            <button
              type="button"
              onClick={onToggleOpen}
              className="flex w-full items-center justify-between border-b border-slate-100 px-4 py-2.5"
            >
              <span className="font-display text-sm font-bold text-slate-900">{t.appName}</span>
              <div className="h-1.5 w-10 rounded-full bg-slate-300" />
              <ChevronDown className="h-4 w-4 text-slate-500" />
            </button>
            <div className="min-h-0 flex-1 overflow-y-auto">{drawerContent}</div>
          </div>
        )}
      </div>
    </>
  );
};
