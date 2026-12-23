import { INITIAL_REPORTS } from '../data/routes';
import { RoadReport, UserPreferences, UserProfile } from '../types';

const USER_KEY = 'livelane_user_v1';
const REPORTS_KEY = 'livelane_reports_v1';

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'dark',
  voiceEnabled: true,
  avoidTolls: false,
  defaultViewMode: 'satellite',
  mapLayer: 'satellite',
  showNearbyDrivers: true,
  useRealGps: true,
  simulationSpeed: 2,
  googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '',
};

export function computeDriverRank(points: number): string {
  if (points >= 1000) return 'מלך הכביש 👑';
  if (points >= 500) return 'נווט בכיר ⭐';
  if (points >= 250) return 'שליט הנתיב 🚀';
  if (points >= 100) return 'נהג קהילתי 🧭';
  return 'נהג חדש 🚗';
}

export function createUserProfile(
  name: string,
  email: string,
  isGuest = false
): UserProfile {
  const palette = ['#0ea5e9', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899'];
  const avatarColor = palette[Math.floor(Math.random() * palette.length)];

  return {
    id: `user-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: name.trim() || 'נהג אורח',
    email: email.trim() || 'guest@livelane.app',
    avatarColor,
    isGuest,
    points: isGuest ? 40 : 120,
    reportsCount: isGuest ? 0 : 2,
    totalKm: isGuest ? 0 : 84,
    rank: computeDriverRank(isGuest ? 40 : 120),
    joinedAt: Date.now(),
    savedPlaces: [
      {
        id: 'place-azrieli',
        label: 'עזריאלי ת"א',
        category: 'work',
        address: 'מגדלי עזריאלי, תל אביב',
        lat: 32.0744,
        lng: 34.7918,
        routeId: 'jlm-tlv-r1',
      },
      {
        id: 'place-jlm',
        label: 'ירושלים',
        category: 'home',
        address: 'שדרות בן־גוריון, ירושלים',
        lat: 31.7857,
        lng: 35.2007,
        routeId: 'jlm-tlv-r1',
      },
      {
        id: 'place-port',
        label: 'נמל תל אביב',
        category: 'favorite',
        address: 'נמל תל אביב',
        lat: 32.0972,
        lng: 34.7732,
        routeId: 'tlv-city-tour',
      },
    ],
    tripHistory: isGuest
      ? []
      : [
          {
            id: 'trip-seed-1',
            origin: 'ירושלים — מרכז העיר',
            destination: 'תל אביב — מגדלי עזריאלי',
            distanceKm: 64,
            durationMin: 48,
            completedAt: Date.now() - 1000 * 60 * 60 * 26,
            pointsEarned: 55,
          },
        ],
    preferences: { ...DEFAULT_PREFERENCES },
  };
}

export function loadUser(): UserProfile | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;

    // Migrate old view modes ('live3d' / 'map3d') to the new 'satellite' default
    const rawMode = parsed.preferences?.defaultViewMode as string | undefined;
    const normalizedMode =
      rawMode === 'streetview' || rawMode === 'split' || rawMode === 'satellite'
        ? rawMode
        : 'satellite';

    return {
      ...parsed,
      preferences: {
        ...DEFAULT_PREFERENCES,
        ...parsed.preferences,
        defaultViewMode: normalizedMode,
        mapLayer: parsed.preferences?.mapLayer || 'satellite',
        showNearbyDrivers: parsed.preferences?.showNearbyDrivers ?? true,
        googleMapsApiKey:
          parsed.preferences?.googleMapsApiKey ||
          import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
          '',
      },
    };
  } catch {
    return null;
  }
}

export function saveUser(user: UserProfile | null): void {
  try {
    if (!user) {
      localStorage.removeItem(USER_KEY);
    } else {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function loadReports(): RoadReport[] {
  try {
    const raw = localStorage.getItem(REPORTS_KEY);
    if (!raw) return INITIAL_REPORTS;
    const parsed = JSON.parse(raw) as RoadReport[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_REPORTS;
  } catch {
    return INITIAL_REPORTS;
  }
}

export function saveReports(reports: RoadReport[]): void {
  try {
    localStorage.setItem(REPORTS_KEY, JSON.stringify(reports));
  } catch {
    // ignore storage quota errors
  }
}
