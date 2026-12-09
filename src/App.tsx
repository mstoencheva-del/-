import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { Check, Pause, Volume2, VolumeX, FileCheck2 } from 'lucide-react';
import {
  GameMode,
  GameState,
  PATIENT_CASES,
  STATION_META,
  StationId,
} from './data/cases';
import { labAudio } from './utils/audio';
import {
  auth,
  isVerifiedPghttUser,
  PGHTT_DOMAIN,
  signInWithPghttGoogle,
  signOutUser,
} from './firebase';
import {
  checkIsTeacher,
  clearLoginSessionFlag,
  createLabSession,
  LabSessionRecord,
  recordStudentLogin,
  StudentProfile,
  subscribeMyProfile,
  subscribeMySessions,
  syncLabSession,
  updateStudentClassInfo,
} from './utils/tracking';
import { AuthGate } from './components/AuthGate';
import { StudentProfileModal } from './components/StudentProfileModal';
import { TeacherDashboard } from './components/TeacherDashboard';
import { TitleScreen } from './components/TitleScreen';
import { PauseModal } from './components/PauseModal';
import { StationResult, SummaryModal } from './components/SummaryModal';
import { StationMicroscope } from './components/StationMicroscope';
import { StationLabTests } from './components/StationLabTests';
import { StationPulse } from './components/StationPulse';
import { StationBloodPressure } from './components/StationBloodPressure';
import { StationHeartECG } from './components/StationHeartECG';

const INITIAL_RESULTS = (): Record<StationId, StationResult> => ({
  1: { completed: false, score: 0, summary: '' },
  2: { completed: false, score: 0, summary: '' },
  3: { completed: false, score: 0, summary: '' },
  4: { completed: false, score: 0, summary: '' },
  5: { completed: false, score: 0, summary: '' },
});

const EXAM_DURATION_SEC = 8 * 60;

export default function App() {
  // Auth & Tracking State
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [domainError, setDomainError] = useState<string | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [isTeacher, setIsTeacher] = useState<boolean>(false);
  const [mySessions, setMySessions] = useState<LabSessionRecord[]>([]);
  const [showProfileModal, setShowProfileModal] = useState<boolean>(false);
  const [showTeacherDashboard, setShowTeacherDashboard] = useState<boolean>(false);

  // Lab Session State
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [selectedCaseId, setSelectedCaseId] = useState<string>(PATIENT_CASES[0].id);
  const [gameMode, setGameMode] = useState<GameMode>('practice');
  const [activeStation, setActiveStation] = useState<StationId>(1);
  const [results, setResults] = useState<Record<StationId, StationResult>>(INITIAL_RESULTS);
  const [sessionKey, setSessionKey] = useState<number>(1);
  const [muted, setMuted] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [timedOut, setTimedOut] = useState<boolean>(false);

  const activeSessionIdRef = useRef<string | null>(null);
  const sessionFinalizedRef = useRef<boolean>(false);
  const resultsRef = useRef<Record<StationId, StationResult>>(results);
  const elapsedRef = useRef<number>(elapsedSeconds);
  const activeStationRef = useRef<StationId>(activeStation);

  resultsRef.current = results;
  elapsedRef.current = elapsedSeconds;
  activeStationRef.current = activeStation;

  const patient =
    PATIENT_CASES.find((p) => p.id === selectedCaseId) || PATIENT_CASES[0];

  // Firebase Auth listener & @pghtt.net domain verification
  useEffect(() => {
    let unsubProfile: (() => void) | undefined;
    let unsubSessions: (() => void) | undefined;
    let cancelled = false;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = undefined;
      }
      if (unsubSessions) {
        unsubSessions();
        unsubSessions = undefined;
      }

      if (!user) {
        if (!cancelled) {
          setAuthUser(null);
          setStudentProfile(null);
          setIsTeacher(false);
          setMySessions([]);
          setShowTeacherDashboard(false);
          setAuthReady(true);
        }
        return;
      }

      if (!isVerifiedPghttUser(user)) {
        const attemptedEmail = user.email || 'неизвестен профил';
        await signOutUser();
        if (!cancelled) {
          setAuthUser(null);
          setStudentProfile(null);
          setIsTeacher(false);
          setDomainError(
            `Профилът "${attemptedEmail}" не принадлежи към училищния домейн @${PGHTT_DOMAIN}. Влезте с Вашия профил @${PGHTT_DOMAIN}.`,
          );
          setAuthReady(true);
        }
        return;
      }

      try {
        setDomainError(null);
        const [profile, teacherFlag] = await Promise.all([
          recordStudentLogin(user),
          checkIsTeacher(user),
        ]);
        if (cancelled) return;

        setAuthUser(user);
        setStudentProfile(profile);
        setIsTeacher(teacherFlag);
        setAuthReady(true);

        unsubProfile = subscribeMyProfile(user.uid, (updated) => {
          if (updated) setStudentProfile(updated);
        });
        unsubSessions = subscribeMySessions(user.uid, (sessList) => {
          setMySessions(sessList);
        });
      } catch (err) {
        console.error('Auth/profile initialization error:', err);
        if (!cancelled) {
          setAuthReady(true);
        }
      }
    });

    return () => {
      cancelled = true;
      unsubAuth();
      if (unsubProfile) unsubProfile();
      if (unsubSessions) unsubSessions();
    };
  }, []);

  const handleSignIn = useCallback(async () => {
    setDomainError(null);
    await signInWithPghttGoogle();
  }, []);

  const handleSignOut = useCallback(async () => {
    if (authUser) {
      clearLoginSessionFlag(authUser.uid);
    }
    activeSessionIdRef.current = null;
    sessionFinalizedRef.current = false;
    setGameState('TITLE_MENU');
    await signOutUser();
  }, [authUser]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      labAudio.setMuted(next);
      return next;
    });
  }, []);

  const finalizeCurrentSession = useCallback(
    async (status: 'completed' | 'timed_out' | 'abandoned') => {
      const sessionId = activeSessionIdRef.current;
      if (!sessionId || sessionFinalizedRef.current || !studentProfile) return;
      sessionFinalizedRef.current = true;
      try {
        await syncLabSession(sessionId, studentProfile, patient, gameMode, {
          status,
          activeStation: activeStationRef.current,
          results: resultsRef.current,
          elapsedSeconds: elapsedRef.current,
        });
      } catch (err) {
        console.error('Failed to finalize lab session:', err);
      }
    },
    [studentProfile, patient, gameMode],
  );

  const startSession = useCallback(async () => {
    if (!studentProfile) return;

    if (activeSessionIdRef.current && !sessionFinalizedRef.current) {
      await finalizeCurrentSession('abandoned');
    }

    const freshResults = INITIAL_RESULTS();
    setResults(freshResults);
    setActiveStation(1);
    setElapsedSeconds(0);
    setTimedOut(false);
    setSessionKey((k) => k + 1);
    sessionFinalizedRef.current = false;
    activeSessionIdRef.current = null;
    setGameState('PLAYING');

    try {
      const newSessionId = await createLabSession(studentProfile, patient, gameMode);
      activeSessionIdRef.current = newSessionId;
    } catch (err) {
      console.error('Failed to create lab session:', err);
    }
  }, [studentProfile, patient, gameMode, finalizeCurrentSession]);

  // Active lab timer (elapsed time & exam countdown)
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        elapsedRef.current = next;
        if (gameMode === 'exam' && next >= EXAM_DURATION_SEC) {
          setTimedOut(true);
          setGameState('ROUND_SUMMARY');
          void finalizeCurrentSession('timed_out');
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [gameState, gameMode, finalizeCurrentSession]);

  // Periodic live progress heartbeat every 25 seconds while playing
  useEffect(() => {
    if (gameState !== 'PLAYING' || !studentProfile) return;
    const id = window.setInterval(() => {
      const sessionId = activeSessionIdRef.current;
      if (!sessionId || sessionFinalizedRef.current) return;
      void syncLabSession(sessionId, studentProfile, patient, gameMode, {
        status: 'in_progress',
        activeStation: activeStationRef.current,
        results: resultsRef.current,
        elapsedSeconds: elapsedRef.current,
      });
    }, 25000);
    return () => window.clearInterval(id);
  }, [gameState, studentProfile, patient, gameMode]);

  // Global keyboard shortcuts: 1-5 station switch, Esc pause
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showTeacherDashboard || showProfileModal) return;
      if (gameState === 'PLAYING') {
        if (e.key === 'Escape') {
          e.preventDefault();
          labAudio.playClick();
          setGameState('PAUSED');
          return;
        }
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (['1', '2', '3', '4', '5'].includes(e.key)) {
          labAudio.playClick();
          setActiveStation(Number(e.key) as StationId);
        }
      } else if (gameState === 'PAUSED' && e.key === 'Escape') {
        e.preventDefault();
        labAudio.playClick();
        setGameState('PLAYING');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [gameState, showTeacherDashboard, showProfileModal]);

  const handleStationComplete = (stationId: StationId, result: StationResult) => {
    const nextResults: Record<StationId, StationResult> = {
      ...resultsRef.current,
      [stationId]: result,
    };
    resultsRef.current = nextResults;
    setResults(nextResults);

    const sessionId = activeSessionIdRef.current;
    if (sessionId && !sessionFinalizedRef.current && studentProfile) {
      void syncLabSession(sessionId, studentProfile, patient, gameMode, {
        status: 'in_progress',
        activeStation: activeStationRef.current,
        results: nextResults,
        elapsedSeconds: elapsedRef.current,
      });
    }
  };

  const handleOpenSummary = () => {
    setGameState('ROUND_SUMMARY');
    void finalizeCurrentSession('completed');
  };

  const handleExitToTitle = () => {
    if (!sessionFinalizedRef.current) {
      const allDone = (Object.values(resultsRef.current) as StationResult[]).every(
        (r) => r.completed,
      );
      void finalizeCurrentSession(allDone ? 'completed' : 'abandoned');
    }
    setGameState('TITLE_MENU');
  };

  // Gate until authenticated with verified @pghtt.net account
  if (!authReady || !authUser || !studentProfile) {
    return (
      <AuthGate
        loading={!authReady}
        domainError={domainError}
        onSignIn={handleSignIn}
      />
    );
  }

  if (showTeacherDashboard && isTeacher) {
    return <TeacherDashboard onClose={() => setShowTeacherDashboard(false)} />;
  }

  if (gameState === 'TITLE_MENU') {
    return (
      <>
        <TitleScreen
          selectedCaseId={selectedCaseId}
          onSelectCase={setSelectedCaseId}
          gameMode={gameMode}
          onSelectMode={setGameMode}
          muted={muted}
          onToggleMute={handleToggleMute}
          onStart={() => {
            void startSession();
          }}
          studentProfile={studentProfile}
          isTeacher={isTeacher}
          mySessions={mySessions}
          modalOpen={showProfileModal}
          onOpenProfileModal={() => setShowProfileModal(true)}
          onOpenTeacherDashboard={() => setShowTeacherDashboard(true)}
          onSignOut={() => {
            void handleSignOut();
          }}
        />
        {showProfileModal && (
          <StudentProfileModal
            profile={studentProfile}
            onSave={async (displayName, className, studentNumber) => {
              await updateStudentClassInfo(
                studentProfile.uid,
                displayName,
                className,
                studentNumber,
              );
            }}
            onClose={() => setShowProfileModal(false)}
          />
        )}
      </>
    );
  }

  const totalScore = (Object.values(results) as StationResult[]).reduce(
    (sum, r) => sum + r.score,
    0,
  );
  const completedCount = (Object.values(results) as StationResult[]).filter(
    (r) => r.completed,
  ).length;

  const displayTimeSec =
    gameMode === 'exam' ? Math.max(0, EXAM_DURATION_SEC - elapsedSeconds) : elapsedSeconds;
  const mins = Math.floor(displayTimeSec / 60);
  const secs = displayTimeSec % 60;
  const timeFormatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#070B10] text-slate-100">
      {/* Compact Perimeter HUD */}
      <header className="pointer-events-none flex shrink-0 items-center justify-between gap-4 border-b border-slate-800/90 bg-[#0A1018] px-4 py-2">
        {/* Left: Active Patient & Student Identification */}
        <div className="pointer-events-auto flex items-center gap-3 min-w-0">
          <div className="font-display text-sm font-extrabold tracking-tight text-white whitespace-nowrap">
            КАРДИОЛАБ
          </div>
          <span className="text-slate-600" aria-hidden="true">
            |
          </span>
          <div className="truncate text-xs text-slate-300">
            <span className="font-mono-tabular font-semibold text-cyan-400">{patient.code}</span>{' '}
            <span className="hidden sm:inline">
              · {patient.name} ({patient.age} г.)
            </span>
            <span className="hidden lg:inline text-slate-500">
              {' '}
              · Ученик: {studentProfile.displayName}
            </span>
          </div>
        </div>

        {/* Center: 5 Interactive Station Stepper Buttons */}
        <nav
          className="pointer-events-auto hidden items-center gap-1 rounded-lg border border-slate-800 bg-[#0D1520] p-1 xl:flex"
          aria-label="Станции на упражнението"
        >
          {STATION_META.map((st) => {
            const active = activeStation === st.id;
            const done = results[st.id].completed;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  setActiveStation(st.id);
                }}
                className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-cyan-600 text-white'
                    : done
                      ? 'text-emerald-300 hover:bg-slate-800'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {done ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <span className="font-mono-tabular text-[11px] opacity-75">{st.id}.</span>
                )}
                <span>{st.shortTitle}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Tabular Score, Timer, Report, Mute & Pause */}
        <div className="pointer-events-auto flex items-center gap-2.5 shrink-0">
          <div className="hidden items-center gap-2 text-xs md:flex">
            <span className="text-slate-400">Точки:</span>
            <span className="font-mono-tabular font-bold text-white">{totalScore}/500</span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span
              className={`font-mono-tabular font-semibold ${
                gameMode === 'exam' && displayTimeSec <= 60 ? 'text-rose-400' : 'text-slate-300'
              }`}
            >
              {timeFormatted}
            </span>
          </div>

          {completedCount === 5 && (
            <button
              type="button"
              onClick={() => {
                labAudio.playClick();
                handleOpenSummary();
              }}
              className="flex h-8 items-center gap-1.5 rounded-md bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              <span>Протокол</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Включи звука' : 'Изключи звука'}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-800 bg-[#0F1722] text-slate-300 hover:border-slate-600 hover:text-white"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-slate-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-cyan-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              labAudio.playClick();
              setGameState('PAUSED');
            }}
            aria-label="Пауза"
            className="flex h-8 items-center gap-1.5 rounded-md border border-slate-800 bg-[#0F1722] px-2.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white"
          >
            <Pause className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Пауза</span>
          </button>
        </div>
      </header>

      {/* Compact Mobile/Tablet Station Selector Strip (visible below xl) */}
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-800 bg-[#090F17] px-3 py-1.5 xl:hidden">
        {STATION_META.map((st) => {
          const active = activeStation === st.id;
          const done = results[st.id].completed;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => {
                labAudio.playClick();
                setActiveStation(st.id);
              }}
              className={`flex h-8 shrink-0 items-center gap-1.5 rounded px-2.5 text-xs font-medium whitespace-nowrap ${
                active
                  ? 'bg-cyan-600 text-white'
                  : done
                    ? 'bg-emerald-950/40 text-emerald-300'
                    : 'bg-[#101824] text-slate-400'
              }`}
            >
              <span>
                {st.id}. {st.shortTitle}
              </span>
              {done && <Check className="h-3 w-3" />}
            </button>
          );
        })}
      </div>

      {/* Main Active Lab Stage */}
      <main key={sessionKey} className="flex-1 overflow-y-auto p-3 md:p-4">
        <div className="mx-auto h-full max-w-[1440px]">
          <div className={activeStation === 1 ? 'h-full' : 'hidden'}>
            <StationMicroscope
              patient={patient}
              savedResult={results[1]}
              onComplete={(r) => handleStationComplete(1, r)}
              onNextStation={() => setActiveStation(2)}
            />
          </div>
          <div className={activeStation === 2 ? 'h-full' : 'hidden'}>
            <StationLabTests
              patient={patient}
              savedResult={results[2]}
              onComplete={(r) => handleStationComplete(2, r)}
              onNextStation={() => setActiveStation(3)}
            />
          </div>
          <div className={activeStation === 3 ? 'h-full' : 'hidden'}>
            <StationPulse
              patient={patient}
              savedResult={results[3]}
              isActive={gameState === 'PLAYING' && activeStation === 3}
              onComplete={(r) => handleStationComplete(3, r)}
              onNextStation={() => setActiveStation(4)}
            />
          </div>
          <div className={activeStation === 4 ? 'h-full' : 'hidden'}>
            <StationBloodPressure
              patient={patient}
              savedResult={results[4]}
              isActive={gameState === 'PLAYING' && activeStation === 4}
              onComplete={(r) => handleStationComplete(4, r)}
              onNextStation={() => setActiveStation(5)}
            />
          </div>
          <div className={activeStation === 5 ? 'h-full' : 'hidden'}>
            <StationHeartECG
              patient={patient}
              savedResult={results[5]}
              isActive={gameState === 'PLAYING' && activeStation === 5}
              onComplete={(r) => handleStationComplete(5, r)}
              onFinishLab={handleOpenSummary}
            />
          </div>
        </div>
      </main>

      {gameState === 'PAUSED' && (
        <PauseModal
          onResume={() => setGameState('PLAYING')}
          onRestart={() => {
            void startSession();
          }}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {gameState === 'ROUND_SUMMARY' && (
        <SummaryModal
          patient={patient}
          results={results}
          elapsedSeconds={elapsedSeconds}
          timedOut={timedOut}
          onPlayAgain={() => {
            void startSession();
          }}
          onBackToTitle={handleExitToTitle}
        />
      )}
    </div>
  );
}
