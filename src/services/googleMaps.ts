declare global {
  interface Window {
    google?: {
      maps: {
        StreetViewPanorama: new (
          container: HTMLElement,
          opts: Record<string, unknown>
        ) => {
          setPosition: (pos: { lat: number; lng: number }) => void;
          setPov: (pov: { heading: number; pitch: number }) => void;
          setPano: (pano: string) => void;
        };
        StreetViewService: new () => {
          getPanorama: (
            request: Record<string, unknown>,
            callback: (
              data: { location?: { pano?: string; latLng?: { lat: () => number; lng: () => number } } } | null,
              status: string
            ) => void
          ) => void;
        };
        Map: new (
          container: HTMLElement,
          opts: Record<string, unknown>
        ) => {
          setCenter: (pos: { lat: number; lng: number }) => void;
        };
        Marker: new (opts: Record<string, unknown>) => {
          setPosition: (pos: { lat: number; lng: number }) => void;
          setMap: (map: unknown) => void;
        };
        Polyline: new (opts: Record<string, unknown>) => {
          setMap: (map: unknown) => void;
        };
        TrafficLayer: new () => {
          setMap: (map: unknown) => void;
        };
      };
    };
  }
}

let loadPromise: Promise<void> | null = null;
let loadedKey = '';

export function loadGoogleMapsApi(apiKey: string): Promise<void> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return Promise.reject(new Error('לא הוגדר מפתח Google Maps API'));
  }

  if (window.google?.maps && loadedKey === cleanKey) {
    return Promise.resolve();
  }

  if (loadPromise && loadedKey === cleanKey) {
    return loadPromise;
  }

  loadedKey = cleanKey;
  loadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector('script[data-livelane-gmaps="true"]');
    if (existing) {
      existing.remove();
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      cleanKey
    )}&language=he&region=IL&libraries=places`;
    script.async = true;
    script.defer = true;
    script.dataset.livelaneGmaps = 'true';

    script.onload = () => {
      if (window.google?.maps) {
        resolve();
      } else {
        reject(new Error('טעינת Google Maps נכשלה'));
      }
    };

    script.onerror = () => {
      loadPromise = null;
      reject(new Error('שגיאה בחיבור ל־Google Maps API — בדוק את המפתח והרשאות הרשת'));
    };

    document.head.appendChild(script);
  });

  return loadPromise;
}
