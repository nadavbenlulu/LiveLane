import React, { useState } from 'react';
import { Navigation, ShieldCheck, Mail, Lock, User, Eye, EyeOff, Sparkles, Compass } from 'lucide-react';

interface AuthScreenProps {
  onLogin: (name: string, email: string, isGuest?: boolean) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onLogin }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !email.includes('@')) {
      setError('אנא הזן כתובת אימייל תקינה');
      return;
    }
    if (password.trim().length < 4) {
      setError('הסיסמה חייבת להכיל לפחות 4 תווים');
      return;
    }
    if (mode === 'register' && name.trim().length < 2) {
      setError('אנא הזן שם מלא או כינוי נהג');
      return;
    }

    const displayName =
      name.trim() || email.split('@')[0].replace(/[._-]/g, ' ');
    onLogin(displayName, email.trim(), false);
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#060d1b] text-white flex flex-col items-center justify-center px-4 py-8">
      {/* Decorative glowing highway backdrop */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 h-[420px] w-[780px] rounded-full bg-sky-500/20 blur-[120px]" />
        <div className="absolute bottom-0 left-0 right-0 h-1/2 bg-gradient-to-t from-sky-950/50 via-[#081226]/40 to-transparent" />
        <svg
          className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[1100px] max-w-none h-[360px] opacity-35"
          viewBox="0 0 1000 360"
          fill="none"
        >
          <path d="M500 20 L80 360 L920 360 Z" fill="url(#roadGrad)" />
          <path
            d="M500 20 L500 360"
            stroke="#38bdf8"
            strokeWidth="4"
            strokeDasharray="18 18"
          />
          <path d="M500 20 L250 360" stroke="#7dd3fc" strokeWidth="2" opacity="0.5" />
          <path d="M500 20 L750 360" stroke="#7dd3fc" strokeWidth="2" opacity="0.5" />
          <defs>
            <linearGradient id="roadGrad" x1="500" y1="20" x2="500" y2="360" gradientUnits="userSpaceOnUse">
              <stop stopColor="#0ea5e9" stopOpacity="0.28" />
              <stop offset="1" stopColor="#020617" stopOpacity="0.02" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      <div className="relative z-10 w-full max-w-md">
        {/* Brand header */}
        <div className="mb-7 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 shadow-lg shadow-sky-500/35 ring-1 ring-white/25">
            <Navigation className="h-8 w-8 text-white -rotate-45" />
          </div>
          <h1 className="text-4xl font-black tracking-tight bg-gradient-to-l from-white via-sky-100 to-sky-400 bg-clip-text text-transparent">
            LiveLane
          </h1>
          <p className="mt-1.5 text-sm text-slate-300">
            ניווט חכם בסגנון Waze · עם תצוגת רחוב ויזואלית חיה
          </p>
        </div>

        {/* Auth Card */}
        <div className="glass-dark rounded-3xl p-6 shadow-2xl shadow-black/50">
          <div className="mb-5 grid grid-cols-2 rounded-2xl bg-slate-900/70 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`rounded-xl py-2 text-sm font-bold transition ${
                mode === 'login'
                  ? 'bg-sky-500 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              התחברות
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`rounded-xl py-2 text-sm font-bold transition ${
                mode === 'register'
                  ? 'bg-sky-500 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              הרשמה חדשה
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  שם נהג / כינוי
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="למשל: נדב"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-900/70 py-3 pr-10 pl-3 text-sm text-white placeholder-slate-500 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-500/25"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                כתובת אימייל
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="driver@example.com"
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-900/70 py-3 pr-10 pl-3 text-left text-sm text-white placeholder-slate-500 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-500/25"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                סיסמה
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  dir="ltr"
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-900/70 py-3 pr-10 pl-10 text-left text-sm text-white placeholder-slate-500 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-500/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  aria-label="הצג או הסתר סיסמה"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-sky-400 to-blue-600 py-3 text-sm font-extrabold text-white shadow-lg shadow-sky-500/30 transition hover:brightness-110 active:scale-[0.98]"
            >
              <Sparkles className="h-4 w-4" />
              {mode === 'login' ? 'כניסה ל־LiveLane' : 'יצירת חשבון נהג'}
            </button>
          </form>

          <div className="my-4 flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-slate-700/70" />
            <span>או כניסה מהירה</span>
            <div className="h-px flex-1 bg-slate-700/70" />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onLogin('משתמש Google', 'google.driver@gmail.com', false)}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-white/95 py-2.5 text-xs font-bold text-slate-900 transition hover:bg-white active:scale-[0.98]"
            >
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-[10px] font-black text-white">
                G
              </span>
              כניסה עם Google
            </button>
            <button
              type="button"
              onClick={() => onLogin('נהג אורח', 'guest@livelane.app', true)}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-600/80 bg-slate-800/70 py-2.5 text-xs font-bold text-slate-100 transition hover:bg-slate-700/80 active:scale-[0.98]"
            >
              <Compass className="h-4 w-4 text-sky-400" />
              המשך כאורח
            </button>
          </div>

          <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>שמירה מקומית מאובטחת · מוכן לחיבור Firebase / Google Auth</span>
          </div>
        </div>
      </div>
    </div>
  );
};
