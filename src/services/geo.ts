import { LatLng, RouteOption, RouteWaypoint } from '../types';

export interface RoutePosition {
  lat: number;
  lng: number;
  heading: number; // degrees 0..360
  segmentIndex: number;
  segmentProgress: number; // 0..1 within current segment
  currentWaypoint: RouteWaypoint;
  nextWaypoint: RouteWaypoint;
  distanceToNextTurnMeters: number;
  remainingKm: number;
  remainingMin: number;
  currentSpeedKmh: number;
}

export function computeBearing(from: LatLng, to: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function interpolateRoute(
  route: RouteOption,
  progress: number,
  speedOverride?: number | null
): RoutePosition {
  const clamped = Math.max(0, Math.min(1, progress));
  const wps = route.waypoints;
  const totalSegments = Math.max(1, wps.length - 1);
  const scaled = clamped * totalSegments;
  const segmentIndex = Math.min(totalSegments - 1, Math.floor(scaled));
  const segmentProgress = clamped >= 1 ? 1 : scaled - segmentIndex;

  const currentWaypoint = wps[segmentIndex];
  const nextWaypoint = wps[Math.min(wps.length - 1, segmentIndex + 1)];

  const lat =
    currentWaypoint.lat + (nextWaypoint.lat - currentWaypoint.lat) * segmentProgress;
  const lng =
    currentWaypoint.lng + (nextWaypoint.lng - currentWaypoint.lng) * segmentProgress;

  const heading = computeBearing(currentWaypoint, nextWaypoint);
  const avgSegmentKm = route.distanceKm / totalSegments;
  const distanceToNextTurnMeters = Math.max(
    0,
    Math.round((1 - segmentProgress) * avgSegmentKm * 1000)
  );

  const remainingKm = Math.max(0, route.distanceKm * (1 - clamped));
  const remainingMin = Math.max(0, Math.round(route.durationMin * (1 - clamped)));

  const trafficFactor =
    currentWaypoint.traffic === 'heavy'
      ? 0.48
      : currentWaypoint.traffic === 'moderate'
        ? 0.76
        : 0.96;

  const wobble = Math.sin(clamped * Math.PI * 18) * 3;
  const simulatedSpeed =
    clamped >= 1
      ? 0
      : Math.max(18, Math.round(currentWaypoint.speedLimit * trafficFactor + wobble));

  const currentSpeedKmh =
    typeof speedOverride === 'number' && speedOverride >= 0
      ? Math.round(speedOverride)
      : simulatedSpeed;

  return {
    lat,
    lng,
    heading,
    segmentIndex,
    segmentProgress,
    currentWaypoint,
    nextWaypoint,
    distanceToNextTurnMeters,
    remainingKm,
    remainingMin,
    currentSpeedKmh,
  };
}

export function formatDistanceMeters(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} ק"מ`;
  }
  const rounded = Math.max(10, Math.round(meters / 10) * 10);
  return `${rounded} מ'`;
}

export function formatEtaClock(remainingMin: number): string {
  const eta = new Date(Date.now() + remainingMin * 60 * 1000);
  return eta.toLocaleTimeString('he-IL', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatRelativeTime(timestamp: number): string {
  const diffMin = Math.max(0, Math.round((Date.now() - timestamp) / 60000));
  if (diffMin < 1) return 'ממש עכשיו';
  if (diffMin === 1) return 'לפני דקה';
  if (diffMin < 60) return `לפני ${diffMin} דק'`;
  const diffHours = Math.round(diffMin / 60);
  return `לפני ${diffHours} שע'`;
}
