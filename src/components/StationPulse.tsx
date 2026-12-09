import React, { useEffect, useRef, useState } from 'react';
import { Activity, Play, RotateCcw, CheckCircle2, ArrowRight, HeartPulse } from 'lucide-react';
import { PatientCase } from '../data/cases';
import { labAudio } from '../utils/audio';
import { StationResult } from './SummaryModal';

interface StationPulseProps {
  patient: PatientCase;
  savedResult: StationResult;
  isActive: boolean;
  onComplete: (result: StationResult) => void;
  onNextStation: () => void;
}

type StressStage = 'rest' | 'exercise' | 'recovery';

export const StationPulse: React.FC<StationPulseProps> = ({
  patient,
  savedResult,
  isActive,
  onComplete,
  onNextStation,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [palpating, setPalpating] = useState<boolean>(true);
  const [stressStage, setStressStage] = useState<StressStage>('rest');
  const [testedStages, setTestedStages] = useState<Record<StressStage, boolean>>({
    rest: true,
    exercise: false,
    recovery: false,
  });

  // 15-second stopwatch challenge
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [timeLeft, setTimeLeft] = useState<number>(15.0);
  const [tapCount, setTapCount] = useState<number>(0);
  const [userBpmInput, setUserBpmInput] = useState<string>('');
  const [evalIdx, setEvalIdx] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState<boolean>(savedResult.completed);

  const activeBpm =
    stressStage === 'rest'
      ? patient.pulseRestBpm
      : stressStage === 'exercise'
        ? patient.pulseExerciseBpm
        : patient.pulseRecoveryBpm;

  const simRef = useRef<{
    bpm: number;
    palpating: boolean;
    beatPhase: number;
    pulseFlash: number;
    waveHistory: number[];
  }>({
    bpm: activeBpm,
    palpating: true,
    beatPhase: 0,
    pulseFlash: 0,
    waveHistory: new Array(220).fill(0),
  });

  useEffect(() => {
    simRef.current.bpm = activeBpm;
  }, [activeBpm]);

  useEffect(() => {
    simRef.current.palpating = palpating;
  }, [palpating]);

  // 15s Stopwatch interval
  useEffect(() => {
    if (!timerRunning) return;
    const start = performance.now();
    const duration = 15000;
    const id = window.setInterval(() => {
      const elapsed = performance.now() - start;
      const rem = Math.max(0, (duration - elapsed) / 1000);
      setTimeLeft(rem);
      if (rem <= 0) {
        setTimerRunning(false);
        labAudio.playSuccess();
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  // Spacebar shortcut for marking pulse tap while stopwatch is running
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && timerRunning) {
        e.preventDefault();
        setTapCount((c) => c + 1);
        labAudio.playClick();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [timerRunning, isActive]);

  // 60fps Canvas Loop for Wrist Radial Artery + Plethysmograph Wave
  useEffect(() => {
    if (!isActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTime = performance.now();

    const render = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (
        canvas.width !== Math.floor(rect.width * dpr) ||
        canvas.height !== Math.floor(rect.height * dpr)
      ) {
        canvas.width = Math.floor(rect.width * dpr);
        canvas.height = Math.floor(rect.height * dpr);
      }

      const w = canvas.width;
      const h = canvas.height;
      const sim = simRef.current;

      // Advance cardiac phase
      const beatsPerSec = sim.bpm / 60;
      const prevPhase = sim.beatPhase;
      sim.beatPhase = (sim.beatPhase + beatsPerSec * dt) % 1;

      // Beat trigger at phase wrap
      if (sim.beatPhase < prevPhase) {
        sim.pulseFlash = 1.0;
        if (sim.palpating) {
          labAudio.playPulseBeat();
        }
      }
      sim.pulseFlash = Math.max(0, sim.pulseFlash - dt * 3.8);

      // Compute arterial plethysmograph sample (systolic peak + dicrotic notch)
      const p = sim.beatPhase;
      let amp = 0;
      if (p < 0.16) {
        amp = Math.sin((p / 0.16) * Math.PI) * 0.95;
      } else if (p >= 0.16 && p < 0.32) {
        amp = Math.sin(((p - 0.16) / 0.16) * Math.PI) * 0.36;
      } else {
        amp = Math.max(0, (1 - p) * 0.08);
      }
      if (!sim.palpating) amp *= 0.05;

      sim.waveHistory.push(amp);
      if (sim.waveHistory.length > 240) sim.waveHistory.shift();

      // Draw Background
      ctx.fillStyle = '#070B10';
      ctx.fillRect(0, 0, w, h);

      // Top section: Anatomical Wrist & Radial Artery Palpation Zone
      const topH = h * 0.46;
      ctx.save();
      ctx.fillStyle = '#0B121B';
      ctx.fillRect(0, 0, w, topH);

      // Wrist silhouette & radius bone guide
      const wristY = topH * 0.54;
      ctx.fillStyle = '#1B2533';
      ctx.beginPath();
      ctx.roundRect(w * 0.12, wristY - 38 * dpr, w * 0.76, 76 * dpr, 28 * dpr);
      ctx.fill();
      ctx.strokeStyle = '#2B3A4E';
      ctx.lineWidth = 1.5 * dpr;
      ctx.stroke();

      // Radial artery line pulsing with blood wave
      const arteryWidth = (5 + sim.pulseFlash * 4.5) * dpr;
      ctx.strokeStyle = sim.palpating ? '#E11D48' : '#7F1D1D';
      ctx.lineWidth = arteryWidth;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(w * 0.16, wristY + 8 * dpr);
      ctx.lineTo(w * 0.82, wristY + 8 * dpr);
      ctx.stroke();

      // Palpation pressure point ring
      const px = w * 0.62;
      const py = wristY + 8 * dpr;
      if (sim.palpating && sim.pulseFlash > 0.05) {
        ctx.beginPath();
        ctx.arc(px, py, (14 + (1 - sim.pulseFlash) * 26) * dpr, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(225, 29, 72, ${sim.pulseFlash * 0.65})`;
        ctx.lineWidth = 2 * dpr;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(px, py, 14 * dpr, 0, Math.PI * 2);
      ctx.fillStyle = sim.palpating ? 'rgba(6, 182, 212, 0.25)' : 'rgba(100, 116, 139, 0.2)';
      ctx.fill();
      ctx.strokeStyle = sim.palpating ? '#06B6D4' : '#64748B';
      ctx.lineWidth = 2 * dpr;
      ctx.stroke();

      // Labels on anatomical view
      ctx.fillStyle = '#94A3B8';
      ctx.font = `${11 * dpr}px "IBM Plex Sans", sans-serif`;
      ctx.fillText('Лъчева артерия (a. radialis)', w * 0.16, wristY - 16 * dpr);
      ctx.fillStyle = sim.palpating ? '#22D3EE' : '#94A3B8';
      ctx.fillText(
        sim.palpating ? 'Палпация активна' : 'Палпацията е спряна',
        px - 44 * dpr,
        py - 22 * dpr,
      );
      ctx.restore();

      // Divider
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 1 * dpr;
      ctx.beginPath();
      ctx.moveTo(0, topH);
      ctx.lineTo(w, topH);
      ctx.stroke();

      // Bottom section: Live PPG Plethysmograph Oscilloscope
      const botTop = topH + 10 * dpr;
      const botH = h - botTop - 10 * dpr;

      // Grid lines
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.7)';
      ctx.lineWidth = 1 * dpr;
      const step = 32 * dpr;
      for (let gx = 0; gx < w; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, topH);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = topH; gy < h; gy += step) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      // Waveform line
      const baseline = botTop + botH * 0.8;
      const maxH = botH * 0.65;
      ctx.beginPath();
      const len = sim.waveHistory.length;
      for (let i = 0; i < len; i++) {
        const vx = (i / (len - 1)) * w;
        const vy = baseline - sim.waveHistory[i] * maxH;
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.strokeStyle = '#06B6D4';
      ctx.lineWidth = 2.4 * dpr;
      ctx.stroke();

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [isActive]);

  const handleStartStopwatch = () => {
    labAudio.playClick();
    setStressStage('rest');
    setPalpating(true);
    setTapCount(0);
    setTimeLeft(15.0);
    setTimerRunning(true);
  };

  const handleStageSwitch = (stage: StressStage) => {
    labAudio.playClick();
    setStressStage(stage);
    setTestedStages((prev) => ({ ...prev, [stage]: true }));
  };

  const parsedUserBpm = Number(userBpmInput);
  const canSubmit =
    userBpmInput.trim() !== '' &&
    !Number.isNaN(parsedUserBpm) &&
    parsedUserBpm > 25 &&
    testedStages.exercise &&
    testedStages.recovery &&
    evalIdx !== null;

  const handleSubmit = () => {
    const diff = Math.abs(parsedUserBpm - patient.pulseRestBpm);
    let measurePts = 0;
    if (diff <= 4) measurePts = 45;
    else if (diff <= 10) measurePts = 30;
    else if (diff <= 18) measurePts = 15;

    const stressPts = testedStages.exercise && testedStages.recovery ? 25 : 10;
    const theoryPts = evalIdx === patient.correctPulseEvaluationIdx ? 30 : 0;
    const total = Math.min(100, measurePts + stressPts + theoryPts);

    labAudio.playComplete();
    setSubmitted(true);
    onComplete({
      completed: true,
      score: total,
      summary: `Измерен пулс: ${parsedUserBpm} уд/мин (реален ${patient.pulseRestBpm}) · Проба на Мартине: завършена`,
      recordedValue: `${parsedUserBpm} уд/мин`,
    });
  };

  return (
    <div className="grid h-full grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Radial Artery Palpation & Live PPG Oscilloscope */}
      <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0D141D] p-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-base font-bold text-white">
              Палпация на артериален пулс и фотоплетизмограма
            </h2>
            <p className="text-xs text-slate-400">
              Слушайте и наблюдавайте пулсовата вълна на лъчевата артерия, пребройте ударите за 15 s.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              labAudio.playClick();
              setPalpating((p) => !p);
            }}
            className={`h-9 rounded-md border px-3 text-xs font-medium transition-colors ${
              palpating
                ? 'border-cyan-500 bg-cyan-950/50 text-cyan-300'
                : 'border-slate-700 bg-[#131E2C] text-slate-400'
            }`}
          >
            {palpating ? 'Палпация: Активна' : 'Палпация: Пауза'}
          </button>
        </div>

        <div className="relative my-3 flex-1 min-h-[290px] overflow-hidden rounded-lg border border-slate-800 bg-[#070B10]">
          <canvas ref={canvasRef} className="h-full w-full" />

          {/* Clean top-right condition label */}
          <div className="pointer-events-none absolute top-3 right-3 text-right">
            <div className="text-[11px] text-slate-400">Режим на пробата</div>
            <div className="font-mono-tabular text-xs font-semibold text-white">
              {stressStage === 'rest'
                ? 'Покой'
                : stressStage === 'exercise'
                  ? 'Натоварване (20 клякания)'
                  : 'Възстановяване (3-та мин)'}
            </div>
          </div>
        </div>

        {/* 15s Stopwatch & Tap Counter Bar */}
        <div className="grid grid-cols-1 gap-3 border-t border-slate-800 pt-3 sm:grid-cols-3">
          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#090F17] px-3.5 py-2.5">
            <div>
              <div className="text-[11px] text-slate-400">Хронометър (15 s)</div>
              <div className="font-mono-tabular text-xl font-bold text-white">
                {timeLeft.toFixed(1)} <span className="text-xs font-normal text-slate-400">s</span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleStartStopwatch}
              className="flex h-10 items-center gap-1.5 rounded-md bg-cyan-600 px-3 text-xs font-semibold text-white hover:bg-cyan-500"
            >
              {timerRunning ? <RotateCcw className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
              <span>{timerRunning ? 'Рестарт' : 'Старт 15s'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#090F17] px-3.5 py-2.5">
            <div>
              <div className="text-[11px] text-slate-400">Отчетени удари</div>
              <div className="font-mono-tabular text-xl font-bold text-rose-400">
                {tapCount}{' '}
                <span className="text-xs font-normal text-slate-400">
                  (×4 = {tapCount * 4})
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                labAudio.playClick();
                setTapCount((c) => c + 1);
              }}
              className="flex h-10 items-center gap-1.5 rounded-md border border-rose-600/70 bg-rose-950/50 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-900/60"
            >
              <HeartPulse className="h-4 w-4" />
              <span>Удар (Space)</span>
            </button>
          </div>

          <div className="flex flex-col justify-center rounded-lg border border-slate-800 bg-[#090F17] px-3.5 py-2">
            <label htmlFor="bpm-input" className="text-[11px] text-slate-400">
              Запишете пулс в покой (уд/мин)
            </label>
            <div className="mt-1 flex items-center gap-2">
              <input
                id="bpm-input"
                type="number"
                min={30}
                max={220}
                disabled={submitted}
                value={userBpmInput}
                onChange={(e) => setUserBpmInput(e.target.value)}
                placeholder="напр. 72"
                className="h-9 w-full rounded border border-slate-700 bg-[#0F1722] px-2.5 font-mono-tabular text-sm font-bold text-white focus:border-cyan-500 focus:outline-none"
              />
              {tapCount > 0 && !submitted && (
                <button
                  type="button"
                  onClick={() => {
                    labAudio.playClick();
                    setUserBpmInput(String(tapCount * 4));
                  }}
                  className="h-9 shrink-0 rounded border border-slate-700 bg-[#15202E] px-2.5 text-xs text-cyan-300 hover:border-cyan-500"
                >
                  Попълни
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right: Functional Stress Test (Проба на Мартине) & Interpretation */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D141D] p-4 lg:col-span-5">
        <div className="flex flex-col gap-4">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="font-display text-base font-bold text-white">
              Функционална проба (Проба на Мартине)
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Изследвайте как се променя сърдечната честота при физическо натоварване и възстановяване.
            </p>
          </div>

          {/* 3-stage interactive selector */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { key: 'rest', title: '1. Покой', bpm: patient.pulseRestBpm },
                { key: 'exercise', title: '2. 20 клякания', bpm: patient.pulseExerciseBpm },
                { key: 'recovery', title: '3. След 3 мин', bpm: patient.pulseRecoveryBpm },
              ] as const
            ).map((st) => {
              const active = stressStage === st.key;
              const unlocked = testedStages[st.key];
              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => handleStageSwitch(st.key)}
                  className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors ${
                    active
                      ? 'border-cyan-500 bg-cyan-950/40 text-white'
                      : 'border-slate-800 bg-[#121C28] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span className="text-xs font-semibold">{st.title}</span>
                  <span className="mt-1 font-mono-tabular text-base font-bold text-cyan-400">
                    {unlocked ? `${st.bpm} уд/мин` : '— уд/мин'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Visual Bar Comparison of HR response */}
          <div className="rounded-lg border border-slate-800 bg-[#0A1018] p-3.5">
            <div className="mb-2.5 flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-rose-400" />
                <span>Динамика на сърдечната честота</span>
              </span>
              <span className="font-mono-tabular">уд/мин</span>
            </div>
            <div className="flex flex-col gap-2.5">
              {(
                [
                  { key: 'rest', label: 'Покой', val: patient.pulseRestBpm, color: 'bg-cyan-500' },
                  {
                    key: 'exercise',
                    label: 'Натоварване',
                    val: patient.pulseExerciseBpm,
                    color: 'bg-rose-500',
                  },
                  {
                    key: 'recovery',
                    label: 'Възстановяване',
                    val: patient.pulseRecoveryBpm,
                    color: 'bg-emerald-500',
                  },
                ] as const
              ).map((bar) => {
                const visible = testedStages[bar.key];
                const widthPct = visible ? Math.min(100, Math.round((bar.val / 170) * 100)) : 0;
                return (
                  <div key={bar.key} className="flex items-center gap-3 text-xs">
                    <div className="w-28 shrink-0 text-slate-300">{bar.label}</div>
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-all duration-300 ${bar.color}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <div className="w-12 text-right font-mono-tabular font-semibold text-white">
                      {visible ? bar.val : '—'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Physiological interpretation question */}
          <div className="border-t border-slate-800 pt-3">
            <div className="text-xs font-semibold text-rose-400">
              Оценка на сърдечната адаптация
            </div>
            <p className="mt-1 text-sm font-medium text-slate-100">
              {patient.pulseEvaluationQuestion}
            </p>
            <div className="mt-2 flex flex-col gap-1.5">
              {patient.pulseEvaluationOptions.map((opt, idx) => {
                const active = evalIdx === idx;
                const isCorrect = idx === patient.correctPulseEvaluationIdx;
                let cls = 'border-slate-800 bg-[#121C28] text-slate-300 hover:border-slate-600';
                if (submitted && isCorrect) {
                  cls = 'border-emerald-600 bg-emerald-950/40 text-emerald-200';
                } else if (submitted && active && !isCorrect) {
                  cls = 'border-rose-600 bg-rose-950/40 text-rose-200';
                } else if (active) {
                  cls = 'border-cyan-500 bg-cyan-950/40 text-white';
                }

                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={submitted}
                    onClick={() => {
                      labAudio.playClick();
                      setEvalIdx(idx);
                    }}
                    className={`min-h-[42px] rounded-lg border px-3 py-2 text-left text-xs leading-snug transition-colors ${cls}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="border-t border-slate-800 pt-3">
          {!submitted ? (
            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleSubmit}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {canSubmit
                  ? 'Потвърди измерването на пулса'
                  : 'Измерете пулса, тествайте 3-те фази и отговорете'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                labAudio.playClick();
                onNextStation();
              }}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-cyan-500"
            >
              <span>Към Станция 4: Кръвно налягане</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
