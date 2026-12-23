import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  CornerUpRight,
  CornerUpLeft,
  ArrowUpRight,
  ArrowUpLeft,
  Flag,
  Volume2,
  VolumeX,
  Plus,
  Play,
  Pause,
  RotateCcw,
  LogOut,
  Sun,
  Moon,
  Settings,
  ThumbsUp,
  ThumbsDown,
  Trophy,
  LocateFixed,
} from 'lucide-react';
import { REPORT_META } from '../data/routes';
import {
  formatDistanceMeters,
  formatEtaClock,
  interpolateRoute,
} from '../services/geo';
import {
  buildCumulativeLengths,
  fetchRoadGeometry,
  samplePathAtProgress,
} from '../services/routing';
import { speakHebrew, stopSpeaking } from '../services/voice';
import {
  LatLng,
  NearbyDriver,
  RoadReport,
  ReportType,
  RouteOption,
  TurnType,
  UserPreferences,
  ViewMode,
} from '../types';
import { SatelliteMapPane } from './SatelliteMapPane';
import { GoogleStreetViewPane } from './GoogleStreetViewPane';
import { ReportModal } from './ReportModal';

interface NavigationScreenProps {
  route: RouteOption;
  currentLocation: LatLng;
  currentHeading: number;
  currentSpeedKmh: number;
  reports: RoadReport[];
  nearbyDrivers: NearbyDriver[];
  preferences: UserPreferences;
  isDark: boolean;
  onExit: () => void;
  onToggleTheme: () => void;
  onToggleMapLayer: () => void;
  onToggleNearbyDrivers: () => void;
  onRefreshGps: () => void;
  onOpenSettings: () => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onAddReport: (
    type: ReportType,
    description: string,
    street: string,
    progress: number,
    lat: number,
    lng: number
  ) => void;
  onVoteReport: (reportId: string, confirm: boolean) => void;
  onTripComplete: (route: RouteOption) => void;
}

const TurnIcon: React.FC<{ turn: TurnType; className?: string }> = ({
  turn,
  className = 'h-8 w-8',
}) => {
  switch (turn) {
    case 'right':
      return <CornerUpRight className={className} />;
    case 'left':
      return <CornerUpLeft className={className} />;
    case 'slight-right':
    case 'exit':
      return <ArrowUpRight className={className} />;
    case 'slight-left':
      return <ArrowUpLeft className={className} />;
    case 'arrive':
      return <Flag className={className} />;
    default:
      return <ArrowUp className={className} />;
  }
};

export const NavigationScreen: React.FC<NavigationScreenProps> = ({
  route,
  currentLocation,
  currentHeading,
  currentSpeedKmh,
  reports,
  nearbyDrivers,
  preferences,
  isDark,
  onExit,
  onToggleTheme,
  onToggleMapLayer,
  onToggleNearbyDrivers,
  onRefreshGps,
  onOpenSettings,
  onUpdatePreferences,
  onAddReport,
  onVoteReport,
  onTripComplete,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>(
    preferences.defaultViewMode === 'streetview' ||
      preferences.defaultViewMode === 'split'
      ? preferences.defaultViewMode
      : 'satellite'
  );
  const [roadPath, setRoadPath] = useState<LatLng[]>(() =>
    route.geometry && route.geometry.length > 1
      ? route.geometry
      : route.waypoints.map((w) => ({ lat: w.lat, lng: w.lng }))
  );

  // Use live GPS by default; allow optional "תצוגת הדמיית מסלול" when testing from a desk
  const [simulating, setSimulating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [arrivedModal, setArrivedModal] = useState(false);
  const [dismissedReportIds, setDismissedReportIds] = useState<string[]>([]);
  const lastSpokenSegRef = useRef<number>(-1);

  useEffect(() => {
    let active = true;
    fetchRoadGeometry(route).then((pts) => {
      if (active) setRoadPath(pts);
    });
    return () => {
      active = false;
    };
  }, [route]);

  const cumLengths = useMemo(() => buildCumulativeLengths(roadPath), [roadPath]);

  // Optional route preview playback loop when the user clicks "הרץ מסלול"
  useEffect(() => {
    if (!simulating) return;
    let rafId = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setProgress((prev) => {
        if (prev >= 1) return 1;
        const next = Math.min(1, prev + (dt / 90) * preferences.simulationSpeed);
        if (next >= 1) {
          setSimulating(false);
          setArrivedModal(true);
          onTripComplete(route);
          speakHebrew(`הגעת ליעד: ${route.destination}`, preferences.voiceEnabled);
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [simulating, preferences.simulationSpeed, preferences.voiceEnabled, route, onTripComplete]);

  const position = useMemo(() => {
    const base = interpolateRoute(
      route,
      progress,
      !simulating && preferences.useRealGps ? currentSpeedKmh : null
    );
    const roadPt = samplePathAtProgress(roadPath, cumLengths, progress);
    if (!simulating && preferences.useRealGps) {
      return {
        ...base,
        lat: currentLocation.lat,
        lng: currentLocation.lng,
        heading: currentHeading || roadPt.heading,
      };
    }
    return {
      ...base,
      lat: roadPt.lat,
      lng: roadPt.lng,
      heading: roadPt.heading,
    };
  }, [
    route,
    progress,
    roadPath,
    cumLengths,
    simulating,
    preferences.useRealGps,
    currentLocation,
    currentHeading,
    currentSpeedKmh,
  ]);

  useEffect(() => {
    if (lastSpokenSegRef.current !== position.segmentIndex) {
      lastSpokenSegRef.current = position.segmentIndex;
      const instr = position.currentWaypoint.instruction;
      if (instr) {
        speakHebrew(instr, preferences.voiceEnabled);
      }
    }
  }, [position.segmentIndex, position.currentWaypoint.instruction, preferences.voiceEnabled]);

  useEffect(() => () => stopSpeaking(), []);

  const nearbyReport = useMemo(
    () =>
      reports.find(
        (r) =>
          r.routeId === route.id &&
          !dismissedReportIds.includes(r.id) &&
          r.progress >= progress - 0.015 &&
          r.progress <= progress + 0.09
      ),
    [reports, route.id, progress, dismissedReportIds]
  );

  const overSpeed =
    position.currentSpeedKmh > position.currentWaypoint.speedLimit + 5;

  const handleRestart = () => {
    setProgress(0);
    setArrivedModal(false);
    setSimulating(true);
    lastSpokenSegRef.current = -1;
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#040a16] text-white select-none">
      {/* MAIN LIVE VIEWPORT — Satellite Map / Google Street View / Split */}
      <div className="absolute inset-0">
        {viewMode === 'satellite' && (
          <SatelliteMapPane
            currentLatLng={{ lat: position.lat, lng: position.lng }}
            heading={position.heading}
            route={route}
            path={roadPath}
            reports={reports}
            nearbyDrivers={nearbyDrivers}
            showNearbyDrivers={preferences.showNearbyDrivers}
            mapLayer={preferences.mapLayer}
            mode="navigate"
            onToggleMapLayer={onToggleMapLayer}
            onToggleNearbyDrivers={onToggleNearbyDrivers}
            onRecenterGps={onRefreshGps}
          />
        )}

        {viewMode === 'streetview' && (
          <GoogleStreetViewPane
            apiKey={preferences.googleMapsApiKey}
            position={position}
            onOpenSettings={onOpenSettings}
            onSwitchToLive3D={() => setViewMode('satellite')}
          />
        )}

        {viewMode === 'split' && (
          <div className="grid h-full w-full grid-cols-1 grid-rows-2 lg:grid-cols-2 lg:grid-rows-1">
            <div className="relative h-full w-full border-b lg:border-b-0 lg:border-l border-slate-700/70">
              <SatelliteMapPane
                currentLatLng={{ lat: position.lat, lng: position.lng }}
                heading={position.heading}
                route={route}
                path={roadPath}
                reports={reports}
                nearbyDrivers={nearbyDrivers}
                showNearbyDrivers={preferences.showNearbyDrivers}
                mapLayer={preferences.mapLayer}
                mode="navigate"
                onToggleMapLayer={onToggleMapLayer}
                onToggleNearbyDrivers={onToggleNearbyDrivers}
                onRecenterGps={onRefreshGps}
              />
            </div>
            <div className="relative h-full w-full">
              <GoogleStreetViewPane
                apiKey={preferences.googleMapsApiKey}
                position={position}
                onOpenSettings={onOpenSettings}
                onSwitchToLive3D={() => setViewMode('satellite')}
              />
            </div>
          </div>
        )}
      </div>

      {/* TOP MANEUVER BANNER */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 p-3 sm:p-4">
        <div className="mx-auto flex max-w-5xl items-start justify-between gap-3">
          <div className="pointer-events-auto flex flex-1 max-w-lg items-center gap-3.5 rounded-3xl bg-gradient-to-l from-emerald-600 to-teal-700 p-3.5 shadow-2xl shadow-black/40 ring-1 ring-white/25">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-black/20">
              <TurnIcon
                turn={position.currentWaypoint.turn}
                className="h-9 w-9 text-white"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black leading-none">
                  {formatDistanceMeters(position.distanceToNextTurnMeters)}
                </span>
                <span className="truncate rounded-full bg-black/20 px-2 py-0.5 text-[11px] font-bold text-emerald-50">
                  {route.destination}
                </span>
              </div>
              <div className="mt-1 truncate text-sm font-bold text-white">
                {position.currentWaypoint.street}
              </div>
              <div className="truncate text-[11px] text-emerald-100">
                {position.currentWaypoint.instruction}
              </div>
            </div>
          </div>

          {/* View Mode Switcher */}
          <div className="pointer-events-auto flex flex-col items-end gap-2">
            <div className="glass-dark flex items-center gap-1 rounded-2xl p-1 shadow-xl">
              {(
                [
                  { id: 'satellite', label: 'לוויין חי' },
                  { id: 'streetview', label: 'Street View' },
                  { id: 'split', label: 'מפוצל' },
                ] as { id: ViewMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id)}
                  className={`rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition ${
                    viewMode === m.id
                      ? 'bg-sky-500 text-white shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {!simulating && (
              <div className="glass-dark flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold text-emerald-300">
                <LocateFixed className="h-3 w-3 animate-pulse" />
                GPS חי פעיל
              </div>
            )}
          </div>
        </div>
      </div>

      {/* UPCOMING REPORT TOAST */}
      {nearbyReport && (
        <div className="absolute left-1/2 top-28 sm:top-24 z-30 w-[calc(100%-24px)] max-w-sm -translate-x-1/2 animate-slide-up">
          <div className="glass-dark rounded-2xl border border-amber-400/50 p-3 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-2xl">
                {REPORT_META[nearbyReport.type].emoji}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-black text-amber-300">
                  {nearbyReport.title} בהמשך
                </div>
                <div className="truncate text-[11px] text-slate-300">
                  {nearbyReport.street} · דווח ע"י {nearbyReport.authorName}
                </div>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onVoteReport(nearbyReport.id, true);
                    setDismissedReportIds((prev) => [...prev, nearbyReport.id]);
                  }}
                  className="flex items-center gap-1 rounded-lg bg-emerald-500/25 px-2.5 py-1.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/40"
                >
                  <ThumbsUp className="h-3 w-3" />
                  שם
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onVoteReport(nearbyReport.id, false);
                    setDismissedReportIds((prev) => [...prev, nearbyReport.id]);
                  }}
                  className="flex items-center gap-1 rounded-lg bg-slate-700/80 px-2.5 py-1.5 text-[10px] font-bold text-slate-200 hover:bg-slate-600"
                >
                  <ThumbsDown className="h-3 w-3" />
                  לא
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RIGHT FLOATING ACTION BUTTONS */}
      <div className="absolute right-3 sm:right-5 bottom-36 z-20 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={() =>
            onUpdatePreferences({ voiceEnabled: !preferences.voiceEnabled })
          }
          className="glass-dark flex h-11 w-11 items-center justify-center rounded-full text-white shadow-lg transition hover:bg-slate-800 active:scale-95"
          aria-label="השתק או הפעל קול"
        >
          {preferences.voiceEnabled ? (
            <Volume2 className="h-5 w-5 text-sky-400" />
          ) : (
            <VolumeX className="h-5 w-5 text-slate-400" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="glass-dark flex h-11 w-11 items-center justify-center rounded-full shadow-lg transition hover:bg-slate-800 active:scale-95"
          aria-label="החלף מצב יום/לילה"
        >
          {isDark ? (
            <Sun className="h-5 w-5 text-amber-300" />
          ) : (
            <Moon className="h-5 w-5 text-sky-300" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="glass-dark flex h-11 w-11 items-center justify-center rounded-full text-slate-200 shadow-lg transition hover:bg-slate-800 active:scale-95"
          aria-label="הגדרות"
        >
          <Settings className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => setReportModalOpen(true)}
          className="mt-1 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-600 text-white shadow-xl shadow-orange-500/40 ring-2 ring-white/40 transition hover:scale-105 active:scale-95"
          aria-label="דווח על מפגע או עומס"
        >
          <Plus className="h-7 w-7 stroke-[3]" />
        </button>
      </div>

      {/* BOTTOM HUD BAR */}
      <div className="absolute inset-x-0 bottom-0 z-20 p-2.5 sm:p-4">
        <div className="glass-dark mx-auto max-w-5xl rounded-3xl p-3 sm:p-4 shadow-2xl">
          {/* Optional route test playback control (handy at desktop when not physically driving) */}
          <div className="mb-3 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSimulating((s) => !s)}
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-sky-500 px-3 text-[11px] font-bold text-white shadow hover:bg-sky-400"
              title="הפעל תנועה לאורך המסלול לבדיקה מהמחשב"
            >
              {simulating ? (
                <>
                  <Pause className="h-3.5 w-3.5" /> עצור
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" /> הדמיית נסיעה
                </>
              )}
            </button>

            <input
              type="range"
              min={0}
              max={1000}
              value={Math.round(progress * 1000)}
              onChange={(e) => {
                setSimulating(true);
                setProgress(Number(e.target.value) / 1000);
              }}
              className="lane-slider flex-1"
              aria-label="התקדמות לאורך המסלול"
            />

            <div className="flex shrink-0 items-center gap-1 rounded-xl bg-slate-900/80 p-0.5 text-[10px] font-bold">
              {[1, 2, 4, 8].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onUpdatePreferences({ simulationSpeed: spd })}
                  className={`rounded-lg px-2 py-1 transition ${
                    preferences.simulationSpeed === spd
                      ? 'bg-sky-500 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-14 w-14 flex-col items-center justify-center rounded-2xl border-2 font-black ${
                  overSpeed
                    ? 'border-rose-500 bg-rose-500/20 text-rose-200 animate-pulse'
                    : 'border-sky-400/60 bg-slate-900/80 text-white'
                }`}
              >
                <span className="text-xl leading-none">
                  {position.currentSpeedKmh}
                </span>
                <span className="text-[9px] font-semibold text-slate-300">
                  קמ"ש
                </span>
              </div>

              <div className="hidden xs:flex h-10 w-10 flex-col items-center justify-center rounded-full border-[3px] border-rose-500 bg-white text-slate-900 font-black text-xs">
                {position.currentWaypoint.speedLimit}
              </div>
            </div>

            <div className="text-center">
              <div className="text-xl sm:text-2xl font-black leading-none text-white">
                {formatEtaClock(position.remainingMin)}
              </div>
              <div className="mt-1 text-xs font-semibold text-sky-300">
                {position.remainingMin} דק' · {position.remainingKm.toFixed(1)}{' '}
                ק"מ נותרו
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                onExit();
              }}
              className="flex items-center gap-1.5 rounded-2xl bg-rose-500/90 px-4 py-3 text-xs sm:text-sm font-extrabold text-white shadow-lg shadow-rose-500/25 transition hover:bg-rose-500 active:scale-95"
            >
              <LogOut className="h-4 w-4" />
              <span>סיום</span>
            </button>
          </div>
        </div>
      </div>

      <ReportModal
        open={reportModalOpen}
        currentStreet={position.currentWaypoint.street}
        onClose={() => setReportModalOpen(false)}
        onSubmit={(type, desc) =>
          onAddReport(
            type,
            desc,
            position.currentWaypoint.street,
            Math.min(0.98, progress + 0.03),
            position.lat,
            position.lng
          )
        }
      />

      {arrivedModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in">
          <div className="glass-dark w-full max-w-sm rounded-3xl p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/40">
              <Trophy className="h-9 w-9" />
            </div>
            <h2 className="text-2xl font-black">הגעת ליעד! 🎉</h2>
            <p className="mt-1 text-sm text-slate-300">{route.destination}</p>
            <div className="mt-4 rounded-2xl bg-slate-900/80 p-3 text-xs text-slate-300">
              עברת <strong className="text-white">{route.distanceKm} ק"מ</strong>{' '}
              וצברת <strong className="text-amber-300">+50 נקודות נהג</strong>!
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={handleRestart}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 py-2.5 text-xs font-bold text-white hover:bg-slate-700"
              >
                <RotateCcw className="h-4 w-4" />
                סע שוב
              </button>
              <button
                type="button"
                onClick={onExit}
                className="flex-1 rounded-xl bg-sky-500 py-2.5 text-xs font-bold text-white hover:bg-sky-400"
              >
                חזרה למסך הבית
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
