import React, { useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  MapMouseEvent,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Gamepad2,
  Heart,
  Loader2,
  LocateFixed,
  Lock,
  Minus,
  Pause,
  Play,
  Plus,
  Save,
  Search,
  Settings,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { LatLngLiteral, MapLayerType, MapPickTarget } from '../types/location';

interface MapCanvasProps {
  t: Record<string, string>;
  center: LatLngLiteral;
  spoofPosition: LatLngLiteral;
  bearing: number;
  isSpoofing: boolean;
  isLocked: boolean;
  onToggleSpoofing: () => void;
  onToggleLock: () => void;
  onClearPin: () => void;
  onOpenSaveModal: () => void;
  onOpenSavedList: () => void;
  onOpenTargetApps: () => void;
  onOpenSearchRoute: () => void;
  onOpenSettings: () => void;
  joystickOpen: boolean;
  onToggleJoystick: () => void;
  statusToast: string | null;
  lockWarning: string | null;
  onUnlockFromToast: () => void;
  mapLayer: MapLayerType;
  origin: LatLngLiteral | null;
  destination: LatLngLiteral | null;
  pickTarget: MapPickTarget;
  onMapClickCoordinates: (coords: LatLngLiteral) => void;
}

export const MapCanvas: React.FC<MapCanvasProps> = ({
  t,
  center,
  spoofPosition,
  bearing,
  isSpoofing,
  isLocked,
  onToggleSpoofing,
  onToggleLock,
  onClearPin,
  onOpenSaveModal,
  onOpenSavedList,
  onOpenTargetApps,
  onOpenSearchRoute,
  onOpenSettings,
  joystickOpen,
  onToggleJoystick,
  statusToast,
  lockWarning,
  onUnlockFromToast,
  mapLayer,
  origin,
  destination,
  pickTarget,
  onMapClickCoordinates,
}) => {
  const map = useMap();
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
        // Fall through
      }
    }

    runBrowserGeolocation();
  };

  const activeToast = locateError || lockWarning || statusToast;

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

        {/* Spoofed GPS Marker (Orange/Amber ring + Blue core dot + Heading pointer) */}
        <AdvancedMarker position={spoofPosition} title="GPS Pin" zIndex={50}>
          <div className="relative flex items-center justify-center">
            <div
              className={`h-8 w-8 rounded-full border-[3px] shadow-md transition-colors ${
                isSpoofing
                  ? 'border-[#EA580C] bg-[#EA580C]/20'
                  : 'border-slate-500 bg-slate-500/15'
              }`}
            />
            <div
              style={{ transform: `rotate(${bearing}deg)` }}
              className="pointer-events-none absolute -inset-1.5 flex items-start justify-center"
            >
              <div
                className={`h-0 w-0 border-x-[5px] border-b-[8px] border-x-transparent ${
                  isSpoofing ? 'border-b-[#1A73E8]' : 'border-b-slate-500'
                }`}
              />
            </div>
            <div
              className={`absolute h-4 w-4 rounded-full border-2 border-white shadow-sm ${
                isSpoofing ? 'bg-[#1A73E8]' : 'bg-slate-600'
              }`}
            />
            {isLocked && (
              <div
                title={t.locationLocked}
                className="absolute -top-2 -right-2 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-amber-500 text-white shadow-xs"
              >
                <Lock className="h-2.5 w-2.5" />
              </div>
            )}
          </div>
        </AdvancedMarker>
      </GoogleMap>

      {/* Pick-on-map Banner */}
      {pickTarget !== 'none' && (
        <div className="pointer-events-none fixed top-6 left-1/2 z-30 -translate-x-1/2 rounded-2xl bg-slate-900/90 px-4 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-sm">
          {pickTarget === 'origin' ? t.pickingOrigin : t.pickingDest}
        </div>
      )}

      {/* Floating White Status / Lock Toast right above Play Button */}
      {activeToast && (
        <div className="fixed bottom-24 left-1/2 z-30 flex max-w-[85vw] -translate-x-1/2 items-center gap-3 rounded-2xl bg-white/95 px-5 py-3 text-center text-xs font-medium text-slate-800 shadow-[0_6px_22px_rgba(0,0,0,0.18)] backdrop-blur-sm">
          <span>{activeToast}</span>
          {lockWarning && !locateError && (
            <button
              type="button"
              onClick={onUnlockFromToast}
              className="shrink-0 rounded-full bg-amber-500 px-3 py-1 text-[11px] font-bold text-white hover:bg-amber-600"
            >
              {t.unlockLocation}
            </button>
          )}
        </div>
      )}

      {/* Bottom-Center Large Play / Pause Button */}
      <div className="fixed bottom-4 left-1/2 z-20 -translate-x-1/2">
        <button
          type="button"
          onClick={onToggleSpoofing}
          aria-label={isSpoofing ? t.stopSpoofing : t.startSpoofing}
          title={isSpoofing ? t.stopSpoofing : t.startSpoofing}
          className={`flex h-16 w-16 items-center justify-center rounded-full border-[3px] shadow-[0_6px_20px_rgba(0,0,0,0.28)] transition-all active:scale-95 ${
            isSpoofing
              ? 'border-[#0866FF] bg-white text-[#0866FF] ring-4 ring-[#0866FF]/20'
              : 'border-slate-800 bg-slate-200/95 text-slate-800'
          }`}
        >
          {isSpoofing ? (
            <Pause className="h-7 w-7 fill-[#0866FF]" />
          ) : (
            <Play className="ml-0.5 h-7 w-7 fill-slate-800" />
          )}
        </button>
      </div>

      {/* Inner-Right Floating Action Column (Target Apps, Search/Route, Joystick, Settings Gear) */}
      <div className="fixed right-[68px] bottom-4 z-20 flex flex-col items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenTargetApps}
          title={t.targetAppsTitle}
          aria-label={t.targetAppsTitle}
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white p-1.5 shadow-[0_3px_12px_rgba(0,0,0,0.24)] ring-1 ring-black/10 transition-transform active:scale-95"
        >
          <img src="/icon.svg" alt={t.targetAppsTitle} className="h-full w-full object-contain" />
        </button>

        <button
          type="button"
          onClick={onOpenSearchRoute}
          title={t.searchAndRouteTitle}
          aria-label={t.searchAndRouteTitle}
          className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#E11D48] bg-white text-slate-800 shadow-[0_3px_12px_rgba(0,0,0,0.24)] transition-transform active:scale-95"
        >
          <Search className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={onToggleJoystick}
          title={t.joystickToggle}
          aria-label={t.joystickToggle}
          className={`flex h-11 w-11 items-center justify-center rounded-full border-2 shadow-[0_3px_12px_rgba(0,0,0,0.24)] transition-transform active:scale-95 ${
            joystickOpen
              ? 'border-[#0866FF] bg-[#0866FF] text-white'
              : 'border-[#F59E0B] bg-white text-slate-800'
          }`}
        >
          <Gamepad2 className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title={t.settingsTitle}
          aria-label={t.settingsTitle}
          className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-red-500/85 bg-slate-950 text-amber-400 shadow-[0_3px_12px_rgba(0,0,0,0.3)] transition-transform active:scale-95"
        >
          <Settings className="h-5 w-5" />
        </button>
      </div>

      {/* Right-Edge Vertical Floating Action Column (Trash, Save, Lock, Heart, +, -, My Location) */}
      <div className="fixed right-3 bottom-4 z-20 flex flex-col items-center gap-2.5">
        <button
          type="button"
          onClick={onClearPin}
          title={t.stopSpoofing}
          aria-label={t.stopSpoofing}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#CE7A7A] text-white ring-2 ring-white/90 shadow-[0_3px_12px_rgba(0,0,0,0.24)] transition-transform active:scale-95"
        >
          <Trash2 className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={onOpenSaveModal}
          title={t.inputCoordTitle}
          aria-label={t.inputCoordTitle}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#CE7A7A] text-white ring-2 ring-white/90 shadow-[0_3px_12px_rgba(0,0,0,0.24)] transition-transform active:scale-95"
        >
          <Save className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={onToggleLock}
          title={isLocked ? t.unlockLocation : t.lockLocation}
          aria-label={isLocked ? t.unlockLocation : t.lockLocation}
          className={`flex h-11 w-11 items-center justify-center rounded-full ring-2 ring-white/90 shadow-[0_3px_12px_rgba(0,0,0,0.24)] transition-transform active:scale-95 ${
            isLocked ? 'bg-amber-500 text-white' : 'bg-[#A1A1AA] text-slate-900'
          }`}
        >
          {isLocked ? <Lock className="h-5 w-5" /> : <Unlock className="h-5 w-5" />}
        </button>

        <button
          type="button"
          onClick={onOpenSavedList}
          title={t.tabSaved}
          aria-label={t.tabSaved}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#A1A1AA] text-slate-900 ring-2 ring-white/90 shadow-[0_3px_12px_rgba(0,0,0,0.24)] transition-transform active:scale-95"
        >
          <Heart className="h-5 w-5 fill-slate-900" />
        </button>

        <button
          type="button"
          onClick={() => handleZoom(1)}
          aria-label="Zoom in"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#7C83DB] text-white ring-2 ring-white/90 shadow-[0_3px_12px_rgba(0,0,0,0.24)] transition-transform active:scale-95"
        >
          <Plus className="h-5 w-5 stroke-[2.5]" />
        </button>

        <button
          type="button"
          onClick={() => handleZoom(-1)}
          aria-label="Zoom out"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#7C83DB] text-white ring-2 ring-white/90 shadow-[0_3px_12px_rgba(0,0,0,0.24)] transition-transform active:scale-95"
        >
          <Minus className="h-5 w-5 stroke-[2.5]" />
        </button>

        <button
          type="button"
          onClick={handleLocateRealGps}
          disabled={locating}
          title={t.myLocation}
          aria-label={t.myLocation}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#CE7A7A] text-white ring-2 ring-white/90 shadow-[0_3px_12px_rgba(0,0,0,0.24)] transition-transform active:scale-95 disabled:opacity-75"
        >
          {locating ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <LocateFixed className="h-5 w-5" />
          )}
        </button>
      </div>
    </div>
  );
};
