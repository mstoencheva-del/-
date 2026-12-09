import React, { useEffect } from 'react';
import {
  Play,
  Volume2,
  VolumeX,
  Clock,
  BookOpen,
  LogOut,
  ClipboardList,
  UserCog,
  CheckCircle2,
} from 'lucide-react';
import { GameMode, PATIENT_CASES, PatientCase } from '../data/cases';
import { labAudio } from '../utils/audio';
import { LabSessionRecord, StudentProfile } from '../utils/tracking';

interface TitleScreenProps {
  selectedCaseId: string;
  onSelectCase: (caseId: string) => void;
  gameMode: GameMode;
  onSelectMode: (mode: GameMode) => void;
  muted: boolean;
  onToggleMute: () => void;
  onStart: () => void;
  studentProfile: StudentProfile;
  isTeacher: boolean;
  mySessions: LabSessionRecord[];
  modalOpen: boolean;
  onOpenProfileModal: () => void;
  onOpenTeacherDashboard: () => void;
  onSignOut: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedCaseId,
  onSelectCase,
  gameMode,
  onSelectMode,
  muted,
  onToggleMute,
  onStart,
  studentProfile,
  isTeacher,
  mySessions,
  modalOpen,
  onOpenProfileModal,
  onOpenTeacherDashboard,
  onSignOut,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (modalOpen) return;
      if (e.key === 'Enter' || e.key === ' ') {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'BUTTON' || activeTag === 'INPUT') return;
        e.preventDefault();
        labAudio.playClick();
        onStart();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onStart, modalOpen]);

  const bestScoreByCase = mySessions.reduce<Record<string, { score: number; completed: boolean }>>(
    (acc, sess) => {
      if (sess.status !== 'completed' && sess.status !== 'timed_out') return acc;
      const prev = acc[sess.caseId];
      if (!prev || sess.totalScore > prev.score) {
        acc[sess.caseId] = {
          score: sess.totalScore,
          completed: sess.completedCount === 5,
        };
      }
      return acc;
    },
    {},
  );

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#070B10] text-slate-100 select-none">
      {/* Generated Key Art Backdrop with clean fallback gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#070B10] via-[#0E1722] to-[#1A0D14]">
        <img
          src="/src/assets/images/cardio_lab_title_backdrop_1795938362861.jpg"
          alt="Медицинска лаборатория по сърдечносъдова диагностика"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-right opacity-85"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      </div>

      {/* Measured contrast scrim for left typography zone */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(7,11,16,0.97) 0%, rgba(7,11,16,0.90) 42%, rgba(7,11,16,0.45) 72%, rgba(7,11,16,0.22) 100%)',
        }}
      />

      {/* Top right student identity bar, teacher dashboard & audio toggle */}
      <div className="absolute top-5 right-5 z-20 flex flex-wrap items-center justify-end gap-2.5">
        <div className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#0F1722]/95 px-3 py-1.5 text-xs">
          <div className="text-right leading-tight">
            <div className="font-semibold text-slate-100">
              {studentProfile.displayName}
              {studentProfile.className ? ` · ${studentProfile.className}` : ''}
              {studentProfile.studentNumber > 0 ? ` №${studentProfile.studentNumber}` : ''}
            </div>
            <div className="font-mono-tabular text-[11px] text-cyan-400">
              {studentProfile.email}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              labAudio.playClick();
              onOpenProfileModal();
            }}
            title="Редактирай клас и номер"
            aria-label="Редактирай клас и номер"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#15202E] text-slate-300 hover:border-cyan-500 hover:text-white"
          >
            <UserCog className="h-3.5 w-3.5" />
          </button>
        </div>

        {isTeacher && (
          <button
            type="button"
            onClick={() => {
              labAudio.playClick();
              onOpenTeacherDashboard();
            }}
            className="flex h-11 items-center gap-2 rounded-lg border border-cyan-500/60 bg-cyan-950/80 px-4 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-900"
          >
            <ClipboardList className="h-4 w-4 text-cyan-400" />
            <span className="whitespace-nowrap">Дневник на учителя</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            onToggleMute();
          }}
          aria-label={muted ? 'Включи звука' : 'Изключи звука'}
          className="flex h-11 items-center gap-2 rounded-lg border border-slate-700/80 bg-[#0F1722]/90 px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-[#172231] focus-visible:outline-2 focus-visible:outline-cyan-400"
        >
          {muted ? (
            <VolumeX className="h-4 w-4 text-slate-400" />
          ) : (
            <Volume2 className="h-4 w-4 text-cyan-400" />
          )}
          <span className="hidden sm:inline whitespace-nowrap">
            {muted ? 'Без звук' : 'Звук: Вкл.'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            labAudio.playClick();
            onSignOut();
          }}
          aria-label="Изход от профила"
          title="Изход от профила"
          className="flex h-11 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0F1722]/90 px-3.5 text-xs font-medium text-slate-300 transition-colors hover:border-rose-600/70 hover:text-rose-300"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">Изход</span>
        </button>
      </div>

      {/* Left Foreground Editorial & Control Column */}
      <div className="relative z-10 flex h-full max-w-2xl flex-col justify-between px-8 py-8 md:px-14 md:py-10">
        {/* Top Metadata Line (No Pills) */}
        <div className="flex items-center gap-2.5 text-xs font-medium text-slate-400">
          <span>Биология и клинична физиология</span>
          <span aria-hidden="true">·</span>
          <span>5 диагностични станции</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular text-cyan-400">Отчитане @pghtt.net</span>
        </div>

        {/* Center Hero Lockup + Case Selector */}
        <div className="my-auto flex flex-col gap-6 py-4">
          {/* Bespoke Inline SVG Title Lockup */}
          <div>
            <svg
              viewBox="0 0 460 88"
              className="w-full max-w-[440px]"
              role="img"
              aria-label="КардиоЛаб — Сърдечносъдов практикум"
            >
              {/* Stylized ECG wave & heart beat pulse line */}
              <path
                d="M 2 22 L 54 22 L 64 22 L 70 11 L 76 22 L 84 22 L 90 30 L 98 4 L 106 36 L 112 22 L 122 22 L 130 14 L 138 22 L 456 22"
                fill="none"
                stroke="#E11D48"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="98" cy="4" r="3" fill="#06B6D4" />
              <text
                x="0"
                y="72"
                fill="#F8FAFC"
                fontFamily="Manrope, sans-serif"
                fontWeight="800"
                fontSize="44"
                letterSpacing="-0.02em"
              >
                КАРДИОЛАБ
              </text>
            </svg>
            <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-slate-300 md:text-base">
              Интерактивно лабораторно упражнение: микроскопия на кръвни клетки, кръвна картина и
              кръвни групи, измерване на пулс, сфигмоманометър и ЕКГ цикъл.
            </p>
          </div>

          {/* Patient Case Selector */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wide text-slate-400">
                Избери клиничен случай
              </span>
              {studentProfile.completedSessions > 0 && (
                <span className="font-mono-tabular text-xs text-emerald-400">
                  Завършени: {studentProfile.completedSessions} · Най-добър: {studentProfile.bestScore}/500
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {PATIENT_CASES.map((p: PatientCase) => {
                const active = p.id === selectedCaseId;
                const caseStat = bestScoreByCase[p.id];
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      labAudio.playClick();
                      onSelectCase(p.id);
                    }}
                    className={`flex flex-col items-start rounded-lg border p-3 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                      active
                        ? 'border-cyan-500/90 bg-[#13202E] text-white'
                        : 'border-slate-800 bg-[#0D141D]/90 text-slate-300 hover:border-slate-600 hover:bg-[#111B27]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2 text-xs">
                      <span className="font-mono-tabular font-semibold text-cyan-400">{p.code}</span>
                      <span className="text-slate-400">
                        {p.age} г. · {p.sex}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-100">{p.name}</div>
                    <div className="mt-0.5 line-clamp-2 text-xs leading-snug text-slate-400">
                      {p.profileTitle}
                    </div>
                    {caseStat && (
                      <div className="mt-2 flex items-center gap-1 font-mono-tabular text-[11px] font-medium text-emerald-400">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span>Рекорд: {caseStat.score}/500</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mode Selector + Primary CTA */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div
              className="inline-flex rounded-lg border border-slate-800 bg-[#0D141D] p-1"
              role="group"
              aria-label="Режим на работа"
            >
              <button
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  onSelectMode('practice');
                }}
                className={`flex h-10 items-center gap-2 rounded-md px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  gameMode === 'practice'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Практикум</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  onSelectMode('exam');
                }}
                className={`flex h-10 items-center gap-2 rounded-md px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  gameMode === 'exam'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Изпит (8 мин)</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                labAudio.playClick();
                onStart();
              }}
              className="flex h-12 items-center justify-center gap-2.5 rounded-lg bg-rose-600 px-6 text-sm font-semibold text-white transition-transform duration-150 hover:bg-rose-500 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-400 whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Започни упражнението</span>
            </button>
          </div>
        </div>

        {/* Single flat control-hint line */}
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
          <span>Enter Старт</span>
          <span aria-hidden="true">·</span>
          <span>1–5 Смяна на станция</span>
          <span aria-hidden="true">·</span>
          <span>Space Действие (Пулс / Маншет)</span>
          <span aria-hidden="true">·</span>
          <span>Esc Пауза</span>
        </div>
      </div>
    </div>
  );
};
