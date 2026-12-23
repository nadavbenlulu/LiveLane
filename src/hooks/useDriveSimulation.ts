import { useEffect, useRef, useState } from 'react';
import { LatLng } from '../types';

interface UseDriveSimulationOptions {
  active: boolean;
  playing: boolean;
  speedMultiplier: number;
  useRealGps: boolean;
  onArrive?: () => void;
}

export function useDriveSimulation({
  active,
  playing,
  speedMultiplier,
  useRealGps,
  onArrive,
}: UseDriveSimulationOptions) {
  const [progress, setProgress] = useState(0);
  const [gpsPosition, setGpsPosition] = useState<LatLng | null>(null);
  const [gpsHeading, setGpsHeading] = useState<number | null>(null);
  const [gpsSpeedKmh, setGpsSpeedKmh] = useState<number | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const arrivedRef = useRef(false);

  // Reset when entering navigation
  useEffect(() => {
    if (active) {
      arrivedRef.current = false;
    }
  }, [active]);

  // Simulated drive loop
  useEffect(() => {
    if (!active || !playing || useRealGps) return;

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      setProgress((prev) => {
        if (prev >= 1) return 1;
        // Full route demo takes ~90s at 1x speed
        const delta = (dtSec / 90) * speedMultiplier;
        const next = Math.min(1, prev + delta);
        if (next >= 1 && !arrivedRef.current) {
          arrivedRef.current = true;
          onArrive?.();
        }
        return next;
      });

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [active, playing, speedMultiplier, useRealGps, onArrive]);

  // Real GPS watcher when toggled on
  useEffect(() => {
    if (!active || !useRealGps) {
      setGpsError(null);
      return;
    }

    if (!('geolocation' in navigator)) {
      setGpsError('הדפדפן לא תומך ב־GPS');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsError(null);
        setGpsPosition({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        if (typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading)) {
          setGpsHeading(pos.coords.heading);
        }
        if (typeof pos.coords.speed === 'number' && pos.coords.speed >= 0) {
          setGpsSpeedKmh(pos.coords.speed * 3.6);
        }
      },
      (err) => {
        setGpsError(err.message || 'לא התקבלה הרשאת מיקום');
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1000,
        timeout: 10000,
      }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [active, useRealGps]);

  const resetProgress = () => {
    arrivedRef.current = false;
    setProgress(0);
  };

  return {
    progress,
    setProgress,
    resetProgress,
    gpsPosition,
    gpsHeading,
    gpsSpeedKmh,
    gpsError,
  };
}
