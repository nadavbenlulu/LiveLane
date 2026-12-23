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
  LogOut,
  Sun,
  Moon,
  Settings,
  ThumbsUp,
  ThumbsDown,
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
  haversineKm,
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
  const [viewMode, setViewMode] = useState<ViewMode>('streetview');
  const [roadPath, setRoadPath] = useState<LatLng[]>(() =>
    route.geometry && route.geometry.length > 1
      ? route.geometry
      : route.waypoints.map((w) => ({ lat: w.lat, lng: w.lng }))
  );

  // Navigation is GPS-first. Route playback/simulation has intentionally been removed.
  const progress = 0;
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [dismissedReportIds, setDismissedReportIds] = useState<string[]>([]);
  const [recording, setRecording] = useState(true);
  const recordedRef = useRef(false);
  const [arrived, setArrived] = useState(false);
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

  const position = useMemo(() => {
    const base = interpolateRoute(
      route,
      progress,
      preferences.useRealGps ? currentSpeedKmh : null
    );
    const roadPt = samplePathAtProgress(roadPath, cumLengths, progress);
    return {
      ...base,
      lat: currentLocation.lat,
      lng: currentLocation.lng,
      heading: currentHeading || roadPt.heading,
    };
  }, [
    route,
    progress,
    roadPath,
    cumLengths,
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

  const destination = useMemo(() => {
    const lastGeometryPoint =
      roadPath.length > 0 ? roadPath[roadPath.length - 1] : null;
    const lastWaypoint = route.waypoints[route.waypoints.length - 1];
    return lastGeometryPoint || {
      lat: lastWaypoint.lat,
      lng: lastWaypoint.lng,
    };
  }, [roadPath, route.waypoints]);

  const distanceToDestinationKm = haversineKm(currentLocation, destination);

  useEffect(() => {
    if (arrived || distanceToDestinationKm * 1000 > 120) return;

    setArrived(true);
    speakHebrew(`הגעת ליעד: ${route.destination}`, preferences.voiceEnabled);

    if (
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      new Notification('הגעת ליעד', {
        body: route.destination,
      });
    }

    if (recording && !recordedRef.current) {
      recordedRef.current = true;
      onTripComplete(route);
    }
  }, [
    arrived,
    distanceToDestinationKm,
    onTripComplete,
    preferences.voiceEnabled,
    recording,
    route,
  ]);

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

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#040a16] text-white select-none">
      {arrived && (
        <div className="absolute inset-x-4 top-24 z-50 mx-auto max-w-md rounded-3xl border border-emerald-300/50 bg-emerald-950/95 p-4 text-center shadow-2xl">
          <div className="text-lg font-black text-emerald-300">הגעת ליעד</div>
          <div className="mt-1 text-sm font-bold">{route.destination}</div>
        </div>
      )}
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
            routeGeometry={roadPath}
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
                routeGeometry={roadPath}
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
                  { id: 'streetview', label: 'מיקום Google' },
                  { id: 'satellite', label: 'מבט נהג' },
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

            <div className="glass-dark flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold text-emerald-300">
              <LocateFixed className="h-3 w-3 animate-pulse" />
              GPS חי פעיל
            </div>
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
          <button
            type="button"
            onClick={() => setRecording((value) => !value)}
            className={`mb-2 rounded-full px-3 py-1 text-[11px] font-bold ${
              recording ? 'bg-rose-500 text-white' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {recording ? '● תיעוד פעיל' : 'הפעל תיעוד נסיעה'}
          </button>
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
                {distanceToDestinationKm < 1
                  ? `${Math.round(distanceToDestinationKm * 1000)} מ׳`
                  : `${distanceToDestinationKm.toFixed(1)} ק"מ`}{' '}
                ליעד · {route.destination}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                if (recording && !recordedRef.current) {
                  recordedRef.current = true;
                  onTripComplete(route);
                }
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

    </div>
  );
};
