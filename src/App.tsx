import React, { useCallback, useEffect, useRef, useState } from 'react';
import { APIProvider, useMap } from '@vis.gl/react-google-maps';
import { InputCoordinateModal } from './components/InputCoordinateModal';
import { JoystickPad } from './components/JoystickPad';
import { MapCanvas } from './components/MapCanvas';
import { SavedSpotsOverlay } from './components/SavedSpotsOverlay';
import { SearchRouteModal } from './components/SearchRouteModal';
import { SettingsModal } from './components/SettingsModal';
import { TargetAppsModal } from './components/TargetAppsModal';
import { useRouteCalculator } from './hooks/useRouteCalculator';
import { RIDER_MODE_SPEEDS, translations } from './i18n/translations';
import type {
  Language,
  LatLngLiteral,
  MapLayerType,
  MapPickTarget,
  RiderMode,
  SavedSpot,
  SpoofTelemetry,
  TargetAppEntry,
  TargetAppMode,
} from './types/location';
import {
  computeBearingDegrees,
  interpolateAlongPath,
  offsetCoordinate,
} from './utils/geo';

const DEFAULT_CENTER: LatLngLiteral = { lat: 23.8103, lng: 90.4125 };
const SAVED_SPOTS_KEY = 'kazi_saved_spots_v1';
const PRESETS_SEEDED_KEY = 'kazi_presets_v2_seeded';
const TELEMETRY_KEY = 'kazi_telemetry_v1';
const TARGET_APPS_KEY = 'kazi_target_apps_v1';

const DEFAULT_SAVED_SPOTS: SavedSpot[] = [
  {
    id: 'preset-al-mira',
    name: 'al mira',
    address: '25.256829, 51.437408',
    lat: 25.256829,
    lng: 51.437408,
    createdAt: new Date(2026, 11, 2, 20, 36, 4).getTime(),
  },
  {
    id: 'preset-haddix',
    name: 'haddix',
    address: '25.265860, 51.430304',
    lat: 25.26586,
    lng: 51.430304,
    createdAt: new Date(2026, 11, 3, 4, 59, 27).getTime(),
  },
  {
    id: 'preset-pizza',
    name: 'পিজ্জা',
    address: '25.263073, 51.430309',
    lat: 25.263073,
    lng: 51.430309,
    createdAt: new Date(2026, 11, 4, 1, 8, 51).getTime(),
  },
  {
    id: 'preset-teatim',
    name: 'teatim',
    address: '25.263346, 51.430557',
    lat: 25.263346,
    lng: 51.430557,
    createdAt: new Date(2026, 11, 4, 1, 20, 12).getTime(),
  },
  {
    id: 'preset-mc-donals',
    name: 'mc donals',
    address: '25.2605439, 51.4301720',
    lat: 25.2605439,
    lng: 51.430172,
    createdAt: new Date(2026, 11, 4, 1, 26, 25).getTime(),
  },
  {
    id: 'preset-mc',
    name: 'mc',
    address: '25.2605443, 51.4301724',
    lat: 25.2605443,
    lng: 51.4301724,
    createdAt: new Date(2026, 11, 4, 3, 49, 1).getTime(),
  },
  {
    id: 'preset-birot',
    name: 'birot',
    address: '25.266748, 51.430423',
    lat: 25.266748,
    lng: 51.430423,
    createdAt: new Date(2026, 11, 5, 5, 46, 52).getTime(),
  },
  {
    id: 'preset-riyan-mc',
    name: 'riyan mc',
    address: '25.293229, 51.420212',
    lat: 25.293229,
    lng: 51.420212,
    createdAt: new Date(2026, 11, 6, 1, 47, 1).getTime(),
  },
  {
    id: 'preset-bani-hajar-mc',
    name: 'bani hajar mc',
    address: '25.319611, 51.407528',
    lat: 25.319611,
    lng: 51.407528,
    createdAt: new Date(2026, 11, 6, 6, 15, 28).getTime(),
  },
  {
    id: 'preset-karak-marmi',
    name: 'karak marmi',
    address: '25.254484, 51.430550',
    lat: 25.254484,
    lng: 51.43055,
    createdAt: new Date(2026, 11, 7, 5, 43, 36).getTime(),
  },
  {
    id: 'preset-cerifor',
    name: 'cerifor',
    address: '25.2597702, 51.4422181',
    lat: 25.2597702,
    lng: 51.4422181,
    createdAt: new Date(2026, 11, 9, 3, 29, 48).getTime(),
  },
  {
    id: 'preset-al-safir',
    name: 'al safir',
    address: '25.260868, 51.430358',
    lat: 25.260868,
    lng: 51.430358,
    createdAt: new Date(2026, 11, 9, 5, 19, 16).getTime(),
  },
];

const DEFAULT_TARGET_APPS: TargetAppEntry[] = [
  { packageName: 'com.google.android.apps.maps', label: 'Google Maps', selected: true },
  { packageName: 'com.global.foodpanda.android', label: 'foodpanda', selected: true },
  { packageName: 'com.pathao.user', label: 'Pathao', selected: false },
  { packageName: 'com.ubercab', label: 'Uber', selected: false },
  { packageName: 'com.ubercab.eats', label: 'Uber Eats', selected: false },
  { packageName: 'com.grabtaxi.passenger', label: 'Grab', selected: false },
  { packageName: 'com.dd.doordash', label: 'DoorDash', selected: false },
  { packageName: 'com.facebook.lite', label: 'Facebook Lite', selected: false },
];

const DEFAULT_TELEMETRY: SpoofTelemetry = {
  position: DEFAULT_CENTER,
  bearing: 0,
  speedKmh: RIDER_MODE_SPEEDS.scooter,
  accuracyMeters: 3.5,
  altitudeMeters: 14,
  jitterEnabled: true,
  isSpoofing: true,
  isLocked: false,
};

function loadSavedSpots(): SavedSpot[] {
  try {
    const raw = localStorage.getItem(SAVED_SPOTS_KEY);
    const existing = raw ? (JSON.parse(raw) as SavedSpot[]) : [];
    const safeExisting = Array.isArray(existing) ? existing : [];
    const seeded = localStorage.getItem(PRESETS_SEEDED_KEY) === 'true';

    if (!seeded) {
      const existingIds = new Set(safeExisting.map((s) => s.id));
      const merged = [
        ...safeExisting,
        ...DEFAULT_SAVED_SPOTS.filter((p) => !existingIds.has(p.id)),
      ];
      localStorage.setItem(PRESETS_SEEDED_KEY, 'true');
      localStorage.setItem(SAVED_SPOTS_KEY, JSON.stringify(merged));
      return merged;
    }

    return safeExisting;
  } catch {
    return DEFAULT_SAVED_SPOTS;
  }
}

function loadTelemetry(): SpoofTelemetry {
  try {
    const raw = localStorage.getItem(TELEMETRY_KEY);
    if (!raw) return DEFAULT_TELEMETRY;
    const parsed = JSON.parse(raw) as Partial<SpoofTelemetry>;
    if (
      parsed.position &&
      typeof parsed.position.lat === 'number' &&
      typeof parsed.position.lng === 'number'
    ) {
      return {
        ...DEFAULT_TELEMETRY,
        ...parsed,
        position: {
          lat: parsed.position.lat,
          lng: parsed.position.lng,
        },
        isLocked: Boolean(parsed.isLocked),
      };
    }
    return DEFAULT_TELEMETRY;
  } catch {
    return DEFAULT_TELEMETRY;
  }
}

function loadTargetConfig(): { mode: TargetAppMode; apps: TargetAppEntry[] } {
  try {
    const raw = localStorage.getItem(TARGET_APPS_KEY);
    if (!raw) return { mode: 'all', apps: DEFAULT_TARGET_APPS };
    const parsed = JSON.parse(raw) as {
      mode?: TargetAppMode;
      apps?: TargetAppEntry[];
    };
    return {
      mode: parsed.mode === 'selected' ? 'selected' : 'all',
      apps:
        Array.isArray(parsed.apps) && parsed.apps.length > 0
          ? parsed.apps
          : DEFAULT_TARGET_APPS,
    };
  } catch {
    return { mode: 'all', apps: DEFAULT_TARGET_APPS };
  }
}

const Workspace: React.FC = () => {
  const map = useMap();

  const [lang, setLang] = useState<Language>('bn');
  const t = translations[lang];

  const [mapLayer, setMapLayer] = useState<MapLayerType>('roadmap');
  const [joystickOpen, setJoystickOpen] = useState(false);

  // Floating overlay modals matching reference design
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [savedListOpen, setSavedListOpen] = useState(false);
  const [targetAppsOpen, setTargetAppsOpen] = useState(false);
  const [searchRouteOpen, setSearchRouteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [telemetry, setTelemetry] = useState<SpoofTelemetry>(loadTelemetry);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [lockWarning, setLockWarning] = useState<string | null>(null);
  const [rootStatus, setRootStatus] = useState<'unknown' | 'granted' | 'missing'>('unknown');
  const [xposedStatus, setXposedStatus] = useState<'unknown' | 'active' | 'inactive'>('unknown');
  const [mockLocationStatus, setMockLocationStatus] = useState<'unknown' | 'ready' | 'missing'>('unknown');

  const initialTargets = loadTargetConfig();
  const [targetMode, setTargetMode] = useState<TargetAppMode>(initialTargets.mode);
  const [targetApps, setTargetApps] = useState<TargetAppEntry[]>(initialTargets.apps);

  const [savedSpots, setSavedSpots] = useState<SavedSpot[]>(loadSavedSpots);

  // Route states
  const [origin, setOrigin] = useState<LatLngLiteral | null>(null);
  const [originLabel, setOriginLabel] = useState('');
  const [destination, setDestination] = useState<LatLngLiteral | null>(null);
  const [destinationLabel, setDestinationLabel] = useState('');
  const [pickTarget, setPickTarget] = useState<MapPickTarget>('none');
  const [riderMode, setRiderMode] = useState<RiderMode>('scooter');

  const {
    computeRoute,
    resetRoute,
    routeSummary,
    isLoading: routeLoading,
    error: routeError,
  } = useRouteCalculator();

  // Simulation playback states
  const [isSimulating, setIsSimulating] = useState(false);
  const [loopRoute, setLoopRoute] = useState(true);
  const [distanceTraveled, setDistanceTraveled] = useState(0);
  const distanceTraveledRef = useRef(0);
  const speedKmhRef = useRef(telemetry.speedKmh);
  speedKmhRef.current = telemetry.speedKmh;

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => setStatusToast(null), 2600);
  }, []);

  // Persist saved spots
  useEffect(() => {
    try {
      localStorage.setItem(SAVED_SPOTS_KEY, JSON.stringify(savedSpots));
    } catch {
      // Ignore
    }
  }, [savedSpots]);

  // Persist telemetry & lock state
  useEffect(() => {
    try {
      localStorage.setItem(TELEMETRY_KEY, JSON.stringify(telemetry));
    } catch {
      // Ignore
    }
  }, [telemetry]);

  // Persist target app config
  useEffect(() => {
    try {
      localStorage.setItem(
        TARGET_APPS_KEY,
        JSON.stringify({ mode: targetMode, apps: targetApps })
      );
    } catch {
      // Ignore
    }
  }, [targetMode, targetApps]);

  const reloadPhoneApps = useCallback(() => {
    const bridge = (
      window as unknown as {
        KaziNative?: { getInstalledAppsJson?: () => string };
      }
    ).KaziNative;
    if (!bridge?.getInstalledAppsJson) return;
    try {
      const raw = bridge.getInstalledAppsJson();
      if (!raw) return;
      const list = JSON.parse(raw) as Array<{
        pkg: string;
        name: string;
        system?: boolean;
      }>;
      if (!Array.isArray(list) || list.length === 0) return;

      setTargetApps((prev) => {
        const selectedMap = new Map(prev.map((p) => [p.packageName, p.selected]));
        const merged: TargetAppEntry[] = list.map((item) => ({
          packageName: item.pkg,
          label: item.name || item.pkg,
          selected: selectedMap.get(item.pkg) ?? false,
          isSystem: Boolean(item.system),
        }));
        for (const old of prev) {
          if (!merged.some((m) => m.packageName === old.packageName)) {
            merged.push(old);
          }
        }
        return merged;
      });
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    reloadPhoneApps();
  }, [reloadPhoneApps]);

  const refreshBridgeDiagnostics = useCallback(() => {
    const bridge = (
      window as unknown as {
        KaziNative?: {
          getRootStatusJson?: () => string;
          getBridgeDiagnosticsJson?: () => string;
        };
      }
    ).KaziNative;

    if (bridge?.getBridgeDiagnosticsJson) {
      try {
        const diag = JSON.parse(bridge.getBridgeDiagnosticsJson()) as {
          root?: boolean;
          xposed?: boolean;
          mockAppSelected?: boolean;
          providersReady?: boolean;
        };
        setRootStatus(diag.root ? 'granted' : 'missing');
        setXposedStatus(diag.xposed ? 'active' : 'inactive');
        setMockLocationStatus(
          diag.mockAppSelected || diag.providersReady ? 'ready' : 'missing'
        );
        return;
      } catch {
        // Ignore
      }
    }

    if (bridge?.getRootStatusJson) {
      try {
        const res = bridge.getRootStatusJson();
        if (res === 'granted') setRootStatus('granted');
        else if (res === 'denied') setRootStatus('missing');
      } catch {
        // Ignore
      }
    }
  }, []);

  useEffect(() => {
    const win = window as unknown as { __kaziOnResume?: () => void };
    win.__kaziOnResume = refreshBridgeDiagnostics;
    return () => {
      win.__kaziOnResume = undefined;
    };
  }, [refreshBridgeDiagnostics]);

  // Sync coordinates & target apps to Android APK RootMockLocationService / Xposed
  useEffect(() => {
    const bridge = (
      window as unknown as {
        KaziNative?: {
          updateSpoofLocation?: (
            lat: number,
            lng: number,
            accuracy: number,
            altitude: number,
            speedMs: number,
            bearing: number,
            jitter: boolean,
            active: boolean,
            locked?: boolean,
            targetAppsCsv?: string
          ) => void;
        };
      }
    ).KaziNative;

    const targetAppsCsv =
      targetMode === 'all'
        ? ''
        : targetApps
            .filter((a) => a.selected)
            .map((a) => a.packageName)
            .join(',');

    if (bridge?.updateSpoofLocation) {
      bridge.updateSpoofLocation(
        telemetry.position.lat,
        telemetry.position.lng,
        telemetry.accuracyMeters,
        telemetry.altitudeMeters,
        telemetry.speedKmh / 3.6,
        telemetry.bearing,
        telemetry.jitterEnabled,
        telemetry.isSpoofing,
        telemetry.isLocked,
        targetAppsCsv
      );
    }

    refreshBridgeDiagnostics();
  }, [telemetry, targetMode, targetApps, refreshBridgeDiagnostics]);

  // Subtle natural GPS jitter when stationary and unlocked
  const [jitterOffset, setJitterOffset] = useState<LatLngLiteral>({ lat: 0, lng: 0 });
  useEffect(() => {
    if (!telemetry.isSpoofing || !telemetry.jitterEnabled || telemetry.isLocked || isSimulating) {
      setJitterOffset({ lat: 0, lng: 0 });
      return;
    }
    const id = window.setInterval(() => {
      setJitterOffset({
        lat: (Math.random() - 0.5) * 0.000018,
        lng: (Math.random() - 0.5) * 0.000018,
      });
    }, 1500);
    return () => window.clearInterval(id);
  }, [telemetry.isSpoofing, telemetry.jitterEnabled, telemetry.isLocked, isSimulating]);

  // Route simulation playback loop
  useEffect(() => {
    if (!isSimulating || !routeSummary || routeSummary.path.length < 2) return;

    const tickMs = 200;
    const interval = window.setInterval(() => {
      const metersPerSec = (speedKmhRef.current * 1000) / 3600;
      const nextDist = distanceTraveledRef.current + metersPerSec * (tickMs / 1000);
      const step = interpolateAlongPath(routeSummary.path, nextDist);

      if (step.finished) {
        if (loopRoute) {
          distanceTraveledRef.current = 0;
          setDistanceTraveled(0);
        } else {
          distanceTraveledRef.current = step.totalMeters;
          setDistanceTraveled(step.totalMeters);
          setIsSimulating(false);
        }
      } else {
        distanceTraveledRef.current = step.clampedDistance;
        setDistanceTraveled(step.clampedDistance);
      }

      setTelemetry((prev) => ({
        ...prev,
        isSpoofing: true,
        position: step.position,
        bearing: step.bearing,
      }));
    }, tickMs);

    return () => window.clearInterval(interval);
  }, [isSimulating, routeSummary, loopRoute]);

  const triggerLockedNotice = useCallback(() => {
    setLockWarning(t.lockedNotice);
    window.setTimeout(() => setLockWarning(null), 3200);
  }, [t.lockedNotice]);

  const handleToggleLock = useCallback(() => {
    setLockWarning(null);
    setTelemetry((prev) => {
      const nextLocked = !prev.isLocked;
      if (nextLocked) {
        setIsSimulating(false);
      }
      showToast(nextLocked ? t.locationLocked : t.locationUnlocked);
      return {
        ...prev,
        isLocked: nextLocked,
        isSpoofing: nextLocked ? true : prev.isSpoofing,
      };
    });
  }, [showToast, t.locationLocked, t.locationUnlocked]);

  const handleClearPin = useCallback(() => {
    setIsSimulating(false);
    setOrigin(null);
    setDestination(null);
    resetRoute();
    setTelemetry((prev) => ({
      ...prev,
      isSpoofing: false,
      isLocked: false,
    }));
    showToast(t.pinCleared);
  }, [resetRoute, showToast, t.pinCleared]);

  const handleJumpToCoords = useCallback(
    (coords: LatLngLiteral, lockAfter = false) => {
      setIsSimulating(false);
      setLockWarning(null);
      setTelemetry((prev) => ({
        ...prev,
        isSpoofing: true,
        isLocked: lockAfter ? true : prev.isLocked,
        bearing: computeBearingDegrees(prev.position, coords),
        position: coords,
      }));
      if (map) {
        map.panTo(coords);
        if ((map.getZoom() ?? 0) < 15) map.setZoom(16);
      }
    },
    [map]
  );

  const handleSaveCoordinate = useCallback(
    (coords: LatLngLiteral, name: string, lockAfter: boolean) => {
      const spot: SavedSpot = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        address: `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`,
        lat: coords.lat,
        lng: coords.lng,
        createdAt: Date.now(),
      };
      setSavedSpots((prev) => [spot, ...prev]);
      handleJumpToCoords(coords, lockAfter);
      showToast(`${t.spotSavedNotice}: ${name}`);
    },
    [handleJumpToCoords, showToast, t.spotSavedNotice]
  );

  const handleDeleteSpot = useCallback((id: string) => {
    setSavedSpots((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const handleMapClickCoordinates = useCallback(
    (coords: LatLngLiteral) => {
      if (pickTarget === 'origin') {
        setOrigin(coords);
        setOriginLabel(`${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`);
        setPickTarget('none');
        setSearchRouteOpen(true);
        return;
      }
      if (pickTarget === 'destination') {
        setDestination(coords);
        setDestinationLabel(`${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`);
        setPickTarget('none');
        setSearchRouteOpen(true);
        return;
      }

      if (telemetry.isLocked) {
        triggerLockedNotice();
        return;
      }

      setIsSimulating(false);
      setTelemetry((prev) => ({
        ...prev,
        isSpoofing: true,
        bearing: computeBearingDegrees(prev.position, coords),
        position: coords,
      }));
    },
    [pickTarget, telemetry.isLocked, triggerLockedNotice]
  );

  const handleJoystickMove = useCallback(
    (bearingDeg: number, distanceMeters: number) => {
      if (telemetry.isLocked) {
        triggerLockedNotice();
        return;
      }
      setIsSimulating(false);
      setTelemetry((prev) => {
        const nextPos = offsetCoordinate(prev.position, bearingDeg, distanceMeters);
        if (map) {
          map.panTo(nextPos);
        }
        return {
          ...prev,
          isSpoofing: true,
          bearing: bearingDeg,
          position: nextPos,
        };
      });
    },
    [map, telemetry.isLocked, triggerLockedNotice]
  );

  const handleComputeRoute = useCallback(() => {
    if (!origin || !destination) return;
    setIsSimulating(false);
    distanceTraveledRef.current = 0;
    setDistanceTraveled(0);
    void computeRoute(origin, destination, riderMode);
  }, [origin, destination, riderMode, computeRoute]);

  const handleResetSimulation = useCallback(() => {
    setIsSimulating(false);
    distanceTraveledRef.current = 0;
    setDistanceTraveled(0);
    if (routeSummary && routeSummary.path.length > 0) {
      setTelemetry((prev) => ({
        ...prev,
        position: routeSummary.path[0],
        bearing:
          routeSummary.path.length > 1
            ? computeBearingDegrees(routeSummary.path[0], routeSummary.path[1])
            : 0,
      }));
    } else {
      resetRoute();
    }
  }, [routeSummary, resetRoute]);

  const totalRouteMeters = routeSummary?.distanceMeters ?? 0;
  const routeProgressPct =
    totalRouteMeters > 0 ? Math.min(100, (distanceTraveled / totalRouteMeters) * 100) : 0;
  const remainingMeters = Math.max(0, totalRouteMeters - distanceTraveled);

  const displayPosition: LatLngLiteral = {
    lat: telemetry.position.lat + jitterOffset.lat,
    lng: telemetry.position.lng + jitterOffset.lng,
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#e5e3df]">
      <MapCanvas
        t={t}
        center={telemetry.position}
        spoofPosition={displayPosition}
        bearing={telemetry.bearing}
        isSpoofing={telemetry.isSpoofing}
        isLocked={telemetry.isLocked}
        onToggleSpoofing={() => {
          setTelemetry((prev) => {
            const next = !prev.isSpoofing;
            if (
              next &&
              rootStatus === 'missing' &&
              xposedStatus !== 'active' &&
              mockLocationStatus === 'missing'
            ) {
              showToast(t.noRootPlayNotice);
            } else {
              showToast(next ? t.spoofActive : t.spoofPaused);
            }
            return { ...prev, isSpoofing: next };
          });
        }}
        onToggleLock={handleToggleLock}
        onClearPin={handleClearPin}
        onOpenSaveModal={() => setSaveModalOpen(true)}
        onOpenSavedList={() => setSavedListOpen(true)}
        onOpenTargetApps={() => setTargetAppsOpen(true)}
        onOpenSearchRoute={() => setSearchRouteOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        joystickOpen={joystickOpen}
        onToggleJoystick={() => setJoystickOpen((v) => !v)}
        statusToast={statusToast}
        lockWarning={lockWarning}
        onUnlockFromToast={() => {
          setLockWarning(null);
          setTelemetry((prev) => ({ ...prev, isLocked: false }));
        }}
        mapLayer={mapLayer}
        origin={origin}
        destination={destination}
        pickTarget={pickTarget}
        onMapClickCoordinates={handleMapClickCoordinates}
      />

      {joystickOpen && (
        <JoystickPad
          title={t.joystickTitle}
          hint={t.joystickHint}
          speedKmh={telemetry.speedKmh}
          isSpoofing={telemetry.isSpoofing}
          onMove={handleJoystickMove}
          onClose={() => setJoystickOpen(false)}
        />
      )}

      <InputCoordinateModal
        open={saveModalOpen}
        initialCoords={telemetry.position}
        initialLocked={telemetry.isLocked}
        t={t}
        onClose={() => setSaveModalOpen(false)}
        onSaveCoordinate={handleSaveCoordinate}
      />

      <SavedSpotsOverlay
        open={savedListOpen}
        spots={savedSpots}
        t={t}
        onClose={() => setSavedListOpen(false)}
        onSelectSpot={(coords, name) => {
          handleJumpToCoords(coords);
          showToast(name);
        }}
        onDeleteSpot={handleDeleteSpot}
        onOpenAddCoordinate={() => setSaveModalOpen(true)}
      />

      <TargetAppsModal
        open={targetAppsOpen}
        t={t}
        rootStatus={rootStatus}
        xposedStatus={xposedStatus}
        mockLocationStatus={mockLocationStatus}
        onRecheckStatus={refreshBridgeDiagnostics}
        targetMode={targetMode}
        onChangeTargetMode={setTargetMode}
        targetApps={targetApps}
        onToggleTargetApp={(pkg) =>
          setTargetApps((prev) =>
            prev.map((a) => (a.packageName === pkg ? { ...a, selected: !a.selected } : a))
          )
        }
        onAddCustomTargetApp={(pkg) => {
          const clean = pkg.trim();
          if (!clean) return;
          setTargetApps((prev) => {
            if (prev.some((a) => a.packageName === clean)) {
              return prev.map((a) =>
                a.packageName === clean ? { ...a, selected: true } : a
              );
            }
            return [{ packageName: clean, label: clean, selected: true }, ...prev];
          });
          setTargetMode('selected');
        }}
        onReloadPhoneApps={reloadPhoneApps}
        onClose={() => setTargetAppsOpen(false)}
      />

      <SearchRouteModal
        open={searchRouteOpen}
        t={t}
        telemetry={telemetry}
        onJumpToCoords={(coords) => handleJumpToCoords(coords)}
        onUpdateTelemetry={(patch) => setTelemetry((prev) => ({ ...prev, ...patch }))}
        origin={origin}
        originLabel={originLabel}
        onChangeOriginText={setOriginLabel}
        onSetOrigin={(coords, label) => {
          setOrigin(coords);
          setOriginLabel(label);
        }}
        destination={destination}
        destinationLabel={destinationLabel}
        onChangeDestText={setDestinationLabel}
        onSetDestination={(coords, label) => {
          setDestination(coords);
          setDestinationLabel(label);
        }}
        pickTarget={pickTarget}
        onChangePickTarget={setPickTarget}
        riderMode={riderMode}
        onChangeRiderMode={setRiderMode}
        onComputeRoute={handleComputeRoute}
        routeSummary={routeSummary}
        routeLoading={routeLoading}
        routeError={routeError}
        isSimulating={isSimulating}
        onToggleSimulate={() => {
          if (!routeSummary || routeSummary.path.length < 2) return;
          if (telemetry.isLocked) {
            triggerLockedNotice();
            return;
          }
          setIsSimulating((v) => !v);
        }}
        onResetSimulation={handleResetSimulation}
        loopRoute={loopRoute}
        onToggleLoop={() => setLoopRoute((v) => !v)}
        routeProgressPct={routeProgressPct}
        remainingMeters={remainingMeters}
        onClose={() => setSearchRouteOpen(false)}
      />

      <SettingsModal
        open={settingsOpen}
        lang={lang}
        t={t}
        telemetry={telemetry}
        onUpdateTelemetry={(patch) => setTelemetry((prev) => ({ ...prev, ...patch }))}
        onToggleLock={handleToggleLock}
        mapLayer={mapLayer}
        onChangeLayer={setMapLayer}
        onToggleLang={() => setLang((l) => (l === 'bn' ? 'en' : 'bn'))}
        rootStatus={rootStatus}
        xposedStatus={xposedStatus}
        mockLocationStatus={mockLocationStatus}
        onRecheckStatus={refreshBridgeDiagnostics}
        onOpenTargetApps={() => setTargetAppsOpen(true)}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
};

export default function App() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden">
      {quotaExceeded && (
        <div className="sticky top-0 z-50 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-900 shadow-sm md:text-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-amber-950 underline hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <APIProvider apiKey={apiKey} libraries={['places', 'routes', 'marker']}>
          <Workspace />
        </APIProvider>
      </div>
    </div>
  );
}
