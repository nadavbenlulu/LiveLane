export type ViewMode = 'satellite' | 'streetview' | 'split';
export type MapLayerType = 'satellite' | 'street';
export type ThemeMode = 'dark' | 'light' | 'auto';
export type RoutePreference = 'fastest' | 'shortest' | 'scenic';

export interface LatLng {
  lat: number;
  lng: number;
}

export type TurnType =
  | 'straight'
  | 'right'
  | 'left'
  | 'slight-right'
  | 'slight-left'
  | 'exit'
  | 'arrive';

export interface RouteWaypoint {
  lat: number;
  lng: number;
  street: string;
  city: string;
  landmark?: string;
  speedLimit: number;
  instruction?: string;
  turn: TurnType;
  scenery: 'city' | 'highway' | 'coastal' | 'suburb';
  lanes: number;
  traffic: 'clear' | 'moderate' | 'heavy';
}

export interface RouteOption {
  id: string;
  name: string;
  origin: string;
  destination: string;
  tag: RoutePreference;
  distanceKm: number;
  durationMin: number;
  trafficLevel: 'clear' | 'moderate' | 'heavy';
  tollRoad: boolean;
  summary: string;
  waypoints: RouteWaypoint[];
  geometry?: LatLng[];
}

export interface SearchPlaceResult {
  id: string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  type?: string;
}

export interface NearbyDriver {
  id: string;
  name: string;
  avatarColor: string;
  lat: number;
  lng: number;
  heading: number;
  speedKmh: number;
  rank: string;
  isLivePeer: boolean; // true = real user in another tab/session
  lastSeen: number;
  statusText?: string;
}

export type ReportType = 'police' | 'traffic' | 'accident' | 'hazard' | 'roadwork';

export interface RoadReport {
  id: string;
  type: ReportType;
  title: string;
  description: string;
  routeId: string;
  progress: number; // 0..1 along route
  lat: number;
  lng: number;
  street: string;
  authorName: string;
  createdAt: number;
  confirmations: number;
  dismissals: number;
}

export interface SavedPlace {
  id: string;
  label: string;
  category: 'home' | 'work' | 'favorite';
  address: string;
  lat?: number;
  lng?: number;
  routeId: string;
}

export interface TripRecord {
  id: string;
  origin: string;
  destination: string;
  distanceKm: number;
  durationMin: number;
  completedAt: number;
  pointsEarned: number;
}

export interface UserPreferences {
  theme: ThemeMode;
  voiceEnabled: boolean;
  avoidTolls: boolean;
  defaultViewMode: ViewMode;
  mapLayer: MapLayerType;
  showNearbyDrivers: boolean;
  useRealGps: boolean;
  simulationSpeed: number;
  googleMapsApiKey: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  isGuest: boolean;
  points: number;
  reportsCount: number;
  totalKm: number;
  rank: string;
  joinedAt: number;
  savedPlaces: SavedPlace[];
  tripHistory: TripRecord[];
  preferences: UserPreferences;
}

export type AppScreen = 'auth' | 'home' | 'navigate';
