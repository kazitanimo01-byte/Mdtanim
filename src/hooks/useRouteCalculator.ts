import { useCallback, useEffect, useRef, useState } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import type { LatLngLiteral, RiderMode, RouteSummary } from '../types/location';

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429') ||
    msg.includes('Quota')
  );
}

function toGoogleTravelMode(mode: RiderMode): google.maps.TravelModeString {
  switch (mode) {
    case 'walk':
      return 'WALKING';
    case 'bicycle':
      return 'BICYCLING';
    case 'scooter':
    case 'car':
    default:
      return 'DRIVING';
  }
}

export function useRouteCalculator() {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);

  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearPolylines = useCallback(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearPolylines();
    };
  }, [clearPolylines]);

  const computeRoute = useCallback(
    async (origin: LatLngLiteral, destination: LatLngLiteral, riderMode: RiderMode) => {
      if (!routesLib || !map) return;

      const travelMode = toGoogleTravelMode(riderMode);
      const requestKey = `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}->${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}:${travelMode}`;

      if (lastFetchedKeyRef.current === requestKey && polylinesRef.current.length > 0) {
        return;
      }

      lastFetchedKeyRef.current = requestKey;
      const requestId = ++requestIdRef.current;

      clearPolylines();
      setIsLoading(true);
      setError(null);

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: origin.lat, lng: origin.lng },
        destination: { lat: destination.lat, lng: destination.lng },
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      try {
        const response = await routesLib.Route.computeRoutes(request);
        if (requestId !== requestIdRef.current) return;

        if (!response.routes || response.routes.length === 0) {
          setRouteSummary(null);
          setError('No route found between these points.');
          setIsLoading(false);
          return;
        }

        const primaryRoute = response.routes[0];
        const newPolylines = primaryRoute.createPolylines();
        const extractedPath: LatLngLiteral[] = [];

        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#1A73E8',
            strokeOpacity: 0.92,
            strokeWeight: 6,
          });
          polyline.setMap(map);
          const pts = polyline.getPath().getArray();
          pts.forEach((pt) => {
            extractedPath.push({ lat: pt.lat(), lng: pt.lng() });
          });
        });

        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, { top: 80, right: 40, bottom: 80, left: 40 });
        }

        const fallbackPath =
          extractedPath.length >= 2 ? extractedPath : [origin, destination];

        setRouteSummary({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          path: fallbackPath,
        });
        setIsLoading(false);
      } catch (err: unknown) {
        if (requestId !== requestIdRef.current) return;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setRouteSummary(null);
        setError(err instanceof Error ? err.message : 'Failed to compute route.');
        setIsLoading(false);
      }
    },
    [routesLib, map, clearPolylines]
  );

  const resetRoute = useCallback(() => {
    requestIdRef.current++;
    lastFetchedKeyRef.current = null;
    clearPolylines();
    setRouteSummary(null);
    setError(null);
    setIsLoading(false);
  }, [clearPolylines]);

  return {
    computeRoute,
    resetRoute,
    routeSummary,
    isLoading,
    error,
    isReady: Boolean(routesLib),
  };
}
