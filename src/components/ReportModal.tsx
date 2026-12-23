import React, { useState } from 'react';
import { X, Send } from 'lucide-react';
import { REPORT_META } from '../data/routes';
import { ReportType } from '../types';

interface ReportModalProps {
  open: boolean;
  currentStreet: string;
  onClose: () => void;
  onSubmit: (type: ReportType, description: string) => void;
}

const REPORT_TYPES: ReportType[] = ['traffic', 'police', 'accident', 'hazard', 'roadwork'];

export const ReportModal: React.FC<ReportModalProps> = ({
  open,
  currentStreet,
  onClose,
  onSubmit,
}) => {
  const [selected, setSelected] = useState<ReportType>('traffic');
  const [description, setDescription] = useState('');

  if (!open) return null;

  const handleSend = () => {
    onSubmit(selected, description.trim());
    setDescription('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-3 backdrop-blur-sm animate-fade-in">
      <div className="glass-dark w-full max-w-md rounded-3xl p-5 text-white shadow-2xl animate-slide-up">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold">דווח לקהילה</h2>
            <p className="text-xs text-slate-300">מיקום נוכחי: {currentStreet}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
            aria-label="סגור"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {REPORT_TYPES.map((type) => {
            const meta = REPORT_META[type];
            const active = selected === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setSelected(type)}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-3 text-center transition active:scale-95 ${
                  active
                    ? 'border-sky-400 bg-sky-500/20 ring-2 ring-sky-400/40'
                    : 'border-slate-700/80 bg-slate-900/60 hover:bg-slate-800/80'
                }`}
              >
                <span className="text-2xl">{meta.emoji}</span>
                <span className="text-xs font-bold leading-tight">{meta.shortLabel}</span>
                <span className="text-[10px] text-emerald-300">+{meta.points} נק'</span>
              </button>
            );
          })}
        </div>

        <div className="mt-4">
          <label className="mb-1 block text-xs font-medium text-slate-300">
            הערה קצרה לנהגים (אופציונלי)
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="למשל: חסימה בנתיב הימני"
            className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-sky-400"
          />
        </div>

        <button
          type="button"
          onClick={handleSend}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-amber-500 to-orange-500 py-3 text-sm font-extrabold text-white shadow-lg shadow-orange-500/25 transition hover:brightness-110 active:scale-[0.98]"
        >
          <Send className="h-4 w-4" />
          שלח דיווח ({REPORT_META[selected].label})
        </button>
      </div>
    </div>
  );
};
