import React, { useEffect, useRef, useState } from 'react';
import { Loader2, AlertTriangle } from 'lucide-react';
import { loadGoogleMapsApi } from '../services/googleMaps';
import { computeBearing, RoutePosition } from '../services/geo';

interface GoogleStreetViewPaneProps {
  apiKey: string;
  position: RoutePosition;
  onSwitchToLive3D: () => void;
}

export const GoogleStreetViewPane: React.FC<GoogleStreetViewPaneProps> = ({
  apiKey,
  position,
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
    const bearingToNext = computeBearing(
      { lat: position.lat, lng: position.lng },
      { lat: position.nextWaypoint.lat, lng: position.nextWaypoint.lng }
    );
    const relativeBearing = ((bearingToNext - position.heading + 540) % 360) - 180;
    const turn = position.nextWaypoint.turn;
    const isLeftTurn = turn === 'left' || turn === 'slight-left';
    const isRightTurn = turn === 'right' || turn === 'slight-right';
    const projectedOffset = Math.max(-25, Math.min(25, relativeBearing * 0.32));
    const maneuverPath = isLeftTurn
      ? `M${50 + projectedOffset} 96 C${38 + projectedOffset} 78 ${24 + projectedOffset} 58 ${14 + projectedOffset} 38`
      : isRightTurn
        ? `M${50 + projectedOffset} 96 C${62 + projectedOffset} 78 ${76 + projectedOffset} 58 ${86 + projectedOffset} 38`
        : `M${50 + projectedOffset} 96 C${50 + projectedOffset} 74 ${50 + projectedOffset * 0.35} 48 ${50 + projectedOffset * 0.12} 28`;
    const arrowPath = isLeftTurn
      ? 'M18 43 L8 33 L18 23'
      : isRightTurn
        ? 'M82 43 L92 33 L82 23'
        : 'M50 47 L50 20 M50 20 L42 31 M50 20 L58 31';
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
            <div className="pointer-events-none absolute inset-x-0 bottom-24 top-20">
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="h-full w-full"
                aria-hidden="true"
              >
                <path
                  d={maneuverPath}
                  fill="none"
                  stroke="rgba(255,255,255,0.92)"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  opacity="0.72"
                />
                <path
                  d={maneuverPath}
                  fill="none"
                  stroke="#55efc4"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeDasharray="1.8 3.2"
                  opacity="0.98"
                />
                <path
                  d={arrowPath}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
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
          <p className="text-sm font-semibold">טוען צילום רחוב חי מ־Google Maps...</p>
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
