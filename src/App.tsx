import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { REPORT_META, ROUTES_DATA } from './data/routes';
import {
  computeDriverRank,
  createUserProfile,
  loadReports,
  loadUser,
  saveReports,
  saveUser,
} from './services/storage';
import { calculateDynamicRoute, reverseGeocode } from './services/routing';
import { useNearbyDrivers } from './services/nearbyDrivers';
import {
  AppScreen,
  LatLng,
  ReportType,
  RoadReport,
  RouteOption,
  UserPreferences,
  UserProfile,
} from './types';
import { AuthScreen } from './components/AuthScreen';
import { WazeHomeScreen } from './components/WazeHomeScreen';
import { NavigationScreen } from './components/NavigationScreen';
import { SettingsDrawer } from './components/SettingsDrawer';

const DEFAULT_LOCATION: LatLng = { lat: 32.0744, lng: 34.7918 }; // Tel Aviv — Azrieli fallback

export const App: React.FC = () => {
  const [user, setUser] = useState<UserProfile | null>(() => loadUser());
  const [screen, setScreen] = useState<AppScreen>(() => (loadUser() ? 'home' : 'auth'));
  const [activeRoute, setActiveRoute] = useState<RouteOption | null>(null);
  const [reports, setReports] = useState<RoadReport[]>(() => loadReports());
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Live current GPS position — always tracked across the entire app
  const [currentLocation, setCurrentLocation] = useState<LatLng>(DEFAULT_LOCATION);
  const [currentLocationName, setCurrentLocationName] = useState<string>('מאתר מיקום נוכחי...');
  const [currentHeading, setCurrentHeading] = useState<number>(0);
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState<number>(0);
  const [gpsStatus, setGpsStatus] = useState<'locating' | 'live' | 'fallback'>('locating');
  const [gpsRefreshTick, setGpsRefreshTick] = useState(0);

  // Persist user & reports
  useEffect(() => {
    saveUser(user);
  }, [user]);

  useEffect(() => {
    saveReports(reports);
  }, [reports]);

  // Continuous live GPS tracking (always knows where you are!)
  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('fallback');
      setCurrentLocationName('תל אביב — מגדלי עזריאלי (מיקום ברירת מחדל)');
      return;
    }

    let cancelled = false;
    let lastGeocoded: LatLng | null = null;

    const updatePlaceLabel = async (lat: number, lng: number) => {
      if (
        lastGeocoded &&
        Math.hypot(lat - lastGeocoded.lat, lng - lastGeocoded.lng) < 0.0025
      ) {
        return;
      }
      lastGeocoded = { lat, lng };
      const label = await reverseGeocode(lat, lng);
      if (!cancelled) setCurrentLocationName(label);
    };

    const handleSuccess = (pos: GeolocationPosition) => {
      if (cancelled) return;
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      setCurrentLocation({ lat, lng });
      setGpsStatus('live');
      if (typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading)) {
        setCurrentHeading(pos.coords.heading);
      }
      if (typeof pos.coords.speed === 'number' && pos.coords.speed >= 0) {
        setCurrentSpeedKmh(Math.round(pos.coords.speed * 3.6));
      }
      updatePlaceLabel(lat, lng);
    };

    const handleError = () => {
      if (cancelled) return;
      setGpsStatus((prev) => (prev === 'live' ? prev : 'fallback'));
      setCurrentLocationName((prev) =>
        prev === 'מאתר מיקום נוכחי...'
          ? 'תל אביב — מגדלי עזריאלי (אשר GPS למיקום המדויק)'
          : prev
      );
    };

    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 5000,
    });

    const watchId = navigator.geolocation.watchPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 2000,
    });

    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [gpsRefreshTick]);

  // Nearby other LiveLane users (cross-tab real BroadcastChannel + sample peers around you)
  const nearbyDrivers = useNearbyDrivers(
    user,
    currentLocation,
    currentHeading,
    currentSpeedKmh,
    Boolean(user?.preferences.showNearbyDrivers ?? true)
  );

  const isDark = useMemo(() => {
    const theme = user?.preferences.theme ?? 'dark';
    if (theme === 'auto') {
      const hour = new Date().getHours();
      return hour < 6 || hour >= 18;
    }
    return theme === 'dark';
  }, [user?.preferences.theme]);

  const handleLogin = (name: string, email: string, isGuest = false) => {
    const profile = createUserProfile(name, email, isGuest);
    setUser(profile);
    setScreen('home');
  };

  const handleLogout = () => {
    setUser(null);
    setSettingsOpen(false);
    setScreen('auth');
  };

  const handleUpdatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setUser((prev) =>
      prev
        ? {
            ...prev,
            preferences: { ...prev.preferences, ...patch },
          }
        : prev
    );
  }, []);

  const handleToggleTheme = () => {
    handleUpdatePreferences({ theme: isDark ? 'light' : 'dark' });
  };

  const handleToggleMapLayer = () => {
    handleUpdatePreferences({
      mapLayer: user?.preferences.mapLayer === 'satellite' ? 'street' : 'satellite',
    });
  };

  const handleToggleNearbyDrivers = () => {
    handleUpdatePreferences({
      showNearbyDrivers: !(user?.preferences.showNearbyDrivers ?? true),
    });
  };

  const handleAddReport = (
    type: ReportType,
    description: string,
    street: string,
    progress: number,
    lat: number,
    lng: number,
    routeId: string
  ) => {
    const meta = REPORT_META[type];
    const newReport: RoadReport = {
      id: `rep-${Date.now()}`,
      type,
      title: meta.label,
      description: description || meta.label,
      routeId,
      progress,
      lat,
      lng,
      street,
      authorName: user?.name || 'נהג',
      createdAt: Date.now(),
      confirmations: 1,
      dismissals: 0,
    };

    setReports((prev) => [newReport, ...prev]);

    setUser((prev) => {
      if (!prev) return prev;
      const nextPoints = prev.points + meta.points;
      return {
        ...prev,
        points: nextPoints,
        reportsCount: prev.reportsCount + 1,
        rank: computeDriverRank(nextPoints),
      };
    });
  };

  const handleVoteReport = (reportId: string, confirm: boolean) => {
    setReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              confirmations: confirm ? r.confirmations + 1 : r.confirmations,
              dismissals: confirm ? r.dismissals : r.dismissals + 1,
            }
          : r
      )
    );

    if (confirm) {
      setUser((prev) => {
        if (!prev) return prev;
        const nextPoints = prev.points + 5;
        return { ...prev, points: nextPoints, rank: computeDriverRank(nextPoints) };
      });
    }
  };

  const handleTripComplete = useCallback((route: RouteOption) => {
    setUser((prev) => {
      if (!prev) return prev;
      const earned = 50;
      const nextPoints = prev.points + earned;
      return {
        ...prev,
        points: nextPoints,
        totalKm: Math.round(prev.totalKm + route.distanceKm),
        rank: computeDriverRank(nextPoints),
        tripHistory: [
          {
            id: `trip-${Date.now()}`,
            origin: route.origin,
            destination: route.destination,
            distanceKm: route.distanceKm,
            durationMin: route.durationMin,
            completedAt: Date.now(),
            pointsEarned: earned,
          },
          ...prev.tripHistory.slice(0, 14),
        ],
      };
    });
  }, []);

  if (!user || screen === 'auth') {
    return <AuthScreen onLogin={handleLogin} />;
  }

  return (
    <>
      {screen === 'home' && (
        <WazeHomeScreen
          user={user}
          currentLocation={currentLocation}
          currentLocationName={currentLocationName}
          currentHeading={currentHeading}
          gpsStatus={gpsStatus}
          onRefreshGps={() => setGpsRefreshTick((t) => t + 1)}
          activeRoute={activeRoute}
          onSetActiveRoute={setActiveRoute}
          quickRoutes={ROUTES_DATA}
          reports={reports}
          nearbyDrivers={nearbyDrivers}
          isDark={isDark}
          onStartNavigation={async () => {
            const selectedRoute = activeRoute || ROUTES_DATA[0];
            const destinationWaypoint =
              selectedRoute.waypoints[selectedRoute.waypoints.length - 1];
            const liveRoute = await calculateDynamicRoute(
              currentLocation,
              currentLocationName,
              { lat: destinationWaypoint.lat, lng: destinationWaypoint.lng },
              selectedRoute.destination
            );
            setActiveRoute(liveRoute);
            setScreen('navigate');
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onToggleTheme={handleToggleTheme}
          onToggleMapLayer={handleToggleMapLayer}
          onToggleNearbyDrivers={handleToggleNearbyDrivers}
        />
      )}

      {screen === 'navigate' && (
        <NavigationScreen
          route={activeRoute || ROUTES_DATA[0]}
          currentLocation={currentLocation}
          currentHeading={currentHeading}
          currentSpeedKmh={currentSpeedKmh}
          reports={reports}
          nearbyDrivers={nearbyDrivers}
          preferences={user.preferences}
          isDark={isDark}
          onExit={() => setScreen('home')}
          onToggleTheme={handleToggleTheme}
          onToggleMapLayer={handleToggleMapLayer}
          onToggleNearbyDrivers={handleToggleNearbyDrivers}
          onRefreshGps={() => setGpsRefreshTick((t) => t + 1)}
          onOpenSettings={() => setSettingsOpen(true)}
          onUpdatePreferences={handleUpdatePreferences}
          onAddReport={(type, desc, street, progress, lat, lng) =>
            handleAddReport(
              type,
              desc,
              street,
              progress,
              lat,
              lng,
              (activeRoute || ROUTES_DATA[0]).id
            )
          }
          onVoteReport={handleVoteReport}
          onTripComplete={handleTripComplete}
        />
      )}

      <SettingsDrawer
        open={settingsOpen}
        user={user}
        onClose={() => setSettingsOpen(false)}
        onUpdatePreferences={handleUpdatePreferences}
        onLogout={handleLogout}
      />
    </>
  );
};

export default App;
