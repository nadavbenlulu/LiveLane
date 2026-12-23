import { LatLng, RouteOption, RouteWaypoint, SearchPlaceResult, TurnType } from '../types';
import { computeBearing } from './geo';

const routeCache = new Map<string, LatLng[]>();

export async function searchPlaces(query: string): Promise<SearchPlaceResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=6&accept-language=he,en&addressdetails=1&q=${encodeURIComponent(q)}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{
      place_id: number;
      name?: string;
      display_name: string;
      lat: string;
      lon: string;
      type?: string;
    }>;

    return data.map((item) => ({
      id: `nom-${item.place_id}`,
      name: item.name || item.display_name.split(',')[0],
      displayName: item.display_name,
      lat: parseFloat(item.lat),
      lng: parseFloat(item.lon),
      type: item.type,
    }));
  } catch {
    return [];
  }
}

export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&accept-language=he,en&zoom=16&lat=${lat}&lon=${lng}`;
    const res = await fetch(url);
    if (!res.ok) return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    const data = (await res.json()) as {
      address?: {
        road?: string;
        house_number?: string;
        city?: string;
        town?: string;
        village?: string;
        suburb?: string;
      };
      display_name?: string;
    };
    const a = data.address;
    if (a) {
      const road = [a.road, a.house_number].filter(Boolean).join(' ');
      const place = a.city || a.town || a.village || a.suburb || '';
      const combined = [road, place].filter(Boolean).join(', ');
      if (combined) return combined;
    }
    if (data.display_name) {
      return data.display_name.split(',').slice(0, 2).join(', ');
    }
  } catch {
    // ignore
  }
  return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

function mapOsrmTurn(type?: string, modifier?: string): TurnType {
  if (type === 'arrive') return 'arrive';
  if (type === 'off ramp' || type === 'fork') return 'exit';
  if (modifier === 'right' || modifier === 'sharp right') return 'right';
  if (modifier === 'slight right') return 'slight-right';
  if (modifier === 'left' || modifier === 'sharp left') return 'left';
  if (modifier === 'slight left') return 'slight-left';
  return 'straight';
}

function formatStepInstruction(type?: string, modifier?: string, name?: string): string {
  const streetPart = name ? ` אל ${name}` : '';
  if (type === 'arrive') return `הגעת ליעד${streetPart}!`;
  if (type === 'depart') return `צא לדרך${streetPart}`;
  if (type === 'roundabout' || type === 'rotary') return `היכנס לכיכר והמשך${streetPart}`;
  if (modifier === 'right' || modifier === 'sharp right') return `פנה ימינה${streetPart}`;
  if (modifier === 'slight right') return `המשך מעט ימינה${streetPart}`;
  if (modifier === 'left' || modifier === 'sharp left') return `פנה שמאלה${streetPart}`;
  if (modifier === 'slight left') return `המשך מעט שמאלה${streetPart}`;
  return `המשך ישר${streetPart}`;
}

export async function calculateDynamicRoute(
  origin: LatLng,
  originLabel: string,
  destination: LatLng,
  destinationLabel: string
): Promise<RouteOption> {
  const fallbackRoute: RouteOption = {
    id: `dyn-${Date.now()}`,
    name: `${originLabel} ← ${destinationLabel}`,
    origin: originLabel,
    destination: destinationLabel,
    tag: 'fastest',
    distanceKm: Math.max(0.5, Math.round(haversineKm(origin, destination) * 10) / 10),
    durationMin: Math.max(2, Math.round(haversineKm(origin, destination) * 1.3)),
    trafficLevel: 'clear',
    tollRoad: false,
    summary: 'מסלול מחושב מהמיקום הנוכחי שלך',
    geometry: [origin, destination],
    waypoints: [
      {
        lat: origin.lat,
        lng: origin.lng,
        street: originLabel,
        city: originLabel,
        speedLimit: 70,
        instruction: `צא לדרך לכיוון ${destinationLabel}`,
        turn: 'straight',
        scenery: 'city',
        lanes: 2,
        traffic: 'clear',
      },
      {
        lat: destination.lat,
        lng: destination.lng,
        street: destinationLabel,
        city: destinationLabel,
        speedLimit: 50,
        instruction: `הגעת ליעד: ${destinationLabel}`,
        turn: 'arrive',
        scenery: 'city',
        lanes: 2,
        traffic: 'clear',
      },
    ],
  };

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson&steps=true`;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 9000);
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timeoutId);

    if (!res.ok) return fallbackRoute;

    const data = (await res.json()) as {
      routes?: Array<{
        distance: number;
        duration: number;
        geometry?: { coordinates?: Array<[number, number]> };
        legs?: Array<{
          steps?: Array<{
            name?: string;
            distance: number;
            maneuver?: {
              type?: string;
              modifier?: string;
              location?: [number, number];
            };
          }>;
        }>;
      }>;
    };

    const best = data.routes?.[0];
    if (!best || !best.geometry?.coordinates?.length) return fallbackRoute;

    const geometry: LatLng[] = best.geometry.coordinates.map(([lng, lat]) => ({
      lat,
      lng,
    }));
    const distanceKm = Math.max(0.2, Math.round((best.distance / 1000) * 10) / 10);
    const durationMin = Math.max(1, Math.round(best.duration / 60));

    const steps = best.legs?.[0]?.steps || [];
    const waypoints: RouteWaypoint[] = steps
      .filter((s) => s.maneuver?.location)
      .slice(0, 40)
      .map((s) => {
        const [lng, lat] = s.maneuver!.location!;
        const streetName = s.name || destinationLabel;
        return {
          lat,
          lng,
          street: streetName,
          city: s.maneuver?.type === 'arrive' ? destinationLabel : streetName,
          speedLimit: distanceKm > 20 ? 100 : 60,
          instruction: formatStepInstruction(
            s.maneuver?.type,
            s.maneuver?.modifier,
            s.name
          ),
          turn: mapOsrmTurn(s.maneuver?.type, s.maneuver?.modifier),
          scenery: distanceKm > 20 ? 'highway' : 'city',
          lanes: 3,
          traffic: 'clear',
        };
      });

    if (waypoints.length < 2) {
      waypoints.push(...fallbackRoute.waypoints);
    }

    const routeId = `dyn-${origin.lat.toFixed(3)}-${origin.lng.toFixed(3)}-${destination.lat.toFixed(3)}-${destination.lng.toFixed(3)}`;
    routeCache.set(routeId, geometry);

    return {
      id: routeId,
      name: `${originLabel} ← ${destinationLabel}`,
      origin: originLabel,
      destination: destinationLabel,
      tag: 'fastest',
      distanceKm,
      durationMin,
      trafficLevel: 'clear',
      tollRoad: false,
      summary: `מסלול אמיתי מהמיקום שלך · ${waypoints.length} שלבי הכוונה`,
      geometry,
      waypoints,
    };
  } catch {
    return fallbackRoute;
  }
}

export async function fetchRoadGeometry(route: RouteOption): Promise<LatLng[]> {
  if (route.geometry && route.geometry.length > 2) {
    return route.geometry;
  }
  if (routeCache.has(route.id)) {
    return routeCache.get(route.id)!;
  }

  const fallback: LatLng[] = route.waypoints.map((w) => ({
    lat: w.lat,
    lng: w.lng,
  }));

  try {
    const coords = route.waypoints.map((w) => `${w.lng},${w.lat}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 7000);

    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timeoutId);

    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);

    const data = (await res.json()) as {
      routes?: Array<{ geometry?: { coordinates?: Array<[number, number]> } }>;
    };
    const rawCoords = data.routes?.[0]?.geometry?.coordinates;
    if (rawCoords && rawCoords.length > 2) {
      const path: LatLng[] = rawCoords.map(([lng, lat]) => ({ lat, lng }));
      routeCache.set(route.id, path);
      return path;
    }
  } catch {
    // fallback gracefully
  }

  routeCache.set(route.id, fallback);
  return fallback;
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sin1 = Math.sin(dLat / 2);
  const sin2 = Math.sin(dLng / 2);
  const h =
    sin1 * sin1 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sin2 * sin2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export interface SampledPoint {
  lat: number;
  lng: number;
  heading: number;
}

function approxDist(a: LatLng, b: LatLng): number {
  const cosLat = Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  return Math.hypot((b.lng - a.lng) * cosLat, b.lat - a.lat);
}

export function buildCumulativeLengths(path: LatLng[]): number[] {
  const cum: number[] = [0];
  for (let i = 1; i < path.length; i++) {
    cum.push(cum[i - 1] + approxDist(path[i - 1], path[i]));
  }
  return cum;
}

export function samplePathAtProgress(
  path: LatLng[],
  cumLengths: number[],
  progress: number
): SampledPoint {
  if (path.length === 0) return { lat: 32.0744, lng: 34.7918, heading: 0 };
  if (path.length === 1) return { lat: path[0].lat, lng: path[0].lng, heading: 0 };

  const total = cumLengths[cumLengths.length - 1] || 1;
  const target = Math.max(0, Math.min(1, progress)) * total;

  let lo = 0;
  let hi = cumLengths.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cumLengths[mid] <= target) lo = mid;
    else hi = mid;
  }

  const segLen = Math.max(1e-9, cumLengths[hi] - cumLengths[lo]);
  const t = Math.max(0, Math.min(1, (target - cumLengths[lo]) / segLen));

  const a = path[lo];
  const b = path[hi];
  const lat = a.lat + (b.lat - a.lat) * t;
  const lng = a.lng + (b.lng - a.lng) * t;

  const lookAheadIdx = Math.min(
    path.length - 1,
    hi + Math.min(3, Math.floor(path.length * 0.01))
  );
  const heading = computeBearing({ lat, lng }, path[lookAheadIdx]);
  return { lat, lng, heading };
}
