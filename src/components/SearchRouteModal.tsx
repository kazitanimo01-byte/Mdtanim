import React, { useCallback, useState } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  ArrowLeft,
  Bike,
  Car,
  Compass,
  Download,
  Footprints,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { RIDER_MODE_SPEEDS } from '../i18n/translations';
import type {
  LatLngLiteral,
  MapPickTarget,
  RiderMode,
  RouteSummary,
  SpoofTelemetry,
} from '../types/location';
import { generateGpxXml } from '../utils/geo';
import { PlaceInputField } from './PlaceInputField';

interface SearchRouteModalProps {
  open: boolean;
  t: Record<string, string>;
  telemetry: SpoofTelemetry;
  onJumpToCoords: (coords: LatLngLiteral) => void;
  onUpdateTelemetry: (patch: Partial<SpoofTelemetry>) => void;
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
  onClose: () => void;
}

export const SearchRouteModal: React.FC<SearchRouteModalProps> = ({
  open,
  t,
  telemetry,
  onJumpToCoords,
  onUpdateTelemetry,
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
  onClose,
}) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const { suggestions, isLoading, error, retry, resetSession } = useAutocompleteSuggestions(query);

  const handleSelectPrediction = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      try {
        await place.fetchFields({ fields: ['location', 'viewport'] });
        if (place.location) {
          const coords = {
            lat: Number(place.location.lat().toFixed(6)),
            lng: Number(place.location.lng().toFixed(6)),
          };
          onJumpToCoords(coords);
          if (map) {
            if (place.viewport) map.fitBounds(place.viewport);
            else {
              map.panTo(coords);
              map.setZoom(16);
            }
          }
          setQuery('');
          resetSession();
          onClose();
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      }
    },
    [placesLib, map, onJumpToCoords, resetSession, onClose]
  );

  const downloadGpx = () => {
    if (!routeSummary) return;
    const blob = new Blob([generateGpxXml(routeSummary.path, 'Delivery Route')], {
      type: 'application/gpx+xml',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'delivery_route.gpx';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!open) return null;

  const riderModes: Array<{ id: RiderMode; label: string; icon: React.ReactNode }> = [
    { id: 'walk', label: t.walk, icon: <Footprints className="h-4 w-4" /> },
    { id: 'bicycle', label: t.bicycle, icon: <Bike className="h-4 w-4" /> },
    { id: 'scooter', label: t.scooter, icon: <Navigation className="h-4 w-4" /> },
    { id: 'car', label: t.car, icon: <Car className="h-4 w-4" /> },
  ];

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
        <h1 className="flex-1 truncate font-display text-base font-bold text-slate-900">
          {t.searchAndRouteTitle}
        </h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Instant Place Search */}
        <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  resetSession();
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200/70"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {isLoading && (
            <div className="px-2 py-2 text-xs text-slate-500">{t.searching}</div>
          )}

          {error && (
            <div className="flex items-center justify-between px-2 py-2 text-xs text-red-600">
              <span>{t.searchError}</span>
              <button
                type="button"
                onClick={retry}
                className="font-semibold text-[#0866FF] hover:underline"
              >
                {t.retry}
              </button>
            </div>
          )}

          {suggestions.length > 0 && (
            <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
              {suggestions.map((s) => {
                const pred = s.placePrediction;
                if (!pred) return null;
                return (
                  <li key={pred.placeId || pred.text.text}>
                    <button
                      type="button"
                      onClick={() => void handleSelectPrediction(s)}
                      className="flex w-full items-start gap-2.5 px-3 py-3 text-left text-sm text-slate-800 hover:bg-slate-50"
                    >
                      <Compass className="mt-0.5 h-4 w-4 shrink-0 text-[#0866FF]" />
                      <span>{pred.text.text}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Route Simulation */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <h2 className="font-display text-sm font-bold text-slate-900">{t.tabRoute}</h2>

          <PlaceInputField
            label={t.originLabel}
            placeholder={t.originPlaceholder}
            valueText={originLabel}
            onChangeText={onChangeOriginText}
            onSelectPlace={onSetOrigin}
            onPickOnMap={() => {
              onChangePickTarget(pickTarget === 'origin' ? 'none' : 'origin');
              onClose();
            }}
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
            onPickOnMap={() => {
              onChangePickTarget(pickTarget === 'destination' ? 'none' : 'destination');
              onClose();
            }}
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
                    ? 'bg-white text-[#0866FF] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.icon}
                <span className="truncate">{m.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!origin || !destination || routeLoading}
            onClick={onComputeRoute}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0866FF] px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Navigation className="h-4 w-4" />
            <span>{routeLoading ? t.calculatingRoute : t.calculateRoute}</span>
          </button>

          {routeError && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {routeError}
            </p>
          )}

          {routeSummary && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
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
                  <div className="font-mono-tabular text-sm font-bold text-[#0866FF]">
                    {Math.round(routeProgressPct)}%
                  </div>
                </div>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  style={{ width: `${Math.min(100, Math.max(0, routeProgressPct))}%` }}
                  className="h-full bg-[#0866FF] transition-all duration-150"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onToggleSimulate();
                    if (!isSimulating) onClose();
                  }}
                  className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0866FF] px-3 text-xs font-semibold text-white"
                >
                  {isSimulating ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  <span>{isSimulating ? t.pauseRoute : t.playRoute}</span>
                </button>
                <button
                  type="button"
                  onClick={onResetSimulation}
                  className="flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-slate-700"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={downloadGpx}
                  className="flex h-10 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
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
                  className="h-4 w-4 accent-[#0866FF]"
                />
                <span>{t.loopRoute}</span>
              </label>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
