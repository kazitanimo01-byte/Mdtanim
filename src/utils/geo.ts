import type { LatLngLiteral } from '../types/location';

const EARTH_RADIUS_M = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineDistanceMeters(a: LatLngLiteral, b: LatLngLiteral): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function computeBearingDegrees(a: LatLngLiteral, b: LatLngLiteral): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const brng = toDeg(Math.atan2(y, x));
  return (brng + 360) % 360;
}

export function offsetCoordinate(
  origin: LatLngLiteral,
  bearingDeg: number,
  distanceMeters: number
): LatLngLiteral {
  if (distanceMeters === 0) return origin;
  const angDist = distanceMeters / EARTH_RADIUS_M;
  const brng = toRad(bearingDeg);
  const lat1 = toRad(origin.lat);
  const lng1 = toRad(origin.lng);

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angDist) + Math.cos(lat1) * Math.sin(angDist) * Math.cos(brng)
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(angDist) * Math.cos(lat1),
      Math.cos(angDist) - Math.sin(lat1) * Math.sin(lat2)
    );

  return {
    lat: Number(toDeg(lat2).toFixed(6)),
    lng: Number(toDeg(lng2).toFixed(6)),
  };
}

export function interpolateAlongPath(
  path: LatLngLiteral[],
  distanceTraveledMeters: number
): {
  position: LatLngLiteral;
  bearing: number;
  totalMeters: number;
  clampedDistance: number;
  finished: boolean;
} {
  if (path.length === 0) {
    return {
      position: { lat: 23.8103, lng: 90.4125 },
      bearing: 0,
      totalMeters: 0,
      clampedDistance: 0,
      finished: true,
    };
  }
  if (path.length === 1) {
    return {
      position: path[0],
      bearing: 0,
      totalMeters: 0,
      clampedDistance: 0,
      finished: true,
    };
  }

  let totalMeters = 0;
  const segmentLengths: number[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const seg = haversineDistanceMeters(path[i], path[i + 1]);
    segmentLengths.push(seg);
    totalMeters += seg;
  }

  if (totalMeters <= 0) {
    return {
      position: path[0],
      bearing: 0,
      totalMeters: 0,
      clampedDistance: 0,
      finished: true,
    };
  }

  const clampedDistance = Math.max(0, Math.min(distanceTraveledMeters, totalMeters));
  const finished = distanceTraveledMeters >= totalMeters;

  let accum = 0;
  for (let i = 0; i < segmentLengths.length; i++) {
    const segLen = segmentLengths[i];
    if (accum + segLen >= clampedDistance || i === segmentLengths.length - 1) {
      const ratio = segLen > 0 ? Math.min(1, Math.max(0, (clampedDistance - accum) / segLen)) : 0;
      const start = path[i];
      const end = path[i + 1];
      const position: LatLngLiteral = {
        lat: Number((start.lat + (end.lat - start.lat) * ratio).toFixed(6)),
        lng: Number((start.lng + (end.lng - start.lng) * ratio).toFixed(6)),
      };
      const bearing = computeBearingDegrees(start, end);
      return { position, bearing, totalMeters, clampedDistance, finished };
    }
    accum += segLen;
  }

  return {
    position: path[path.length - 1],
    bearing: computeBearingDegrees(path[path.length - 2], path[path.length - 1]),
    totalMeters,
    clampedDistance: totalMeters,
    finished: true,
  };
}

export function generateGpxXml(points: LatLngLiteral[], trackName = 'RootGPS Delivery Route'): string {
  const safePoints = points.length > 0 ? points : [{ lat: 23.8103, lng: 90.4125 }];
  const now = new Date();
  const trkpts = safePoints
    .map((pt, idx) => {
      const t = new Date(now.getTime() + idx * 3000).toISOString();
      return `      <trkpt lat="${pt.lat.toFixed(6)}" lon="${pt.lng.toFixed(6)}">\n        <ele>12.0</ele>\n        <time>${t}</time>\n      </trkpt>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="RootGPS Studio" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${trackName}</name>
    <time>${now.toISOString()}</time>
  </metadata>
  <trk>
    <name>${trackName}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>`;
}
