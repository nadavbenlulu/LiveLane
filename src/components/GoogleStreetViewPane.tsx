import React, { useEffect, useRef, useState } from 'react';
import { Loader2, AlertTriangle } from 'lucide-react';
import { loadGoogleMapsApi } from '../services/googleMaps';
import { RoutePosition } from '../services/geo';

interface GoogleStreetViewPaneProps {
  apiKey: string;
  position: RoutePosition;
  routeGeometry: Array<{ lat: number; lng: number }>;
  onSwitchToLive3D: () => void;
}

export const GoogleStreetViewPane: React.FC<GoogleStreetViewPaneProps> = ({
  apiKey,
  position,
  routeGeometry,
  onSwitchToLive3D,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const panoRef = useRef<{
    setPosition: (pos: { lat: number; lng: number }) => void;
    setPov: (pov: { heading: number; pitch: number }) => void;
    setPano: (pano: string) => void;
  } | null>(null);
  const serviceRef = useRef<{
    getPanorama: (
      request: Record<string, unknown>,
      callback: (
        data: { location?: { pano?: string } } | null,
        status: string
      ) => void
    ) => void;
  } | null>(null);
  const lastQueryPosRef = useRef<{ lat: number; lng: number } | null>(null);
  const panoramaRequestRef = useRef(0);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  const [status, setStatus] = useState<'no-key' | 'loading' | 'ready' | 'error'>(
    apiKey.trim() ? 'loading' : 'no-key'
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [cameraState, setCameraState] = useState<
    'requesting' | 'ready' | 'denied' | 'unsupported' | 'idle'
  >(apiKey.trim() ? 'idle' : 'requesting');
  const [cameraError, setCameraError] = useState('');
  const [cameraRetry, setCameraRetry] = useState(0);

  // Device camera provides a genuinely live forward view. Street View imagery
  // itself is captured panoramas and cannot provide a live camera stream.
  useEffect(() => {
    if (apiKey.trim()) {
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
      return;
    }

    let cancelled = false;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('unsupported');
      setCameraError('הדפדפן או המכשיר לא תומכים בהפעלת מצלמה.');
      return;
    }

    setCameraState('requesting');
    setCameraError('');
    navigator.mediaDevices
      .getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          void cameraVideoRef.current.play().catch(() => undefined);
        }
        setCameraState('ready');
      })
      .catch((error: DOMException) => {
        if (cancelled) return;
        setCameraState('denied');
        setCameraError(
          error.name === 'NotAllowedError'
            ? 'הרשאת המצלמה נדחתה. אפשרו Camera בהגדרות הדפדפן ואז נסו שוב.'
            : error.message || 'לא הצלחנו להפעיל את המצלמה.'
        );
      });

    return () => {
      cancelled = true;
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    };
  }, [apiKey, cameraRetry]);

  useEffect(() => {
    if (cameraState !== 'ready' || !cameraVideoRef.current || !cameraStreamRef.current) return;
    cameraVideoRef.current.srcObject = cameraStreamRef.current;
    void cameraVideoRef.current.play().catch(() => undefined);
  }, [cameraState]);

  // Load Google Maps API when key changes
  useEffect(() => {
    const cleanKey = apiKey.trim();
    if (!cleanKey) {
      setStatus('no-key');
      panoRef.current = null;
      return;
    }

    let cancelled = false;
    setStatus('loading');
    setErrorMsg('');

    loadGoogleMapsApi(cleanKey)
      .then(() => {
        if (cancelled || !containerRef.current || !window.google?.maps) return;

        const gmaps = window.google.maps;
        panoRef.current = new gmaps.StreetViewPanorama(containerRef.current, {
          position: { lat: position.lat, lng: position.lng },
          pov: { heading: position.heading, pitch: 2 },
          zoom: 0,
          addressControl: false,
          showRoadLabels: true,
          linksControl: true,
          panControl: true,
          fullscreenControl: false,
          motionTracking: false,
        });
        serviceRef.current = new gmaps.StreetViewService();
        lastQueryPosRef.current = { lat: position.lat, lng: position.lng };
        setStatus('ready');
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setStatus('error');
        setErrorMsg(err.message || 'שגיאה בטעינת Google Street View');
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  // Update Street View for every GPS/sample movement. Google imagery is captured
  // panoramas, not a live camera stream, so the nearest available pano is selected.
  useEffect(() => {
    if (status !== 'ready' || !panoRef.current) return;

    panoRef.current.setPov({ heading: position.heading, pitch: 2 });

    const requestId = ++panoramaRequestRef.current;
    const currentPosition = { lat: position.lat, lng: position.lng };
    lastQueryPosRef.current = currentPosition;

    if (serviceRef.current) {
      serviceRef.current.getPanorama(
        {
          location: currentPosition,
          radius: 120,
          source: 'outdoor',
        },
        (data, svStatus) => {
          if (requestId !== panoramaRequestRef.current || !panoRef.current) return;
          if (svStatus === 'OK' && data?.location?.pano) {
            panoRef.current.setPano(data.location.pano);
            return;
          }
          panoRef.current.setPosition(currentPosition);
        }
      );
    } else {
      panoRef.current.setPosition(currentPosition);
    }
  }, [position.lat, position.lng, position.heading, status]);

  if (status === 'no-key') {
    const toRad = (degrees: number) => (degrees * Math.PI) / 180;
    const toDeg = (radians: number) => (radians * 180) / Math.PI;
    const bearingFrom = (fromLat: number, fromLng: number, toLat: number, toLng: number) => {
      const lat1 = toRad(fromLat);
      const lat2 = toRad(toLat);
      const deltaLng = toRad(toLng - fromLng);
      const y = Math.sin(deltaLng) * Math.cos(lat2);
      const x =
        Math.cos(lat1) * Math.sin(lat2) -
        Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLng);
      return (toDeg(Math.atan2(y, x)) + 360) % 360;
    };
    const haversineMeters = (lat1: number, lng1: number, lat2: number, lng2: number) => {
      const earthRadius = 6371000;
      const dLat = toRad(lat2 - lat1);
      const dLng = toRad(lng2 - lng1);
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
      return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };
    const projectedPoints = routeGeometry
      .map((point) => {
        const distance = haversineMeters(position.lat, position.lng, point.lat, point.lng);
        const bearing = bearingFrom(position.lat, position.lng, point.lat, point.lng);
        const relative = ((bearing - position.heading + 540) % 360) - 180;
        if (distance > 1200 || Math.abs(relative) > 90) return null;
        const screenX = 50 + Math.tanh(relative / 24) * 38;
        const screenY = 96 - Math.min(distance / 1200, 1) * 78;
        return { x: screenX, y: screenY };
      })
      .filter((point): point is { x: number; y: number } => point !== null);
    const projectedRoute = projectedPoints
      .map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
      .join(' ');
    const nearestProjectedPoint = [...projectedPoints]
      .sort((a, b) => b.y - a.y)[0];
    const routeScreenOffset = nearestProjectedPoint
      ? Math.max(-24, Math.min(24, nearestProjectedPoint.x - 50))
      : 0;
    const turnOffset =
      position.nextWaypoint.turn === 'left' || position.nextWaypoint.turn === 'slight-left'
        ? -10
        : position.nextWaypoint.turn === 'right' || position.nextWaypoint.turn === 'slight-right'
          ? 10
          : 0;
    const routeVisualOffset = Math.max(-28, Math.min(28, routeScreenOffset + turnOffset));
    return (
      <div className="relative h-full w-full overflow-hidden bg-black text-white">
        <video
          ref={cameraVideoRef}
          autoPlay
          muted
          playsInline
          className={`h-full w-full object-cover ${cameraState === 'ready' ? 'opacity-100' : 'opacity-0'}`}
        />

        {cameraState === 'ready' && (
          <>
            {projectedRoute && (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-hidden="true"
              >
                <g transform={`translate(${routeVisualOffset} 0)`}>
                  <polygon
                    points="49,96 51,96 54,63 52,63"
                    fill="#fbbf24"
                    opacity="0.18"
                  />
                  <polygon
                    points="50,96 50.7,96 51.8,63 51.3,63"
                    fill="#fff7cc"
                    opacity="0.72"
                  />
                  <path
                    d="M50 70 L46 78 L50 76 L54 78 Z"
                    fill="#ffffff"
                    opacity="0.92"
                  />
                  <path
                    d="M50 56 L44.5 66 L50 63 L55.5 66 Z"
                    fill="#fbbf24"
                    opacity="0.92"
                  />
                  <path
                    d="M50 43 L46 50 L50 48 L54 50 Z"
                    fill="#ffffff"
                    opacity="0.68"
                  />
                </g>
              </svg>
            )}
            <div className="absolute left-1/2 top-5 z-20 min-w-52 -translate-x-1/2 rounded-3xl border border-white/25 bg-slate-950/85 px-4 py-3 text-center shadow-2xl backdrop-blur-md">
              <div className="text-4xl leading-none" aria-hidden="true">
                {position.nextWaypoint.turn === 'left' ||
                position.nextWaypoint.turn === 'slight-left'
                  ? '↰'
                  : position.nextWaypoint.turn === 'right' ||
                      position.nextWaypoint.turn === 'slight-right'
                    ? '↱'
                    : position.nextWaypoint.turn === 'arrive'
                      ? '◆'
                      : '↑'}
              </div>
              <div className="mt-1 text-lg font-black">
                {position.distanceToNextTurnMeters < 1000
                  ? `${Math.round(position.distanceToNextTurnMeters)} מ׳`
                  : `${(position.distanceToNextTurnMeters / 1000).toFixed(1)} ק״מ`}
              </div>
              <div className="mt-0.5 max-w-64 truncate text-xs text-slate-200">
                {position.nextWaypoint.instruction || position.currentWaypoint.street}
              </div>
            </div>
          </>
        )}

        {cameraState !== 'ready' && (
          <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#071226] via-[#0e1f3e] to-[#08152d] px-6 text-center">
            <div className="max-w-md rounded-3xl border border-white/10 bg-slate-950/75 p-6 shadow-2xl backdrop-blur-xl">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40">
                {cameraState === 'requesting' && <Loader2 className="h-7 w-7 animate-spin" />}
              </div>
              <h3 className="text-xl font-extrabold">
                {cameraState === 'requesting' ? 'מפעיל מצלמה חיה...' : 'תצוגת המצלמה לא זמינה'}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {cameraState === 'requesting'
                  ? 'אשרו Camera בדפדפן כדי לראות תמונה אמיתית ממול הנהג.'
                  : cameraError || 'לא הצלחנו להפעיל את המצלמה האחורית.'}
              </p>
              <div className="mt-5 flex flex-col gap-2.5">
                {cameraState !== 'requesting' && (
                  <button
                    type="button"
                    onClick={() => setCameraRetry((retry) => retry + 1)}
                    className="rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-bold"
                  >
                    נסה להפעיל מצלמה שוב
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-slate-950">
      <div ref={containerRef} className="h-full w-full" />
      {status === 'loading' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#071226]/90 text-white">
          <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
          <p className="text-sm font-semibold">טוען צילום אמיתי של המיקום הנוכחי מ־Google Maps...</p>
        </div>
      )}
      {status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#071226]/95 px-6 text-center text-white">
          <AlertTriangle className="mb-3 h-10 w-10 text-amber-400" />
          <h3 className="text-lg font-bold">לא הצלחנו להתחבר ל־Street View</h3>
          <p className="mt-1.5 max-w-sm text-xs text-slate-300">{errorMsg}</p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={onSwitchToLive3D}
              className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-bold text-white"
            >
              חזור ללוויין חי
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
