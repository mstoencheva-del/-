import React from 'react';
import { Award, CheckCircle2, RotateCcw, Home, AlertCircle } from 'lucide-react';
import { PatientCase, STATION_META, StationId } from '../data/cases';
import { labAudio } from '../utils/audio';

export interface StationResult {
  completed: boolean;
  score: number;
  summary: string;
  recordedValue?: string;
}

interface SummaryModalProps {
  patient: PatientCase;
  results: Record<StationId, StationResult>;
  elapsedSeconds: number;
  timedOut?: boolean;
  onPlayAgain: () => void;
  onBackToTitle: () => void;
}

function getBulgarianGrade(pct: number): { label: string; numeric: string; tone: string } {
  if (pct >= 90) return { label: 'Отличен', numeric: '6.00', tone: 'text-emerald-400' };
  if (pct >= 75) return { label: 'Много добър', numeric: '5.00', tone: 'text-cyan-400' };
  if (pct >= 60) return { label: 'Добър', numeric: '4.00', tone: 'text-amber-400' };
  if (pct >= 45) return { label: 'Среден', numeric: '3.00', tone: 'text-amber-500' };
  return { label: 'Има нужда от преговор', numeric: '2.00', tone: 'text-rose-400' };
}

export const SummaryModal: React.FC<SummaryModalProps> = ({
  patient,
  results,
  elapsedSeconds,
  timedOut,
  onPlayAgain,
  onBackToTitle,
}) => {
  const totalScore = (Object.values(results) as StationResult[]).reduce(
    (sum, r) => sum + r.score,
    0,
  );
  const maxScore = 500;
  const pct = Math.round((totalScore / maxScore) * 100);
  const grade = getBulgarianGrade(pct);

  const mins = Math.floor(elapsedSeconds / 60);
  const secs = elapsedSeconds % 60;
  const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="summary-title"
    >
      <div className="my-auto w-full max-w-3xl rounded-xl border border-slate-700 bg-[#0E1621] p-6 md:p-8 text-slate-100">
        {/* Header */}
        <div className="flex flex-col gap-4 border-b border-slate-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>Лабораторен протокол</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-cyan-400">{patient.code}</span>
              <span aria-hidden="true">·</span>
              <span>
                {patient.name}, {patient.age} г.
              </span>
            </div>
            <h2 id="summary-title" className="mt-1 font-display text-2xl font-bold text-white">
              {timedOut ? 'Времето за изпита изтече' : 'Упражнението е завършено'}
            </h2>
          </div>

          <div className="flex items-center gap-4 rounded-lg border border-slate-800 bg-[#131E2C] px-4 py-3">
            <Award className={`h-8 w-8 shrink-0 ${grade.tone}`} />
            <div>
              <div className="text-xs text-slate-400">Оценка и точки</div>
              <div className="flex items-baseline gap-2">
                <span className={`font-display text-xl font-bold ${grade.tone}`}>
                  {grade.label} ({grade.numeric})
                </span>
                <span className="font-mono-tabular text-sm text-slate-300">
                  {totalScore}/{maxScore} т.
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Station breakdown table */}
        <div className="mt-5 flex flex-col gap-2.5">
          {STATION_META.map((station) => {
            const res = results[station.id];
            return (
              <div
                key={station.id}
                className="flex flex-col justify-between gap-2 rounded-lg border border-slate-800 bg-[#121B27] px-4 py-3 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3">
                  {res.completed ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  )}
                  <div>
                    <div className="text-sm font-semibold text-slate-100">{station.fullTitle}</div>
                    <div className="text-xs text-slate-400">
                      {res.summary || 'Станцията не е завършена'}
                      {res.recordedValue ? ` · Записано: ${res.recordedValue}` : ''}
                    </div>
                  </div>
                </div>
                <div className="font-mono-tabular shrink-0 text-sm font-semibold text-cyan-400">
                  {res.score} / {station.maxPoints} т.
                </div>
              </div>
            );
          })}
        </div>

        {/* Clinical Patient Summary */}
        <div className="mt-5 grid grid-cols-2 gap-3 rounded-lg border border-slate-800 bg-[#0B1119] p-4 sm:grid-cols-4">
          <div>
            <div className="text-xs text-slate-400">Кръвна група</div>
            <div className="mt-0.5 font-mono-tabular text-sm font-semibold text-white">
              {patient.bloodGroup.label}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Пулс в покой</div>
            <div className="mt-0.5 font-mono-tabular text-sm font-semibold text-white">
              {patient.pulseRestBpm} уд/мин
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Реално АН</div>
            <div className="mt-0.5 font-mono-tabular text-sm font-semibold text-white">
              {patient.systolicMmHg}/{patient.diastolicMmHg} mmHg
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Време</div>
            <div className="mt-0.5 font-mono-tabular text-sm font-semibold text-white">
              {timeStr}
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => {
              labAudio.playClick();
              onBackToTitle();
            }}
            className="flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#15202E] px-5 text-sm font-medium text-slate-200 transition-colors hover:bg-[#1D2B3D] whitespace-nowrap"
          >
            <Home className="h-4 w-4" />
            <span>Избор на пациент</span>
          </button>

          <button
            type="button"
            onClick={() => {
              labAudio.playClick();
              onPlayAgain();
            }}
            className="flex h-11 items-center justify-center gap-2 rounded-lg bg-rose-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-rose-500 whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Ново упражнение</span>
          </button>
        </div>
      </div>
    </div>
  );
};
