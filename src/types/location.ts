export interface LatLngLiteral {
  lat: number;
  lng: number;
}

export type MapLayerType = 'roadmap' | 'satellite' | 'hybrid' | 'terrain';

export type RiderMode = 'walk' | 'bicycle' | 'scooter' | 'car';

export type DrawerTab = 'location' | 'route' | 'saved' | 'root';

export type MapPickTarget = 'none' | 'spoof' | 'origin' | 'destination';

export type RootMethod = 'magisk_privapp' | 'termux_su' | 'kotlin_service' | 'lsposed_hide';

export type Language = 'bn' | 'en';

export interface SavedSpot {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  createdAt: number;
}

export interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
  path: LatLngLiteral[];
}

export type TargetAppMode = 'all' | 'selected';

export interface TargetAppEntry {
  packageName: string;
  label: string;
  selected: boolean;
  isSystem?: boolean;
}

export interface SpoofTelemetry {
  position: LatLngLiteral;
  bearing: number;
  speedKmh: number;
  accuracyMeters: number;
  altitudeMeters: number;
  jitterEnabled: boolean;
  isSpoofing: boolean;
  isLocked: boolean;
}
