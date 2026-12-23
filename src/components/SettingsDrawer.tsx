import React, { useState } from 'react';
import {
  X,
  KeyRound,
  Volume2,
  Moon,
  Sun,
  Monitor,
  Navigation,
  LogOut,
  Trophy,
  Clock,
  Check,
  LocateFixed,
} from 'lucide-react';
import { MapLayerType, ThemeMode, UserPreferences, UserProfile, ViewMode } from '../types';
import { formatRelativeTime } from '../services/geo';

interface SettingsDrawerProps {
  open: boolean;
  user: UserProfile;
  onClose: () => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onLogout: () => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  user,
  onClose,
  onUpdatePreferences,
  onLogout,
}) => {
  const [apiKeyDraft, setApiKeyDraft] = useState(user.preferences.googleMapsApiKey);
  const [savedToast, setSavedToast] = useState(false);

  if (!open) return null;

  const handleSaveKey = () => {
    onUpdatePreferences({ googleMapsApiKey: apiKeyDraft.trim() });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-start bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="relative h-full w-full max-w-sm overflow-y-auto bg-[#0b1528] p-5 text-white shadow-2xl border-l border-slate-700/70">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-black">פרופיל והגדרות</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-slate-300 hover:text-white"
            aria-label="סגור הגדרות"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Driver Card */}
        <div className="rounded-2xl border border-sky-500/25 bg-gradient-to-l from-sky-500/15 to-slate-900 p-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-black text-white shadow"
              style={{ backgroundColor: user.avatarColor }}
            >
              {user.name.slice(0, 1)}
            </div>
            <div className="min-w-0">
              <div className="truncate font-extrabold text-white">{user.name}</div>
              <div className="truncate text-xs text-slate-400">{user.email}</div>
              <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                <Trophy className="h-3 w-3" />
                {user.rank}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-900/70 p-2">
              <div className="text-base font-black text-sky-400">{user.points}</div>
              <div className="text-[10px] text-slate-400">נקודות</div>
            </div>
            <div className="rounded-xl bg-slate-900/70 p-2">
              <div className="text-base font-black text-emerald-400">{user.totalKm}</div>
              <div className="text-[10px] text-slate-400">ק"מ</div>
            </div>
            <div className="rounded-xl bg-slate-900/70 p-2">
              <div className="text-base font-black text-amber-400">{user.reportsCount}</div>
              <div className="text-[10px] text-slate-400">דיווחים</div>
            </div>
          </div>
        </div>

        {/* Google Maps API Key */}
        <div className="mt-5 rounded-2xl border border-slate-700/80 bg-slate-900/60 p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-bold text-sky-300">
            <KeyRound className="h-4 w-4" />
            מפתח Google Maps (Street View אמיתי)
          </div>
          <p className="mb-2.5 text-[11px] leading-relaxed text-slate-400">
            הדבק מפתח API של Google Cloud (עם Maps JavaScript API מופעל) כדי להציג צילומי רחוב אמיתיים של כל כביש בעולם.
          </p>
          <input
            type="password"
            value={apiKeyDraft}
            onChange={(e) => setApiKeyDraft(e.target.value)}
            placeholder="AIzaSy..."
            dir="ltr"
            className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-left text-xs text-white outline-none focus:border-sky-400"
          />
          <button
            type="button"
            onClick={handleSaveKey}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2 text-xs font-bold text-white transition hover:bg-sky-400"
          >
            {savedToast ? (
              <>
                <Check className="h-3.5 w-3.5" />
                נשמר בהצלחה!
              </>
            ) : (
              'שמור מפתח API'
            )}
          </button>
        </div>

        {/* Theme Mode */}
        <div className="mt-5">
          <label className="mb-2 block text-xs font-bold text-slate-300">
            ערכת נושא (מצב נהיגה)
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'dark', label: 'לילה', icon: Moon },
                { id: 'light', label: 'יום', icon: Sun },
                { id: 'auto', label: 'אוטומטי', icon: Monitor },
              ] as { id: ThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map((opt) => {
              const Icon = opt.icon;
              const active = user.preferences.theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdatePreferences({ theme: opt.id })}
                  className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-bold transition ${
                    active
                      ? 'border-sky-400 bg-sky-500/20 text-white'
                      : 'border-slate-700 bg-slate-900/60 text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Default View Mode */}
        <div className="mt-5">
          <label className="mb-2 block text-xs font-bold text-slate-300">
            תצוגת ניווט ברירת מחדל
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'satellite', label: 'לוויין חי' },
                { id: 'streetview', label: 'Street View' },
                { id: 'split', label: 'מפוצל' },
              ] as { id: ViewMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdatePreferences({ defaultViewMode: opt.id })}
                className={`rounded-xl border py-2 text-xs font-bold transition ${
                  user.preferences.defaultViewMode === opt.id
                    ? 'border-sky-400 bg-sky-500/20 text-white'
                    : 'border-slate-700 bg-slate-900/60 text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2">
            {(
              [
                { id: 'satellite', label: 'שכבת לוויין' },
                { id: 'street', label: 'שכבת רחוב' },
              ] as { id: MapLayerType; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdatePreferences({ mapLayer: opt.id })}
                className={`rounded-xl border py-1.5 text-[11px] font-bold transition ${
                  user.preferences.mapLayer === opt.id
                    ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-700 bg-slate-900/60 text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Toggles */}
        <div className="mt-5 space-y-2.5">
          <ToggleRow
            icon={Volume2}
            label="הנחיה קולית בעברית"
            checked={user.preferences.voiceEnabled}
            onChange={(val) => onUpdatePreferences({ voiceEnabled: val })}
          />
          <ToggleRow
            icon={Navigation}
            label="הצג נהגים אחרים לידי בכביש"
            checked={user.preferences.showNearbyDrivers}
            onChange={(val) => onUpdatePreferences({ showNearbyDrivers: val })}
          />
          <ToggleRow
            icon={LocateFixed}
            label="מעקב GPS חי מהמכשיר"
            checked={user.preferences.useRealGps}
            onChange={(val) => onUpdatePreferences({ useRealGps: val })}
          />
        </div>

        {/* Trip History */}
        <div className="mt-6">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-300">
            <Clock className="h-3.5 w-3.5 text-sky-400" />
            היסטוריית נסיעות אחרונות
          </div>
          {user.tripHistory.length === 0 ? (
            <p className="rounded-xl bg-slate-900/60 p-3 text-xs text-slate-400">
              עדיין לא הסתיימו נסיעות. צא לדרך כדי לצבור נקודות!
            </p>
          ) : (
            <div className="space-y-2">
              {user.tripHistory.slice(0, 4).map((trip) => (
                <div
                  key={trip.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs"
                >
                  <div className="font-bold text-white">{trip.destination}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    מ־{trip.origin} · {trip.distanceKm} ק"מ · {formatRelativeTime(trip.completedAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Logout */}
        <button
          type="button"
          onClick={onLogout}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 py-2.5 text-xs font-bold text-rose-300 transition hover:bg-rose-500/25"
        >
          <LogOut className="h-4 w-4" />
          התנתקות מהחשבון
        </button>
      </div>
    </div>
  );
};

interface ToggleRowProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ icon: Icon, label, checked, onChange }) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5 text-xs font-semibold text-slate-100 transition hover:bg-slate-800/70"
  >
    <span className="flex items-center gap-2">
      <Icon className="h-4 w-4 text-sky-400" />
      {label}
    </span>
    <span
      className={`relative h-5 w-9 rounded-full transition ${
        checked ? 'bg-sky-500' : 'bg-slate-700'
      }`}
    >
      <span
        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${
          checked ? 'right-0.5' : 'right-4'
        }`}
      />
    </span>
  </button>
);
