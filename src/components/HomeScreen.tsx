import React, { useEffect, useState } from 'react';
import {
  Search,
  Navigation,
  Home,
  Briefcase,
  Star,
  Clock,
  Settings,
  Trophy,
  AlertTriangle,
  Sun,
  Moon,
  LocateFixed,
  Users,
  Loader2,
  Satellite,
  MapPin,
} from 'lucide-react';
import { REPORT_META } from '../data/routes';
import { formatEtaClock, formatRelativeTime } from '../services/geo';
import { calculateDynamicRoute, searchPlaces } from '../services/routing';
import {
  LatLng,
  NearbyDriver,
  RoadReport,
  RouteOption,
  SearchPlaceResult,
  UserProfile,
} from '../types';
import { SatelliteMapPane } from './SatelliteMapPane';

interface HomeScreenProps {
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

export const HomeScreen: React.FC<HomeScreenProps> = ({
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
  isDark,
  onStartNavigation,
  onOpenSettings,
  onToggleTheme,
  onToggleMapLayer,
  onToggleNearbyDrivers,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchPlaceResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  // Debounced global search (Nominatim — anywhere in the world!)
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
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
    }, 380);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleChooseDestination = async (
    dest: LatLng,
    destLabel: string
  ) => {
    setShowDropdown(false);
    setQuery(destLabel);
    setCalculating(true);
    const route = await calculateDynamicRoute(
      currentLocation,
      currentLocationName,
      dest,
      destLabel
    );
    onSetActiveRoute(route);
    setCalculating(false);
  };

  const quickDestinations = [
    { label: 'מגדלי עזריאלי, תל אביב', lat: 32.0744, lng: 34.7918 },
    { label: 'נמל תל אביב', lat: 32.0972, lng: 34.7732 },
    { label: 'ירושלים — מרכז העיר', lat: 31.7857, lng: 35.2007 },
    { label: 'חיפה — חוף הכרמל', lat: 32.7905, lng: 34.9585 },
  ];

  const shownReports = activeRoute
    ? reports.filter((r) => r.routeId === activeRoute.id)
    : reports;

  return (
    <div
      className={`min-h-screen w-full transition-colors ${
        isDark
          ? 'bg-[#071122] text-white'
          : 'bg-gradient-to-b from-sky-50 via-white to-slate-100 text-slate-900'
      }`}
    >
      {/* Top Bar */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-xl ${
          isDark
            ? 'border-slate-800/80 bg-[#071122]/85'
            : 'border-slate-200 bg-white/85'
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 shadow-lg shadow-sky-500/25">
              <Navigation className="h-5 w-5 text-white -rotate-45" />
            </div>
            <div>
              <div className="text-lg font-black leading-none">LiveLane</div>
              <div
                className={`text-[11px] font-medium ${
                  isDark ? 'text-sky-300' : 'text-sky-600'
                }`}
              >
                לוויין חי · משתמשים לידי בכביש
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className={`hidden md:flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${
                isDark
                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-700'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              {nearbyDrivers.length} נהגים לידי
            </div>

            <div
              className={`hidden sm:flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${
                isDark
                  ? 'border-amber-500/30 bg-amber-500/15 text-amber-300'
                  : 'border-amber-300 bg-amber-50 text-amber-700'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              {user.points} נק'
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              className={`flex h-10 w-10 items-center justify-center rounded-xl border transition ${
                isDark
                  ? 'border-slate-700 bg-slate-900 text-amber-300 hover:bg-slate-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              aria-label="החלף מצב יום/לילה"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 transition ${
                isDark
                  ? 'border-slate-700 bg-slate-900 hover:bg-slate-800'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <span
                className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-black text-white"
                style={{ backgroundColor: user.avatarColor }}
              >
                {user.name.slice(0, 1)}
              </span>
              <span className="hidden sm:inline text-xs font-bold">{user.name}</span>
              <Settings className="h-4 w-4 opacity-70" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-5 lg:grid-cols-12">
        {/* Right Column: Current Location + Global Search + Saved Places */}
        <section className="space-y-4 lg:col-span-5">
          {/* Current Location Card (ALWAYS SHOWN!) */}
          <div
            className={`rounded-2xl border p-3.5 ${
              isDark
                ? 'border-sky-500/30 bg-sky-500/10'
                : 'border-sky-200 bg-sky-50'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-white shadow">
                  <LocateFixed
                    className={`h-4 w-4 ${gpsStatus === 'locating' ? 'animate-pulse' : ''}`}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-sky-400">
                    {gpsStatus === 'live'
                      ? '● המיקום הנוכחי שלך (GPS חי)'
                      : gpsStatus === 'locating'
                        ? 'מאתר מיקום GPS...'
                        : 'נקודת מוצא ברירת מחדל (אפשר לאשר GPS)'}
                  </div>
                  <div className="truncate text-xs font-extrabold">
                    {currentLocationName}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onRefreshGps}
                className="shrink-0 rounded-xl border border-sky-400/40 bg-sky-500/20 px-2.5 py-1.5 text-[11px] font-bold text-sky-300 hover:bg-sky-500/30"
              >
                עדכן
              </button>
            </div>
          </div>

          {/* Search Any Destination in the World */}
          <div>
            <h1 className="text-xl font-black">לאן נוסעים מפה, {user.name}?</h1>
            <p className={`mt-0.5 text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              חפש כל רחוב, עיר או יעד בעולם — המסלול יתחיל אוטומטית מהמיקום שלך
            </p>

            <div className="relative mt-3">
              <Search
                className={`pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 ${
                  isDark ? 'text-sky-400' : 'text-sky-600'
                }`}
              />
              <input
                type="text"
                value={query}
                onFocus={() => setShowDropdown(true)}
                onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowDropdown(true);
                }}
                placeholder="הקלד יעד (למשל: דיזנגוף 50 ת&quot;א, ירושלים, אילת...)"
                className={`w-full rounded-2xl border py-3.5 pr-12 pl-10 text-sm font-medium outline-none transition ${
                  isDark
                    ? 'border-slate-700 bg-slate-900/90 text-white placeholder-slate-500 focus:border-sky-400 focus:ring-2 focus:ring-sky-500/25'
                    : 'border-slate-300 bg-white text-slate-900 placeholder-slate-400 shadow-sm focus:border-sky-500'
                }`}
              />
              {searching && (
                <Loader2 className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-sky-400" />
              )}

              {showDropdown && (
                <div
                  className={`absolute left-0 right-0 top-full z-30 mt-2 max-h-72 overflow-y-auto rounded-2xl border shadow-2xl ${
                    isDark
                      ? 'border-slate-700 bg-[#0e1a30]'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  {results.length > 0 ? (
                    results.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() =>
                          handleChooseDestination({ lat: r.lat, lng: r.lng }, r.name)
                        }
                        className={`flex w-full items-start gap-2.5 px-4 py-3 text-right text-sm transition ${
                          isDark ? 'hover:bg-slate-800/80' : 'hover:bg-sky-50'
                        }`}
                      >
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                        <div className="min-w-0">
                          <div className="truncate font-bold">{r.name}</div>
                          <div
                            className={`truncate text-[11px] ${
                              isDark ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            {r.displayName}
                          </div>
                        </div>
                      </button>
                    ))
                  ) : query.trim().length < 2 ? (
                    quickDestinations.map((qd) => (
                      <button
                        key={qd.label}
                        type="button"
                        onClick={() =>
                          handleChooseDestination({ lat: qd.lat, lng: qd.lng }, qd.label)
                        }
                        className={`flex w-full items-center justify-between px-4 py-3 text-right text-sm transition ${
                          isDark ? 'hover:bg-slate-800/80' : 'hover:bg-sky-50'
                        }`}
                      >
                        <span className="font-bold">{qd.label}</span>
                        <Navigation className="h-4 w-4 text-sky-400 -rotate-45" />
                      </button>
                    ))
                  ) : (
                    !searching && (
                      <div className="p-4 text-center text-xs text-slate-400">
                        לא נמצאו תוצאות — נסה לכתוב עיר או רחוב מדויקים יותר
                      </div>
                    )
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Saved Places (calculate route directly FROM current location!) */}
          <div className="grid grid-cols-3 gap-2.5">
            {user.savedPlaces.map((place) => {
              const Icon =
                place.category === 'home'
                  ? Home
                  : place.category === 'work'
                    ? Briefcase
                    : Star;
              return (
                <button
                  key={place.id}
                  type="button"
                  onClick={() => {
                    if (place.lat && place.lng) {
                      handleChooseDestination(
                        { lat: place.lat, lng: place.lng },
                        place.address
                      );
                    } else {
                      const preset = quickRoutes.find((r) => r.id === place.routeId);
                      if (preset) onSetActiveRoute(preset);
                    }
                  }}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-center transition active:scale-95 ${
                    isDark
                      ? 'border-slate-800 bg-slate-900/75 hover:border-sky-500/50 hover:bg-slate-800/80'
                      : 'border-slate-200 bg-white shadow-sm hover:border-sky-400'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${
                      place.category === 'home'
                        ? 'text-emerald-400'
                        : place.category === 'work'
                          ? 'text-sky-400'
                          : 'text-amber-400'
                    }`}
                  />
                  <span className="text-xs font-bold">{place.label}</span>
                </button>
              );
            })}
          </div>

          {/* Calculated Route Summary Card */}
          {calculating && (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4 text-xs font-bold text-sky-300">
              <Loader2 className="h-4 w-4 animate-spin" />
              מחשב מסלול אמיתי מהמיקום שלך...
            </div>
          )}

          {activeRoute && !calculating && (
            <div
              className={`rounded-2xl border p-4 ${
                isDark
                  ? 'border-sky-400/60 bg-sky-500/15'
                  : 'border-sky-400 bg-sky-50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-sky-400">
                    מסלול מהמיקום שלך
                  </div>
                  <div className="truncate text-base font-black">
                    {activeRoute.destination}
                  </div>
                  <div className={`truncate text-xs ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    מוצא: {activeRoute.origin}
                  </div>
                </div>
                <div className="shrink-0 text-left">
                  <div className="text-xl font-black text-sky-400">
                    {activeRoute.durationMin} דק'
                  </div>
                  <div className={`text-xs ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {activeRoute.distanceKm} ק"מ
                  </div>
                </div>
              </div>

              <div className="mt-2 flex items-center gap-2 text-[11px]">
                <Clock className="h-3.5 w-3.5 text-sky-400" />
                <span>הגעה משוערת: {formatEtaClock(activeRoute.durationMin)}</span>
              </div>

              <button
                type="button"
                onClick={onStartNavigation}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-sky-400 to-blue-600 py-3 text-sm font-black text-white shadow-lg shadow-sky-500/30 transition hover:brightness-110"
              >
                <Satellite className="h-4 w-4" />
                התחל נסיעה במפת לוויין חיה
              </button>
            </div>
          )}

          {/* Live nearby users list */}
          <div
            className={`rounded-2xl border p-4 ${
              isDark
                ? 'border-slate-800 bg-[#0c1830]'
                : 'border-slate-200 bg-white shadow-sm'
            }`}
          >
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold">
                <Users className="h-4 w-4 text-emerald-400" />
                משתמשי LiveLane לידי עכשיו ({nearbyDrivers.length})
              </h3>
              <button
                type="button"
                onClick={onToggleNearbyDrivers}
                className="text-[10px] font-bold text-sky-400 hover:underline"
              >
                {user.preferences.showNearbyDrivers ? 'הסתר' : 'הצג'}
              </button>
            </div>

            {nearbyDrivers.length === 0 ? (
              <p className="text-[11px] text-slate-400">
                התצוגה של נהגים סמוכים כבויה כרגע.
              </p>
            ) : (
              <div className="space-y-1.5">
                {nearbyDrivers.slice(0, 4).map((d) => (
                  <div
                    key={d.id}
                    className={`flex items-center justify-between rounded-xl px-2.5 py-2 text-xs ${
                      isDark ? 'bg-slate-900/75' : 'bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-black text-white"
                        style={{ backgroundColor: d.avatarColor }}
                      >
                        {d.name.slice(0, 1)}
                      </span>
                      <div>
                        <div className="font-bold leading-tight">
                          {d.name}{' '}
                          {d.isLivePeer && (
                            <span className="text-[9px] text-emerald-400">● חי</span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {d.statusText || d.rank}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-sky-400">
                      {d.speedKmh} קמ"ש
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Left Column: Real Live Satellite Map Centered on Your Location */}
        <section className="space-y-4 lg:col-span-7">
          <div
            className={`rounded-3xl border p-3.5 shadow-xl ${
              isDark
                ? 'border-slate-800 bg-[#0c1830]'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="h-[380px] sm:h-[460px] w-full overflow-hidden rounded-2xl border border-slate-700/60">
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
            </div>

            {!activeRoute && (
              <button
                type="button"
                onClick={onStartNavigation}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-sky-400 to-blue-600 py-3.5 text-sm font-black text-white shadow-xl shadow-sky-500/25 transition hover:brightness-110"
              >
                <Satellite className="h-4 w-4" />
                פתח מצב נהיגה לווייני חי
              </button>
            )}
          </div>

          {/* Nearby Reports */}
          <div
            className={`rounded-3xl border p-4 ${
              isDark
                ? 'border-slate-800 bg-[#0c1830]'
                : 'border-slate-200 bg-white shadow-sm'
            }`}
          >
            <h3 className="mb-2.5 flex items-center gap-2 text-sm font-extrabold">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              דיווחי קהילה פעילים בכביש ({shownReports.length})
            </h3>

            {shownReports.length === 0 ? (
              <div
                className={`rounded-2xl p-3 text-center text-xs ${
                  isDark ? 'bg-slate-900/70 text-slate-400' : 'bg-slate-50 text-slate-500'
                }`}
              >
                הכביש נקי מדיווחים כרגע 🚗
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {shownReports.slice(0, 4).map((rep) => {
                  const meta = REPORT_META[rep.type];
                  return (
                    <div
                      key={rep.id}
                      className={`rounded-2xl border p-3 ${
                        isDark
                          ? 'border-slate-800 bg-slate-900/70'
                          : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="text-xl">{meta.emoji}</span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold">{rep.title}</div>
                          <div className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {rep.street} · {formatRelativeTime(rep.createdAt)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
