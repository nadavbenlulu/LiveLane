import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl, { Map as MapLibreMap, Marker, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  LocateFixed,
  Loader2,
  Satellite,
  Map as MapIcon,
  Users,
  X,
  Hand,
} from 'lucide-react';
import { REPORT_META } from '../data/routes';
import { LatLng, MapLayerType, NearbyDriver, RoadReport, RouteOption } from '../types';
import { haversineKm } from '../services/routing';
import { formatDistanceMeters } from '../services/geo';

function ensureRtlPlugin() {
  try {
    if (
      typeof maplibregl.getRTLTextPluginStatus === 'function' &&
      maplibregl.getRTLTextPluginStatus() === 'unavailable'
    ) {
      maplibregl.setRTLTextPlugin(
        'https://unpkg.com/@mapbox/mapbox-gl-rtl-text@0.2.3/mapbox-gl-rtl-text.min.js',
        () => {},
        true
      );
    }
  } catch {
    // ignore
  }
}

function offsetLatLng(position: LatLng, heading: number, distanceMeters: number): LatLng {
  const headingRad = (heading * Math.PI) / 180;
  const northOffset = Math.cos(headingRad) * (distanceMeters / 111320);
  const eastOffset =
    Math.sin(headingRad) *
    (distanceMeters / (111320 * Math.max(Math.cos((position.lat * Math.PI) / 180), 0.2)));

  return {
    lat: position.lat + northOffset,
    lng: position.lng + eastOffset,
  };
}

const SATELLITE_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'esri-imagery': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 19,
      attribution: '© Esri, Maxar, Earthstar Geographics',
    },
    'esri-roads': {
      type: 'raster',
      tiles: [
        'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 19,
    },
    'esri-labels': {
      type: 'raster',
      tiles: [
        'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 19,
    },
  },
  layers: [
    {
      id: 'esri-imagery-layer',
      type: 'raster',
      source: 'esri-imagery',
    },
    {
      id: 'esri-roads-layer',
      type: 'raster',
      source: 'esri-roads',
      paint: { 'raster-opacity': 0.82 },
    },
    {
      id: 'esri-labels-layer',
      type: 'raster',
      source: 'esri-labels',
      paint: { 'raster-opacity': 0.92 },
    },
  ],
};

const STREET_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

function upsertRouteLayer(
  map: MapLibreMap,
  coords: Array<[number, number]>
) {
  const geojson = {
    type: 'Feature' as const,
    properties: {},
    geometry: {
      type: 'LineString' as const,
      coordinates: coords,
    },
  };

  const existing = map.getSource('livelane-route') as
    | maplibregl.GeoJSONSource
    | undefined;
  if (existing) {
    existing.setData(geojson);
    return;
  }

  try {
    map.addSource('livelane-route', {
      type: 'geojson',
      data: geojson,
    });

    map.addLayer({
      id: 'livelane-route-glow',
      type: 'line',
      source: 'livelane-route',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': '#38bdf8',
        'line-width': 16,
        'line-opacity': 0.4,
        'line-blur': 6,
      },
    });

    map.addLayer({
      id: 'livelane-route-casing',
      type: 'line',
      source: 'livelane-route',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': '#0369a1',
        'line-width': 9,
      },
    });

    map.addLayer({
      id: 'livelane-route-core',
      type: 'line',
      source: 'livelane-route',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': '#38bdf8',
        'line-width': 5,
      },
    });
  } catch {
    // ignore while style is loading
  }
}

interface SatelliteMapPaneProps {
  currentLatLng: LatLng;
  heading: number;
  route: RouteOption | null;
  path: LatLng[];
  reports: RoadReport[];
  nearbyDrivers: NearbyDriver[];
  showNearbyDrivers: boolean;
  mapLayer: MapLayerType;
  mode: 'home' | 'navigate';
  onToggleMapLayer: () => void;
  onToggleNearbyDrivers: () => void;
  onRecenterGps?: () => void;
  className?: string;
}

export const SatelliteMapPane: React.FC<SatelliteMapPaneProps> = ({
  currentLatLng,
  heading,
  route,
  path,
  reports,
  nearbyDrivers,
  showNearbyDrivers,
  mapLayer,
  mode,
  onToggleMapLayer,
  onToggleNearbyDrivers,
  onRecenterGps,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const meMarkerRef = useRef<Marker | null>(null);
  const staticMarkersRef = useRef<Marker[]>([]);
  const driverMarkersRef = useRef<Map<string, Marker>>(new Map());
  const styleReadyRef = useRef(false);
  const activeLayerRef = useRef<MapLayerType>(mapLayer);
  const lastRouteIdRef = useRef<string | null>(null);

  const [ready, setReady] = useState(false);
  const [followMe, setFollowMe] = useState(true);
  const [selectedDriver, setSelectedDriver] = useState<NearbyDriver | null>(null);
  const [waveSentFor, setWaveSentFor] = useState<string | null>(null);

  const routeCoords = useMemo<Array<[number, number]>>(() => {
    const src = path.length > 1 ? path : route?.waypoints || [];
    return src.map((p) => [p.lng, p.lat]);
  }, [path, route]);

  // Navigation uses a forward, driver-perspective camera. Home keeps a top-down preview.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;
    ensureRtlPlugin();

    activeLayerRef.current = mapLayer;
    const initialStyle =
      mapLayer === 'satellite' ? SATELLITE_STYLE : STREET_STYLE_URL;

    const navigationCenter =
      mode === 'navigate'
        ? offsetLatLng(currentLatLng, heading, 120)
        : currentLatLng;

    const map = new maplibregl.Map({
      container,
      style: initialStyle,
      center: [navigationCenter.lng, navigationCenter.lat],
      zoom: mode === 'navigate' ? 17.2 : 15,
      pitch: mode === 'navigate' ? 64 : 0,
      bearing: mode === 'navigate' ? heading : 0,
      maxPitch: 85,
      attributionControl: false,
    });

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: true, visualizePitch: false }),
      'bottom-left'
    );
    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      'bottom-left'
    );

    const onLoaded = () => {
      styleReadyRef.current = true;
      if (routeCoords.length > 1) {
        upsertRouteLayer(map, routeCoords);
      }
      setReady(true);
      map.resize();
    };

    map.on('load', onLoaded);
    map.on('style.load', () => {
      styleReadyRef.current = true;
      if (routeCoords.length > 1) {
        upsertRouteLayer(map, routeCoords);
      }
      setReady(true);
    });

    map.on('dragstart', () => setFollowMe(false));

    mapRef.current = map;

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(container);

    const fallbackTimer = window.setTimeout(() => {
      setReady(true);
      map.resize();
    }, 5000);

    return () => {
      window.clearTimeout(fallbackTimer);
      ro.disconnect();
      staticMarkersRef.current.forEach((m) => m.remove());
      staticMarkersRef.current = [];
      driverMarkersRef.current.forEach((m) => m.remove());
      driverMarkersRef.current.clear();
      meMarkerRef.current?.remove();
      meMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
      styleReadyRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch between Satellite and Street layer cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeLayerRef.current === mapLayer) return;

    activeLayerRef.current = mapLayer;
    styleReadyRef.current = false;
    map.setStyle(mapLayer === 'satellite' ? SATELLITE_STYLE : STREET_STYLE_URL);
    map.once('style.load', () => {
      styleReadyRef.current = true;
      if (routeCoords.length > 1) {
        upsertRouteLayer(map, routeCoords);
      }
    });
  }, [mapLayer, routeCoords]);

  // Update route polyline and fit bounds on Home preview when a new route is picked
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;

    if (routeCoords.length > 1) {
      upsertRouteLayer(map, routeCoords);
    }

    if (mode === 'home' && route && routeCoords.length > 1 && lastRouteIdRef.current !== route.id) {
      lastRouteIdRef.current = route.id;
      const bounds = routeCoords.reduce(
        (b, c) => b.extend(c),
        new maplibregl.LngLatBounds(routeCoords[0], routeCoords[0])
      );
      map.fitBounds(bounds, {
        padding: { top: 64, bottom: 64, left: 48, right: 48 },
        maxZoom: 15.5,
        duration: 650,
      });
      setFollowMe(false);
    }
  }, [routeCoords, route, mode]);

  // Destination & community report pins
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    staticMarkersRef.current.forEach((m) => m.remove());
    staticMarkersRef.current = [];

    if (route && routeCoords.length > 1) {
      const destEl = document.createElement('div');
      destEl.style.cssText =
        'width:28px;height:28px;border-radius:9999px;background:#f43f5e;border:3px solid #fff;box-shadow:0 4px 14px rgba(244,63,94,0.65);display:flex;align-items:center;justify-content:center;font-size:13px;';
      destEl.textContent = '🏁';
      destEl.title = route.destination;
      staticMarkersRef.current.push(
        new maplibregl.Marker({ element: destEl })
          .setLngLat(routeCoords[routeCoords.length - 1])
          .addTo(map)
      );
    }

    const activeReports = route
      ? reports.filter((r) => r.routeId === route.id)
      : reports;

    activeReports.forEach((rep) => {
      const meta = REPORT_META[rep.type];
      const el = document.createElement('div');
      el.title = `${rep.title} — ${rep.street}`;
      el.style.cssText = `width:32px;height:32px;border-radius:9999px;background:${meta.color};border:2.5px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:center;font-size:15px;`;
      el.textContent = meta.emoji;
      staticMarkersRef.current.push(
        new maplibregl.Marker({ element: el })
          .setLngLat([rep.lng, rep.lat])
          .addTo(map)
      );
    });
  }, [ready, route, routeCoords, reports]);

  // Update "MY CURRENT LOCATION" live marker & follow camera
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    if (!meMarkerRef.current) {
      const el = document.createElement('div');
      el.innerHTML = `
        <div style="position:relative;width:52px;height:52px;display:flex;align-items:center;justify-content:center;">
          <div style="position:absolute;inset:2px;border-radius:9999px;background:rgba(14,165,233,0.28);border:2px solid rgba(56,189,248,0.65);box-shadow:0 0 22px rgba(14,165,233,0.85);"></div>
          <svg width="32" height="32" viewBox="0 0 36 36" style="position:relative;filter:drop-shadow(0 3px 6px rgba(0,0,0,0.65));">
            <path d="M18 3 L31 30 L18 23 L5 30 Z" fill="#0ea5e9" stroke="#ffffff" stroke-width="2.8" stroke-linejoin="round"/>
          </svg>
        </div>
      `;
      meMarkerRef.current = new maplibregl.Marker({
        element: el,
        rotationAlignment: 'map',
      })
        .setLngLat([currentLatLng.lng, currentLatLng.lat])
        .setRotation(heading)
        .addTo(map);
    } else {
      meMarkerRef.current
        .setLngLat([currentLatLng.lng, currentLatLng.lat])
        .setRotation(heading);
    }

    if (followMe) {
      const navigationCenter = offsetLatLng(currentLatLng, heading, 120);
      map.easeTo({
        center:
          mode === 'navigate'
            ? [navigationCenter.lng, navigationCenter.lat]
            : [currentLatLng.lng, currentLatLng.lat],
        bearing: mode === 'navigate' ? heading : 0,
        pitch: mode === 'navigate' ? 64 : 0,
        zoom: mode === 'navigate' ? 17.2 : map.getZoom() < 14 ? 15.2 : map.getZoom(),
        duration: 320,
      });
    }
  }, [currentLatLng.lat, currentLatLng.lng, heading, ready, followMe, mode]);

  // Update other LiveLane users nearby on the road
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    const existingMap = driverMarkersRef.current;

    if (!showNearbyDrivers) {
      existingMap.forEach((m) => m.remove());
      existingMap.clear();
      setSelectedDriver(null);
      return;
    }

    const activeIds = new Set(nearbyDrivers.map((d) => d.id));
    existingMap.forEach((marker, id) => {
      if (!activeIds.has(id)) {
        marker.remove();
        existingMap.delete(id);
      }
    });

    nearbyDrivers.forEach((driver) => {
      const existing = existingMap.get(driver.id);
      if (existing) {
        existing.setLngLat([driver.lng, driver.lat]);
      } else {
        const el = document.createElement('button');
        el.type = 'button';
        el.title = `${driver.name} (${driver.speedKmh} קמ"ש)`;
        el.style.cssText = `
          position:relative;
          width:36px;
          height:36px;
          border-radius:9999px;
          background:${driver.avatarColor};
          border:2.5px solid ${driver.isLivePeer ? '#22c55e' : '#ffffff'};
          box-shadow:0 4px 14px rgba(0,0,0,0.55);
          color:#ffffff;
          font-family:Heebo,sans-serif;
          font-weight:900;
          font-size:13px;
          display:flex;
          align-items:center;
          justify-content:center;
          cursor:pointer;
          padding:0;
        `;
        el.textContent = driver.name.slice(0, 1);

        const dot = document.createElement('span');
        dot.style.cssText = `
          position:absolute;
          bottom:-2px;
          left:-2px;
          width:11px;
          height:11px;
          border-radius:9999px;
          background:${driver.isLivePeer ? '#22c55e' : '#38bdf8'};
          border:2px solid #0f172a;
        `;
        el.appendChild(dot);

        el.addEventListener('click', (e) => {
          e.stopPropagation();
          setSelectedDriver(driver);
        });

        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([driver.lng, driver.lat])
          .addTo(map);
        existingMap.set(driver.id, marker);
      }
    });
  }, [nearbyDrivers, showNearbyDrivers, ready]);

  const handleRecenter = () => {
    setFollowMe(true);
    onRecenterGps?.();
    const navigationCenter =
      mode === 'navigate'
        ? offsetLatLng(currentLatLng, heading, 120)
        : currentLatLng;
    mapRef.current?.easeTo({
      center: [navigationCenter.lng, navigationCenter.lat],
      zoom: mode === 'navigate' ? 17.2 : 15.6,
      bearing: mode === 'navigate' ? heading : 0,
      pitch: mode === 'navigate' ? 64 : 0,
      duration: 450,
    });
  };

  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-[#0b1528] ${className}`}
      style={{ minHeight: mode === 'home' ? '280px' : '100%' }}
    >
      <div
        ref={containerRef}
        className="h-full w-full"
        style={{ width: '100%', height: '100%' }}
      />

      {!ready && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#071226]/85 text-white">
          <Loader2 className="h-7 w-7 animate-spin text-sky-400" />
          <p className="text-xs font-bold">טוען צילום לוויין חי של המיקום שלך...</p>
        </div>
      )}

      {/* Map Floating Controls (Top-Left) */}
      <div
        className={`absolute left-3 z-20 flex flex-col gap-2 ${
          mode === 'navigate' ? 'top-28 sm:top-24' : 'top-3'
        }`}
      >
        <button
          type="button"
          onClick={onToggleMapLayer}
          className="glass-dark flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-extrabold text-white shadow-lg transition hover:bg-slate-800/90"
          title="החלף בין צילום לוויין למפת רחוב"
        >
          {mapLayer === 'satellite' ? (
            <>
              <Satellite className="h-3.5 w-3.5 text-sky-400" />
              {mode === 'navigate' ? 'מבט נהג' : 'לוויין'}
            </>
          ) : (
            <>
              <MapIcon className="h-3.5 w-3.5 text-emerald-400" />
              {mode === 'navigate' ? 'מבט נהג' : 'רחוב'}
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleNearbyDrivers}
          className={`glass-dark flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-extrabold shadow-lg transition ${
            showNearbyDrivers
              ? 'text-emerald-300 ring-1 ring-emerald-400/45'
              : 'text-slate-400'
          }`}
          title="הצג או הסתר נהגים אחרים לידי"
        >
          <Users className="h-3.5 w-3.5" />
          לידי ({nearbyDrivers.length})
        </button>

        <button
          type="button"
          onClick={handleRecenter}
          className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-extrabold shadow-lg transition ${
            followMe
              ? 'glass-dark text-sky-300'
              : 'bg-sky-500 text-white shadow-sky-500/35 hover:bg-sky-400'
          }`}
          title="התמקד במיקום הנוכחי שלי"
        >
          <LocateFixed className="h-3.5 w-3.5" />
          {followMe ? 'מיקום חי' : 'חזור אליי'}
        </button>
      </div>

      {/* Nearby Driver Detail Card */}
      {selectedDriver && (
        <div className="absolute right-3 bottom-3 z-30 w-64 glass-dark rounded-2xl p-3.5 text-white shadow-2xl animate-slide-up">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl text-sm font-black text-white shadow"
                style={{ backgroundColor: selectedDriver.avatarColor }}
              >
                {selectedDriver.name.slice(0, 1)}
              </div>
              <div>
                <div className="text-sm font-extrabold">{selectedDriver.name}</div>
                <div className="text-[10px] text-amber-300 font-bold">
                  {selectedDriver.rank}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDriver(null)}
              className="text-slate-400 hover:text-white"
              aria-label="סגור כרטיס נהג"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between rounded-xl bg-slate-900/75 px-3 py-2 text-[11px]">
            <span>
              מרחק:{' '}
              <strong className="text-sky-300">
                {formatDistanceMeters(
                  haversineKm(currentLatLng, selectedDriver) * 1000
                )}
              </strong>
            </span>
            <span>
              מהירות:{' '}
              <strong className="text-emerald-300">
                {selectedDriver.speedKmh} קמ"ש
              </strong>
            </span>
          </div>

          <div className="mt-1.5 text-[10px] text-slate-300">
            {selectedDriver.isLivePeer
              ? '🟢 מחובר בזמן אמת (טאב/מכשיר חי)'
              : selectedDriver.statusText || 'משתמש פעיל בסביבה'}
          </div>

          <button
            type="button"
            onClick={() => {
              setWaveSentFor(selectedDriver.id);
              setTimeout(() => setWaveSentFor(null), 2000);
            }}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500/90 py-1.5 text-xs font-bold text-white hover:bg-sky-400"
          >
            <Hand className="h-3.5 w-3.5" />
            {waveSentFor === selectedDriver.id ? 'שלחת שלום! 👋' : 'שלח צפצוף / שלום'}
          </button>
        </div>
      )}
    </div>
  );
};
