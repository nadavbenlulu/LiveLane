import React, { useEffect, useRef, useState } from 'react';
import { KeyRound, Loader2, AlertTriangle, Eye, ArrowRight, ExternalLink } from 'lucide-react';
import { loadGoogleMapsApi } from '../services/googleMaps';
import { RoutePosition } from '../services/geo';

interface GoogleStreetViewPaneProps {
  apiKey: string;
  position: RoutePosition;
  onOpenSettings: () => void;
  onSwitchToLive3D: () => void;
}

export const GoogleStreetViewPane: React.FC<GoogleStreetViewPaneProps> = ({
  apiKey,
  position,
  onOpenSettings,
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

  const [status, setStatus] = useState<'no-key' | 'loading' | 'ready' | 'error'>(
    apiKey.trim() ? 'loading' : 'no-key'
  );
  const [errorMsg, setErrorMsg] = useState('');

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
    const gmapsStreetViewUrl = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${position.lat},${position.lng}&heading=${Math.round(position.heading)}`;
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#071226] via-[#0e1f3e] to-[#08152d] px-6 text-center text-white">
        <div className="max-w-md glass-dark rounded-3xl p-6 shadow-2xl">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40">
            <Eye className="h-7 w-7" />
          </div>
          <h3 className="text-xl font-extrabold">Google Street View (צילומי מצלמה)</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            לשונית זו מציגה <strong>צילומי רחוב 360° ממצלמות Google</strong> — וגוגל מחייבת מפתח API כדי להטמיע אותם בתוך אפליקציה.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-emerald-300">
            לראות את צילום הלוויין האמיתי של המיקום שלך ונהגים סמוכים <strong>מיד ובחינם</strong> — עבור ללשונית <strong>"לוויין חי"</strong> למעלה!
          </p>
          <p className="mt-2 text-[11px] text-slate-400">
            מיקום נוכחי במסלול: {position.lat.toFixed(4)}, {position.lng.toFixed(4)} ({position.currentWaypoint.street})
          </p>
          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onSwitchToLive3D}
              className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-sky-400 to-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-sky-500/25 transition hover:brightness-110"
            >
              <ArrowRight className="h-4 w-4" />
              מעבר לתצוגת הלוויין החיה (חינם)
            </button>
            <a
              href={gmapsStreetViewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-4 py-2.5 text-sm font-bold text-emerald-200 transition hover:bg-emerald-500/30"
            >
              <ExternalLink className="h-4 w-4" />
              פתח נקודה זו ב־Google Street View (חינם)
            </a>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800/80 px-4 py-2 text-xs font-bold text-slate-200 transition hover:bg-slate-700"
            >
              <KeyRound className="h-3.5 w-3.5" />
              יש לי מפתח API של Google Maps
            </button>
          </div>
        </div>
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
              onClick={onOpenSettings}
              className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-white"
            >
              עדכן מפתח
            </button>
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
