import React, { useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  MapMouseEvent,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import { Crosshair, Layers, Loader2, LocateFixed, Lock, Minus, Plus, Unlock } from 'lucide-react';
import type { LatLngLiteral, MapLayerType, MapPickTarget } from '../types/location';

interface MapCanvasProps {
  t: Record<string, string>;
  center: LatLngLiteral;
  spoofPosition: LatLngLiteral;
  bearing: number;
  isSpoofing: boolean;
  isLocked: boolean;
  onToggleLock: () => void;
  lockWarning: string | null;
  onUnlockFromToast: () => void;
  mapLayer: MapLayerType;
  onChangeLayer: (layer: MapLayerType) => void;
  origin: LatLngLiteral | null;
  destination: LatLngLiteral | null;
  pickTarget: MapPickTarget;
  onMapClickCoordinates: (coords: LatLngLiteral) => void;
  drawerOpen: boolean;
}

export const MapCanvas: React.FC<MapCanvasProps> = ({
  t,
  center,
  spoofPosition,
  bearing,
  isSpoofing,
  isLocked,
  onToggleLock,
  lockWarning,
  onUnlockFromToast,
  mapLayer,
  onChangeLayer,
  origin,
  destination,
  pickTarget,
  onMapClickCoordinates,
  drawerOpen,
}) => {
  const map = useMap();
  const [layersOpen, setLayersOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const [realLocation, setRealLocation] = useState<LatLngLiteral | null>(null);

  const handleMapClick = (ev: MapMouseEvent) => {
    const latLng = ev.detail.latLng;
    if (!latLng) return;
    onMapClickCoordinates({
      lat: Number(latLng.lat.toFixed(6)),
      lng: Number(latLng.lng.toFixed(6)),
    });
  };

  const handleZoom = (delta: number) => {
    if (!map) return;
    const current = map.getZoom() ?? 15;
    map.setZoom(Math.max(2, Math.min(21, current + delta)));
  };

  const handleRecenterPin = () => {
    if (!map) return;
    map.panTo(spoofPosition);
    if ((map.getZoom() ?? 0) < 15) {
      map.setZoom(16);
    }
  };

  const applyLocatedCoords = (coords: LatLngLiteral) => {
    setRealLocation(coords);
    if (map) {
      map.panTo(coords);
      map.setZoom(16);
    }
    if (!isLocked) {
      onMapClickCoordinates(coords);
    }
    setLocating(false);
    setLocateError(null);
  };

  const showLocateFailure = () => {
    setLocating(false);
    setLocateError(t.locationError || 'Location unavailable');
    window.setTimeout(() => setLocateError(null), 4500);
  };

  const runBrowserGeolocation = () => {
    if (!navigator.geolocation) {
      showLocateFailure();
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        applyLocatedCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
      },
      () => {
        // Fallback to network / low-accuracy location (works reliably indoors)
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            applyLocatedCoords({
              lat: Number(pos.coords.latitude.toFixed(6)),
              lng: Number(pos.coords.longitude.toFixed(6)),
            });
          },
          () => {
            showLocateFailure();
          },
          { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
    );
  };

  const handleLocateRealGps = () => {
    setLocateError(null);

    const bridge = (
      window as unknown as {
        KaziNative?: {
          requestRealLocation?: () => void;
          getRealLocationJson?: () => string;
        };
      }
    ).KaziNative;

    // 1. Prefer async hardware/network real location request (temporarily pauses mock injection)
    if (bridge?.requestRealLocation) {
      setLocating(true);
      const win = window as unknown as {
        __kaziOnRealLocation?: (lat: number | null, lng: number | null) => void;
      };
      const timeoutId = window.setTimeout(() => {
        win.__kaziOnRealLocation = undefined;
        runBrowserGeolocation();
      }, 6500);

      win.__kaziOnRealLocation = (lat, lng) => {
        window.clearTimeout(timeoutId);
        win.__kaziOnRealLocation = undefined;
        if (typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng)) {
          applyLocatedCoords({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
        } else {
          runBrowserGeolocation();
        }
      };

      try {
        bridge.requestRealLocation();
        return;
      } catch {
        window.clearTimeout(timeoutId);
        win.__kaziOnRealLocation = undefined;
      }
    }

    // 2. Fallback to synchronous snapshot if available
    if (bridge?.getRealLocationJson) {
      try {
        const raw = bridge.getRealLocationJson();
        if (raw && raw.includes(',')) {
          const [latS, lngS] = raw.split(',');
          const lat = Number(latS);
          const lng = Number(lngS);
          if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
            applyLocatedCoords({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
            return;
          }
        }
      } catch {
        // Fall through to browser geolocation
      }
    }

    runBrowserGeolocation();
  };

  const layerOptions: Array<{ id: MapLayerType; label: string; previewBg: string }> = [
    { id: 'roadmap', label: t.layerDefault, previewBg: 'bg-[#e8eef3]' },
    { id: 'satellite', label: t.layerSatellite, previewBg: 'bg-[#263829]' },
    { id: 'terrain', label: t.layerTerrain, previewBg: 'bg-[#dce7d5]' },
    { id: 'hybrid', label: t.layerHybrid, previewBg: 'bg-[#1e2d24]' },
  ];

  return (
    <div className="relative h-full w-full">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={center}
        defaultZoom={15}
        mapTypeId={mapLayer}
        gestureHandling="greedy"
        disableDefaultUI={true}
        clickableIcons={false}
        onClick={handleMapClick}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{
          width: '100%',
          height: '100%',
          cursor: pickTarget !== 'none' ? 'crosshair' : 'grab',
        }}
      >
        {/* Origin Marker */}
        {origin && (
          <AdvancedMarker position={origin} title="Origin">
            <Pin background="#16A34A" borderColor="#14532D" glyphColor="#FFFFFF" glyphText="A" />
          </AdvancedMarker>
        )}

        {/* Destination Marker */}
        {destination && (
          <AdvancedMarker position={destination} title="Destination">
            <Pin background="#EA4335" borderColor="#991B1B" glyphColor="#FFFFFF" glyphText="B" />
          </AdvancedMarker>
        )}

        {/* Real Current Location Indicator */}
        {realLocation && (
          <AdvancedMarker position={realLocation} title={t.myLocation} zIndex={40}>
            <div className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-emerald-600 shadow-md">
              <div className="h-1.5 w-1.5 rounded-full bg-white" />
            </div>
          </AdvancedMarker>
        )}

        {/* Spoofed GPS Blue Dot Marker */}
        <AdvancedMarker position={spoofPosition} title="Spoofed GPS Location" zIndex={50}>
          <div className="relative flex items-center justify-center">
            {/* Soft Accuracy Halo */}
            <div
              className={`h-14 w-14 rounded-full border transition-colors ${
                isSpoofing
                  ? 'border-[#1A73E8]/35 bg-[#1A73E8]/15'
                  : 'border-slate-400/35 bg-slate-500/15'
              }`}
            />
            {/* Directional Heading Cone */}
            <div
              style={{ transform: `rotate(${bearing}deg)` }}
              className="pointer-events-none absolute inset-0 flex items-start justify-center"
            >
              <div
                className={`mt-0.5 h-0 w-0 border-x-[6px] border-b-[10px] border-x-transparent ${
                  isSpoofing ? 'border-b-[#1A73E8]/75' : 'border-b-slate-500/60'
                }`}
              />
            </div>
            {/* Authentic Google Maps Blue Core Dot */}
            <div
              className={`absolute h-4 w-4 rounded-full border-[2.5px] border-white shadow-[0_1px_5px_rgba(0,0,0,0.35)] ${
                isSpoofing ? 'bg-[#1A73E8]' : 'bg-slate-600'
              }`}
            />
            {isLocked && (
              <div
                title={t.locationLocked}
                className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-amber-500 text-white shadow-sm"
              >
                <Lock className="h-2.5 w-2.5" />
              </div>
            )}
          </div>
        </AdvancedMarker>
      </GoogleMap>

      {/* Pick-on-map Banner */}
      {pickTarget !== 'none' && (
        <div className="pointer-events-none fixed top-20 left-1/2 z-30 -translate-x-1/2 rounded-full bg-slate-900/90 px-4 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-sm">
          {pickTarget === 'origin' ? t.pickingOrigin : t.pickingDest}
        </div>
      )}

      {/* Bottom-Left: Google Maps-style Layers Card */}
      <div
        className={`fixed bottom-6 z-20 hidden transition-all duration-200 md:block ${
          drawerOpen ? 'left-[404px]' : 'left-4'
        }`}
      >
        {layersOpen && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-[0_4px_16px_rgba(0,0,0,0.2)]">
            {layerOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onChangeLayer(opt.id);
                  setLayersOpen(false);
                }}
                className={`flex w-16 flex-col items-center gap-1 rounded-lg p-1.5 text-[11px] font-medium transition-colors ${
                  mapLayer === opt.id
                    ? 'bg-blue-50 text-[#1A73E8] ring-1 ring-[#1A73E8]'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div
                  className={`h-9 w-12 rounded border border-black/10 ${opt.previewBg}`}
                />
                <span className="truncate">{opt.label}</span>
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => setLayersOpen((v) => !v)}
          className="flex h-16 w-16 flex-col items-center justify-center gap-1 rounded-xl border-2 border-white bg-white/95 text-slate-700 shadow-[0_2px_8px_rgba(0,0,0,0.28)] transition-transform hover:scale-[1.02]"
        >
          <Layers className="h-5 w-5 text-slate-700" />
          <span className="text-[11px] font-semibold">{t.layerDefault}</span>
        </button>
      </div>

      {locateError && (
        <div className="fixed bottom-20 left-1/2 z-40 w-[90%] max-w-sm -translate-x-1/2 rounded-xl bg-slate-900/95 px-4 py-2.5 text-center text-xs font-medium text-white shadow-lg">
          {locateError}
        </div>
      )}

      {lockWarning && !locateError && (
        <div className="fixed bottom-20 left-1/2 z-40 flex w-[92%] max-w-sm -translate-x-1/2 items-center justify-between gap-2 rounded-xl bg-slate-900/95 px-3.5 py-2.5 text-xs font-medium text-white shadow-lg">
          <span>{lockWarning}</span>
          <button
            type="button"
            onClick={onUnlockFromToast}
            className="shrink-0 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-600"
          >
            {t.unlockLocation}
          </button>
        </div>
      )}

      {/* Bottom-Right: Google Maps-style Lock, Recenter, My Location, and Zoom Controls */}
      <div className="fixed bottom-24 right-4 z-20 flex flex-col items-center gap-2.5 md:bottom-6">
        <button
          type="button"
          onClick={onToggleLock}
          title={isLocked ? t.unlockLocation : t.lockLocation}
          aria-label={isLocked ? t.unlockLocation : t.lockLocation}
          className={`flex h-10 w-10 items-center justify-center rounded-full shadow-[0_1px_5px_rgba(0,0,0,0.28)] transition-colors ${
            isLocked
              ? 'bg-amber-500 text-white hover:bg-amber-600'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {isLocked ? <Lock className="h-5 w-5" /> : <Unlock className="h-5 w-5" />}
        </button>

        <button
          type="button"
          onClick={handleRecenterPin}
          title={t.recenterPin}
          aria-label={t.recenterPin}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#1A73E8] shadow-[0_1px_5px_rgba(0,0,0,0.28)] transition-colors hover:bg-slate-50"
        >
          <Crosshair className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={handleLocateRealGps}
          disabled={locating}
          title={t.myLocation}
          aria-label={t.myLocation}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-700 shadow-[0_1px_5px_rgba(0,0,0,0.28)] transition-colors hover:bg-slate-50 disabled:opacity-75"
        >
          {locating ? (
            <Loader2 className="h-5 w-5 animate-spin text-[#1A73E8]" />
          ) : (
            <LocateFixed className="h-5 w-5" />
          )}
        </button>

        <div className="hidden flex-col overflow-hidden rounded-lg bg-white shadow-[0_1px_5px_rgba(0,0,0,0.28)] md:flex">
          <button
            type="button"
            onClick={() => handleZoom(1)}
            aria-label="Zoom in"
            className="flex h-9 w-9 items-center justify-center text-slate-700 transition-colors hover:bg-slate-100"
          >
            <Plus className="h-4 w-4" />
          </button>
          <div className="h-px w-full bg-slate-200" />
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            aria-label="Zoom out"
            className="flex h-9 w-9 items-center justify-center text-slate-700 transition-colors hover:bg-slate-100"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
