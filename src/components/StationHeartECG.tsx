import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Pause, Play, Volume2, RotateCcw, Award } from 'lucide-react';
import {
  CIRCULATION_SEQUENCE,
  CirculationNode,
  ECG_PHASE_QUESTIONS,
  PatientCase,
} from '../data/cases';
import { labAudio } from '../utils/audio';
import { StationResult } from './SummaryModal';

interface StationHeartECGProps {
  patient: PatientCase;
  savedResult: StationResult;
  isActive: boolean;
  onComplete: (result: StationResult) => void;
  onFinishLab: () => void;
}

export const StationHeartECG: React.FC<StationHeartECGProps> = ({
  patient,
  savedResult,
  isActive,
  onComplete,
  onFinishLab,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [ecgPaused, setEcgPaused] = useState<boolean>(false);
  const [heartAudioOn, setHeartAudioOn] = useState<boolean>(false);
  const [phaseLabel, setPhaseLabel] = useState<string>('Обща диастола (0.4 s)');

  // Circulation pathway puzzle state
  const shuffledNodes = useMemo(() => {
    const arr = [...CIRCULATION_SEQUENCE];
    // Deterministic shuffle so nodes aren't in sequential order
    return [arr[2], arr[5], arr[0], arr[4], arr[1], arr[6], arr[3]];
  }, []);

  const [completedStepIdx, setCompletedStepIdx] = useState<number>(0);
  const [pathwayMistakes, setPathwayMistakes] = useState<number>(0);
  const [pathwayFeedback, setPathwayFeedback] = useState<string>(
    'Подредете пътя на кръвта, започвайки от Дясна камера.',
  );

  // ECG theory questions
  const [ecgAnswers, setEcgAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState<boolean>(savedResult.completed);

  const simRef = useRef<{
    bpm: number;
    paused: boolean;
    audio: boolean;
    phase: number;
    ecgTrace: number[];
    lastPhaseTag: string;
  }>({
    bpm: patient.pulseRestBpm,
    paused: false,
    audio: false,
    phase: 0,
    ecgTrace: new Array(260).fill(0),
    lastPhaseTag: '',
  });

  useEffect(() => {
    simRef.current.bpm = patient.pulseRestBpm;
  }, [patient.pulseRestBpm]);

  useEffect(() => {
    simRef.current.paused = ecgPaused;
  }, [ecgPaused]);

  useEffect(() => {
    simRef.current.audio = heartAudioOn;
  }, [heartAudioOn]);

  // 60fps Cardiac Cycle + ECG Canvas
  useEffect(() => {
    if (!isActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTime = performance.now();

    const ecgSample = (p: number): number => {
      // P wave: 0.04..0.14
      if (p >= 0.04 && p < 0.14) {
        return Math.sin(((p - 0.04) / 0.1) * Math.PI) * 0.18;
      }
      // Q dip: 0.17..0.20
      if (p >= 0.17 && p < 0.2) {
        return -Math.sin(((p - 0.17) / 0.03) * Math.PI) * 0.14;
      }
      // R spike: 0.20..0.25
      if (p >= 0.2 && p < 0.25) {
        return Math.sin(((p - 0.2) / 0.05) * Math.PI) * 1.0;
      }
      // S dip: 0.25..0.29
      if (p >= 0.25 && p < 0.29) {
        return -Math.sin(((p - 0.25) / 0.04) * Math.PI) * 0.25;
      }
      // T wave: 0.38..0.54
      if (p >= 0.38 && p < 0.54) {
        return Math.sin(((p - 0.38) / 0.16) * Math.PI) * 0.28;
      }
      return 0;
    };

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

      if (!sim.paused) {
        const prev = sim.phase;
        sim.phase = (sim.phase + (sim.bpm / 60) * dt) % 1;

        if (prev < 0.2 && sim.phase >= 0.2 && sim.audio) {
          labAudio.playHeartbeat(0.22);
        }

        const val = ecgSample(sim.phase);
        sim.ecgTrace.push(val);
        if (sim.ecgTrace.length > 260) sim.ecgTrace.shift();

        let tag = 'Обща диастола (0.4 s)';
        if (sim.phase < 0.15) tag = 'Систола на предсърдията (0.1 s)';
        else if (sim.phase < 0.52) tag = 'Систола на камерите (0.3 s)';
        if (tag !== sim.lastPhaseTag) {
          sim.lastPhaseTag = tag;
          setPhaseLabel(tag);
        }
      }

      // Clear background
      ctx.fillStyle = '#070B10';
      ctx.fillRect(0, 0, w, h);

      // Left half of canvas: 4-Chamber Heart Schematic
      const heartCx = w * 0.25;
      const heartCy = h * 0.5;
      const scale = Math.min(w * 0.42, h * 0.85) / 180;

      const isAtrialSys = sim.phase < 0.15;
      const isVentSys = sim.phase >= 0.15 && sim.phase < 0.52;
      const avOpen = !isVentSys;
      const semiOpen = isVentSys;

      ctx.save();
      ctx.translate(heartCx, heartCy);
      ctx.scale(scale, scale);

      // Squeeze animations
      const atriumScale = isAtrialSys ? 0.91 : 1.0;
      const ventScale = isVentSys ? 0.91 : 1.0;

      // Right side (Venous blood - Cyan/Blue)
      ctx.save();
      ctx.scale(atriumScale, atriumScale);
      ctx.fillStyle = '#0C4A6E';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-66, -68, 58, 52, 14);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.scale(ventScale, ventScale);
      ctx.fillStyle = '#075985';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-66, -8, 58, 76, [6, 6, 6, 26]);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Left side (Arterial blood - Crimson)
      ctx.save();
      ctx.scale(atriumScale, atriumScale);
      ctx.fillStyle = '#881337';
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(8, -68, 58, 52, 14);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.scale(ventScale, ventScale);
      ctx.fillStyle = '#9F1239';
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(8, -8, 58, 76, [6, 6, 26, 6]);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // AV Valves (Tricuspid & Mitral)
      ctx.strokeStyle = avOpen ? '#10B981' : '#F59E0B';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      // Right AV
      ctx.moveTo(-52, -12);
      ctx.lineTo(-40, avOpen ? -2 : -12);
      ctx.moveTo(-22, -12);
      ctx.lineTo(-34, avOpen ? -2 : -12);
      // Left AV
      ctx.moveTo(22, -12);
      ctx.lineTo(34, avOpen ? -2 : -12);
      ctx.moveTo(52, -12);
      ctx.lineTo(40, avOpen ? -2 : -12);
      ctx.stroke();

      // Semilunar outlet indicator at top center
      ctx.fillStyle = semiOpen ? '#10B981' : '#475569';
      ctx.beginPath();
      ctx.arc(-18, -76, 5, 0, Math.PI * 2);
      ctx.arc(18, -76, 5, 0, Math.PI * 2);
      ctx.fill();

      // Chamber Labels
      ctx.fillStyle = '#E2E8F0';
      ctx.font = 'bold 10px "IBM Plex Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ДП', -37, -38);
      ctx.fillText('ДК', -37, 34);
      ctx.fillText('ЛП', 37, -38);
      ctx.fillText('ЛК', 37, 34);

      ctx.fillStyle = avOpen ? '#34D399' : '#FBBF24';
      ctx.font = '10px "IBM Plex Sans", sans-serif';
      ctx.fillText(avOpen ? 'АВ клапи: Отворени' : 'АВ клапи: Затворени', 0, 88);

      ctx.restore();

      // Right half of canvas: Live ECG Grid & Trace
      const ecgX = w * 0.48;
      const ecgW = w * 0.49;
      const ecgY = h * 0.14;
      const ecgH = h * 0.72;

      // Grid
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.75)';
      ctx.lineWidth = 1 * dpr;
      const step = 20 * dpr;
      for (let gx = ecgX; gx <= ecgX + ecgW; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, ecgY);
        ctx.lineTo(gx, ecgY + ecgH);
        ctx.stroke();
      }
      for (let gy = ecgY; gy <= ecgY + ecgH; gy += step) {
        ctx.beginPath();
        ctx.moveTo(ecgX, gy);
        ctx.lineTo(ecgX + ecgW, gy);
        ctx.stroke();
      }

      // ECG Baseline & Trace
      const baseline = ecgY + ecgH * 0.65;
      const ampScale = ecgH * 0.5;
      ctx.beginPath();
      const len = sim.ecgTrace.length;
      for (let i = 0; i < len; i++) {
        const px = ecgX + (i / (len - 1)) * ecgW;
        const py = baseline - sim.ecgTrace[i] * ampScale;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2.4 * dpr;
      ctx.stroke();

      // ECG Label
      ctx.fillStyle = '#94A3B8';
      ctx.font = `${11 * dpr}px "JetBrains Mono", monospace`;
      ctx.fillText(`ЕКГ · ${sim.bpm} уд/мин`, ecgX + 8 * dpr, ecgY + 16 * dpr);

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [isActive]);

  const pathwayComplete = completedStepIdx >= CIRCULATION_SEQUENCE.length;

  const handleNodeClick = (node: CirculationNode) => {
    if (pathwayComplete || submitted) return;
    const expected = CIRCULATION_SEQUENCE[completedStepIdx];
    if (node.id === expected.id) {
      labAudio.playSuccess();
      const next = completedStepIdx + 1;
      setCompletedStepIdx(next);
      if (next >= CIRCULATION_SEQUENCE.length) {
        setPathwayFeedback('Отлично! Проследихте целия малък и голям кръг на кръвообращението.');
      } else {
        setPathwayFeedback(`Вярно: ${node.label} (${node.hint}). Изберете следващото звено!`);
      }
    } else {
      labAudio.playError();
      setPathwayMistakes((m) => m + 1);
      setPathwayFeedback(
          `Не е точно: след ${
            completedStepIdx === 0
              ? 'началото'
              : CIRCULATION_SEQUENCE[completedStepIdx - 1].label
          } кръвта преминава към следващ отдел (${expected.hint}).`,
      );
    }
  };

  const allQuestionsAnswered = Object.keys(ecgAnswers).length === ECG_PHASE_QUESTIONS.length;
  const canSubmit = pathwayComplete && allQuestionsAnswered;

  const handleSubmit = () => {
    let ecgPts = 0;
    ECG_PHASE_QUESTIONS.forEach((q) => {
      if (ecgAnswers[q.id] === q.correctIdx) ecgPts += 20;
    });
    const pathwayPts = Math.max(15, 40 - pathwayMistakes * 5);
    const total = Math.min(100, ecgPts + pathwayPts);

    labAudio.playComplete();
    setSubmitted(true);
    onComplete({
      completed: true,
      score: total,
      summary: `ЕКГ и клапи: ${ecgPts}/60 т. · Кръвообращение: ${pathwayPts}/40 т.`,
      recordedValue: `${total}/100 т.`,
    });
  };

  return (
    <div className="grid h-full grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Live ECG + Heart Chamber Canvas & Blood Circulation Sequencer */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D141D] p-4 lg:col-span-7">
        {/* Top: ECG + Heart Schematic */}
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Сърдечен цикъл и електрокардиограма (ЕКГ)
              </h2>
              <div className="font-mono-tabular text-xs text-cyan-400">
                Активна фаза: {phaseLabel}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  setHeartAudioOn((a) => !a);
                }}
                className={`flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${
                  heartAudioOn
                    ? 'border-rose-500 bg-rose-950/50 text-rose-200'
                    : 'border-slate-700 bg-[#131E2C] text-slate-400'
                }`}
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Тонове S1/S2</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  setEcgPaused((p) => !p);
                }}
                className="flex h-9 items-center gap-1.5 rounded-md border border-slate-700 bg-[#131E2C] px-3 text-xs font-medium text-slate-200 hover:border-slate-500"
              >
                {ecgPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                <span>{ecgPaused ? 'Продължи' : 'Замрази'}</span>
              </button>
            </div>
          </div>

          <div className="h-52 w-full overflow-hidden rounded-lg border border-slate-800 bg-[#070B10]">
            <canvas ref={canvasRef} className="h-full w-full" />
          </div>
        </div>

        {/* Bottom: Circulation Pathway Sequencer */}
        <div className="flex flex-col gap-2.5 border-t border-slate-800 pt-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-bold text-white">
                Път на кръвта: Малък и Голям кръг на кръвообращението
              </h3>
              <p className="text-xs text-slate-400">{pathwayFeedback}</p>
            </div>
            {!submitted && completedStepIdx > 0 && (
              <button
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  setCompletedStepIdx(0);
                  setPathwayMistakes(0);
                  setPathwayFeedback('Започнете от Дясна камера.');
                }}
                className="flex h-8 items-center gap-1 rounded border border-slate-700 px-2.5 text-xs text-slate-300 hover:border-slate-500"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Нулирай</span>
              </button>
            )}
          </div>

          {/* Built Sequence Trail */}
          <div className="flex min-h-[44px] flex-wrap items-center gap-1.5 rounded-lg border border-slate-800 bg-[#090F17] p-2.5">
            {completedStepIdx === 0 ? (
              <span className="text-xs text-slate-500">
                Кликнете отделите по-долу в правилната последователност (1 → 7)...
              </span>
            ) : (
              CIRCULATION_SEQUENCE.slice(0, completedStepIdx).map((n, idx) => (
                <React.Fragment key={n.id}>
                  <span
                    className={`rounded border px-2 py-1 text-xs font-medium ${
                      n.bloodType === 'venous'
                        ? 'border-sky-700/70 bg-sky-950/50 text-sky-200'
                        : n.bloodType === 'exchange'
                          ? 'border-emerald-700/70 bg-emerald-950/50 text-emerald-200'
                          : 'border-rose-700/70 bg-rose-950/50 text-rose-200'
                    }`}
                  >
                    {idx + 1}. {n.label}
                  </span>
                  {idx < completedStepIdx - 1 && (
                    <span className="text-slate-500" aria-hidden="true">
                      →
                    </span>
                  )}
                </React.Fragment>
              ))
            )}
          </div>

          {/* Clickable Shuffled Nodes (>= 44px) */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {shuffledNodes.map((node) => {
              const orderIdx = CIRCULATION_SEQUENCE.findIndex((c) => c.id === node.id);
              const isDone = orderIdx < completedStepIdx;
              return (
                <button
                  key={node.id}
                  type="button"
                  disabled={isDone || submitted}
                  onClick={() => handleNodeClick(node)}
                  className={`min-h-[46px] rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                    isDone
                      ? 'border-emerald-800/60 bg-emerald-950/25 text-emerald-400 opacity-65'
                      : 'border-slate-700 bg-[#121C28] text-slate-200 hover:border-cyan-500 hover:bg-[#172536]'
                  }`}
                >
                  {node.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right: ECG & Valve Questions */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D141D] p-4 lg:col-span-5">
        <div className="flex flex-col gap-4">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="font-display text-base font-bold text-white">
              Фази на сърдечния цикъл и клапи
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Използвайте замразяването на ЕКГ и схемата на клапите, за да отговорите.
            </p>
          </div>

          {ECG_PHASE_QUESTIONS.map((q) => {
            const chosen = ecgAnswers[q.id];
            return (
              <div key={q.id} className="border-t border-slate-800 first:border-t-0 pt-3 first:pt-0">
                <div className="text-xs font-semibold text-cyan-400">{q.phaseName}</div>
                <p className="mt-1 text-sm font-medium text-slate-100">{q.prompt}</p>
                <div className="mt-2 flex flex-col gap-1.5">
                  {q.options.map((opt, idx) => {
                    const active = chosen === idx;
                    const isCorrect = idx === q.correctIdx;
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
                          setEcgAnswers((prev) => ({ ...prev, [q.id]: idx }));
                        }}
                        className={`min-h-[42px] rounded-lg border px-3 py-2 text-left text-xs leading-snug transition-colors ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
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
                {!pathwayComplete
                  ? `Подредете кръвообращението (${completedStepIdx}/7)`
                  : !allQuestionsAnswered
                    ? 'Отговорете на трите въпроса за ЕКГ'
                    : 'Потвърди и запиши резултата'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                labAudio.playClick();
                onFinishLab();
              }}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-500"
            >
              <Award className="h-4 w-4" />
              <span>Прегледай лабораторния протокол</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
