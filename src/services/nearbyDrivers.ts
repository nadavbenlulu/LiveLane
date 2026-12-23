import { useEffect, useRef, useState } from 'react';
import { LatLng, NearbyDriver, UserProfile } from '../types';

const CHANNEL_NAME = 'livelane_live_users_v1';

interface PresencePayload {
  id: string;
  name: string;
  avatarColor: string;
  rank: string;
  lat: number;
  lng: number;
  heading: number;
  speedKmh: number;
  lastSeen: number;
}

const SIM_PEERS = [
  { id: 'sim-noa', name: 'נועה כ.', avatarColor: '#ec4899', rank: 'נווטת בכירה ⭐', dLat: 0.0024, dLng: 0.0018, speed: 58, bearingOffset: 25, status: 'בדרך לעבודה' },
  { id: 'sim-itay', name: 'איתי מ.', avatarColor: '#10b981', rank: 'נהג קהילתי 🧭', dLat: -0.0018, dLng: 0.0027, speed: 72, bearingOffset: 110, status: 'מדווח בזמן אמת' },
  { id: 'sim-omer', name: 'עומר ל.', avatarColor: '#f59e0b', rank: 'שליט הנתיב 🚀', dLat: 0.0011, dLng: -0.0031, speed: 46, bearingOffset: 215, status: 'מחובר ל־LiveLane' },
  { id: 'sim-tamar', name: 'תמר ר.', avatarColor: '#8b5cf6', rank: 'מלך הכביש 👑', dLat: -0.0033, dLng: -0.0014, speed: 84, bearingOffset: 310, status: 'בכביש מהיר' },
];

/**
 * Provides real-time nearby LiveLane users around the driver:
 * 1) Real cross-tab / cross-window sync via BroadcastChannel (open 2 tabs to see each other live!)
 * 2) Lightweight nearby sample peers so the radar immediately demonstrates live presence around you.
 * Structured so swapping BroadcastChannel for Firebase Realtime DB / Supabase Realtime takes one file edit.
 */
export function useNearbyDrivers(
  user: UserProfile | null,
  myPos: LatLng,
  myHeading: number,
  mySpeedKmh: number,
  enabled: boolean
): NearbyDriver[] {
  const [livePeers, setLivePeers] = useState<Record<string, NearbyDriver>>({});
  const [tick, setTick] = useState(0);
  const channelRef = useRef<BroadcastChannel | null>(null);

  // Setup BroadcastChannel for real live peer sync across browser tabs
  useEffect(() => {
    if (!enabled || !user || typeof BroadcastChannel === 'undefined') return;

    const ch = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = ch;

    ch.onmessage = (event: MessageEvent<PresencePayload>) => {
      const msg = event.data;
      if (!msg || !msg.id || msg.id === user.id) return;
      setLivePeers((prev) => ({
        ...prev,
        [msg.id]: {
          id: msg.id,
          name: msg.name,
          avatarColor: msg.avatarColor,
          rank: msg.rank,
          lat: msg.lat,
          lng: msg.lng,
          heading: msg.heading,
          speedKmh: msg.speedKmh,
          isLivePeer: true,
          lastSeen: Date.now(),
          statusText: 'משתמש מחובר בזמן אמת',
        },
      }));
    };

    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, [enabled, user]);

  // Broadcast my live position periodically & prune stale peers
  useEffect(() => {
    if (!enabled || !user) return;

    const broadcast = () => {
      const payload: PresencePayload = {
        id: user.id,
        name: user.name,
        avatarColor: user.avatarColor,
        rank: user.rank,
        lat: myPos.lat,
        lng: myPos.lng,
        heading: myHeading,
        speedKmh: mySpeedKmh,
        lastSeen: Date.now(),
      };
      try {
        channelRef.current?.postMessage(payload);
      } catch {
        // ignore closed channel
      }

      // Prune peers silent > 15s
      const cutoff = Date.now() - 15000;
      setLivePeers((prev) => {
        let changed = false;
        const next: Record<string, NearbyDriver> = {};
        Object.entries(prev).forEach(([k, v]) => {
          if (v.lastSeen >= cutoff) next[k] = v;
          else changed = true;
        });
        return changed ? next : prev;
      });
    };

    broadcast();
    const id = window.setInterval(() => {
      broadcast();
      setTick((t) => t + 1);
    }, 1800);

    return () => window.clearInterval(id);
  }, [enabled, user, myPos.lat, myPos.lng, myHeading, mySpeedKmh]);

  if (!enabled) return [];

  const phase = tick * 0.09;
  const simulatedDrivers: NearbyDriver[] = SIM_PEERS.map((p, idx) => {
    const angle = phase + idx * 1.4;
    const lat = myPos.lat + p.dLat + Math.sin(angle) * 0.0011;
    const lng = myPos.lng + p.dLng + Math.cos(angle) * 0.0014;
    const heading = (p.bearingOffset + Math.sin(angle) * 28 + 360) % 360;
    return {
      id: p.id,
      name: p.name,
      avatarColor: p.avatarColor,
      rank: p.rank,
      lat,
      lng,
      heading,
      speedKmh: Math.max(0, Math.round(p.speed + Math.sin(angle * 1.5) * 9)),
      isLivePeer: false,
      lastSeen: Date.now(),
      statusText: p.status,
    };
  });

  return [...Object.values(livePeers), ...simulatedDrivers];
}
