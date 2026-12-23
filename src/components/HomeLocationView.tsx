import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { loadGoogleMapsApi } from '../services/googleMaps';
import { LatLng } from '../types';

interface HomeLocationViewProps {
  apiKey: string;
  position: LatLng;
  heading: number;
  fallback: React.ReactNode;
}

export const HomeLocationView: React.FC<HomeLocationViewProps> = ({
  apiKey,
  position,
  heading,
  fallback,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>(
    apiKey.trim() ? 'loading' : 'fallback'
  );

  useEffect(() => {
    if (!apiKey.trim()) {
      setStatus('fallback');
      return;
    }

    let cancelled = false;
    setStatus('loading');

    loadGoogleMapsApi(apiKey)
      .then(() => {
        if (cancelled || !containerRef.current || !window.google?.maps) return;
        const gmaps = window.google.maps;
        const panorama = new gmaps.StreetViewPanorama(containerRef.current, {
          position: { lat: position.lat, lng: position.lng },
          pov: { heading, pitch: 3 },
          zoom: 0,
          addressControl: false,
          linksControl: false,
          panControl: false,
          fullscreenControl: false,
          motionTracking: false,
        });
        const service = new gmaps.StreetViewService();
        service.getPanorama(
          {
            location: { lat: position.lat, lng: position.lng },
            radius: 150,
            source: 'outdoor',
          },
          (data: { location?: { pano?: string } } | null, svStatus: string) => {
            if (cancelled) return;
            if (svStatus === 'OK' && data?.location?.pano) {
              panorama.setPano(data.location.pano);
              setStatus('ready');
            } else {
              setStatus('fallback');
            }
          }
        );
      })
      .catch(() => {
        if (!cancelled) setStatus('fallback');
      });

    return () => {
      cancelled = true;
    };
  }, [apiKey, position.lat, position.lng, heading]);

  if (status === 'fallback') return <>{fallback}</>;

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      {status === 'loading' && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70">
          <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
        </div>
      )}
    </div>
  );
};
