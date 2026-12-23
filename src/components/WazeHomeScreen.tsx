import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Clock3,
  Home,
  LocateFixed,
  Menu,
  Mic,
  Plus,
  Search,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { calculateDynamicRoute, searchPlaces } from '../services/routing';
import {
  LatLng,
  NearbyDriver,
  RoadReport,
  RouteOption,
  SearchPlaceResult,
  UserProfile,
} from '../types';
import { HomeLocationView } from './HomeLocationView';
import { SatelliteMapPane } from './SatelliteMapPane';

interface WazeHomeScreenProps {
  user: UserProfile;
  currentLocation: LatLng;
  currentLocationName: string;
  currentHeading: number;
  gpsStatus: 'locating' | 'live' | 'fallback';
  onRefreshGps: () => void;
  activeRoute: RouteOption | null;
  onSetActiveRoute: (route: RouteOption | null) => void;
  quickRoutes: RouteOption[];
  reports: RoadReport[];
  nearbyDrivers: NearbyDriver[];
  isDark: boolean;
  onStartNavigation: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
  onToggleMapLayer: () => void;
  onToggleNearbyDrivers: () => void;
}

export const WazeHomeScreen: React.FC<WazeHomeScreenProps> = ({
  user,
  currentLocation,
  currentLocationName,
  currentHeading,
  gpsStatus,
  onRefreshGps,
  activeRoute,
  onSetActiveRoute,
  quickRoutes,
  reports,
  nearbyDrivers,
  onStartNavigation,
  onOpenSettings,
  onToggleTheme,
  onToggleMapLayer,
  onToggleNearbyDrivers,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchPlaceResult[]>([]);
  const [, setSearching] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const found = await searchPlaces(q);
      if (!cancelled) {
        setResults(found);
        setSearching(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const chooseDestination = async (lat: number, lng: number, label: string) => {
    setCalculating(true);
    setQuery(label);
    const route = await calculateDynamicRoute(
      currentLocation,
      currentLocationName,
      { lat, lng },
      label
    );
    onSetActiveRoute(route);
    setCalculating(false);
  };

  const fallbackMap = (
    <SatelliteMapPane
      currentLatLng={currentLocation}
      heading={currentHeading}
      route={activeRoute}
      path={activeRoute?.geometry || []}
      reports={reports}
      nearbyDrivers={nearbyDrivers}
      showNearbyDrivers={user.preferences.showNearbyDrivers}
      mapLayer={user.preferences.mapLayer}
      mode="home"
      onToggleMapLayer={onToggleMapLayer}
      onToggleNearbyDrivers={onToggleNearbyDrivers}
      onRecenterGps={onRefreshGps}
    />
  );

  const recentTrips = user.tripHistory.slice(0, 4);
  const placeIcon = (category: string) =>
    category === 'home' ? Home : category === 'work' ? Briefcase : Star;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-slate-950 text-slate-900">
      <div className="absolute inset-0">
        <HomeLocationView
          apiKey={user.preferences.googleMapsApiKey}
          position={currentLocation}
          heading={currentHeading}
          fallback={fallbackMap}
        />
      </div>

      <div className="absolute left-3 top-4 z-30 flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenSettings}
          className="grid h-12 w-12 place-items-center rounded-full border border-slate-300 bg-white/95 shadow-lg"
          aria-label="תפריט"
        >
          <Menu className="h-6 w-6" />
        </button>
        <button
          type="button"
          onClick={onRefreshGps}
          className="flex h-12 items-center gap-2 rounded-full border border-slate-300 bg-white/95 px-3 shadow-lg"
        >
          <LocateFixed className={`h-5 w-5 ${gpsStatus === 'live' ? 'text-emerald-600' : 'text-sky-600'}`} />
          <span className="max-w-32 truncate text-xs font-bold">{currentLocationName}</span>
        </button>
      </div>

      <div className="absolute right-3 top-4 z-30 flex flex-col gap-3">
        <button
          type="button"
          onClick={() => setMuted((value) => !value)}
          className="grid h-12 w-12 place-items-center rounded-full border border-slate-300 bg-white/95 shadow-lg"
          aria-label="קול"
        >
          {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
        <button
          type="button"
          onClick={onToggleTheme}
          className="grid h-12 w-12 place-items-center rounded-full border border-slate-300 bg-white/95 text-lg shadow-lg"
          aria-label="מצב תצוגה"
        >
          ◉
        </button>
      </div>

      <div className="absolute inset-x-0 bottom-0 z-30 rounded-t-[32px] bg-white px-4 pb-5 pt-3 shadow-[0_-12px_45px_rgba(15,23,42,.28)]">
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300" />
        <div className="relative">
          <Search className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="לאן?"
            className="h-14 w-full rounded-2xl border border-slate-200 bg-slate-50 pr-12 pl-14 text-lg font-bold outline-none focus:border-sky-500"
          />
          <button
            type="button"
            className="absolute left-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full"
            aria-label="חיפוש קולי"
          >
            <Mic className="h-5 w-5" />
          </button>
        </div>

        {query.trim().length >= 2 && results.length > 0 && (
          <div className="mt-2 max-h-44 overflow-y-auto rounded-2xl border border-slate-200 bg-white">
            {results.slice(0, 5).map((result) => (
              <button
                key={result.id}
                type="button"
                onClick={() => chooseDestination(result.lat, result.lng, result.name)}
                className="flex w-full items-center gap-3 border-b border-slate-100 px-3 py-3 text-right last:border-0"
              >
                <LocateFixed className="h-4 w-4 text-sky-600" />
                <div className="min-w-0">
                  <div className="truncate font-bold">{result.name}</div>
                  <div className="truncate text-xs text-slate-500">{result.displayName}</div>
                </div>
              </button>
            ))}
          </div>
        )}

        <div className="mt-3 grid grid-cols-3 gap-2">
          {user.savedPlaces.slice(0, 2).map((place) => {
            const Icon = placeIcon(place.category);
            return (
              <button
                key={place.id}
                type="button"
                onClick={() => {
                  if (place.lat && place.lng) {
                    void chooseDestination(place.lat, place.lng, place.address);
                  }
                }}
                className="flex h-16 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 text-sm font-bold"
              >
                <Icon className="h-5 w-5" />
                {place.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex h-16 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 text-sm font-bold text-sky-700"
          >
            <Plus className="h-5 w-5" />
            חדש
          </button>
        </div>

        {activeRoute && (
          <button
            type="button"
            onClick={onStartNavigation}
            className="mt-3 flex w-full items-center justify-between rounded-2xl bg-sky-600 px-4 py-3 text-white"
          >
            <div className="text-right">
              <div className="text-xs opacity-80">המשך ליעד</div>
              <div className="font-black">{activeRoute.destination}</div>
            </div>
            <div className="text-left">
              <div className="font-black">{activeRoute.durationMin} דק׳</div>
              <div className="text-xs">{activeRoute.distanceKm} ק״מ</div>
            </div>
          </button>
        )}

        {recentTrips.length > 0 && (
          <div className="mt-4">
            <div className="mb-2 flex items-center gap-2 text-sm font-black">
              <Clock3 className="h-4 w-4" />
              נסיעות אחרונות
            </div>
            <div className="flex gap-2 overflow-x-auto">
              {recentTrips.map((trip) => (
                <button
                  key={trip.id}
                  type="button"
                  onClick={() => {
                    const preset = quickRoutes.find(
                      (route) => route.destination === trip.destination
                    );
                    if (preset) onSetActiveRoute(preset);
                  }}
                  className="min-w-56 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-right"
                >
                  <div className="truncate text-sm font-bold">{trip.destination}</div>
                  <div className="text-xs text-slate-500">
                    {trip.distanceKm} ק״מ · {trip.durationMin} דק׳
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
        {calculating && <div className="mt-2 text-center text-xs text-sky-700">מחשב מסלול...</div>}
      </div>
    </div>
  );
};
