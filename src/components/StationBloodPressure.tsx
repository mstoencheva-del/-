import React, { useEffect, useRef, useState } from 'react';
import { Gauge, Stethoscope, CheckCircle2, ArrowRight, Volume2, ArrowUpCircle } from 'lucide-react';
import { PatientCase } from '../data/cases';
import { labAudio } from '../utils/audio';
import { StationResult } from './SummaryModal';

interface StationBloodPressureProps {
  patient: PatientCase;
  savedResult: StationResult;
  isActive: boolean;
  onComplete: (result: StationResult) => void;
  onNextStation: () => void;
}

type ValveState = 'closed' | 'slow' | 'fast';

export const StationBloodPressure: React.FC<StationBloodPressureProps> = ({
  patient,
  savedResult,
  isActive,
  onComplete,
  onNextStation,
}) => {
  const [cuffPressure, setCuffPressure] = useState<number>(0);
  const [valve, setValve] = useState<ValveState>('closed');
  const [stethoscopeOn, setStethoscopeOn] = useState<boolean>(true);
  const [korotkoffPulse, setKorotkoffPulse] = useState<number>(0);

  const [markedSys, setMarkedSys] = useState<number | null>(null);
  const [markedDia, setMarkedDia] = useState<number | null>(null);
  const [bpCategoryIdx, setBpCategoryIdx] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState<boolean>(savedResult.completed);

  const simRef = useRef<{
    pressure: number;
    valve: ValveState;
    stethoscope: boolean;
    beatAccum: number;
    sys: number;
    dia: number;
    bpm: number;
  }>({
    pressure: 0,
    valve: 'closed',
    stethoscope: true,
    beatAccum: 0,
    sys: patient.systolicMmHg,
    dia: patient.diastolicMmHg,
    bpm: patient.pulseRestBpm,
  });

  useEffect(() => {
    simRef.current.valve = valve;
  }, [valve]);

  useEffect(() => {
    simRef.current.stethoscope = stethoscopeOn;
  }, [stethoscopeOn]);

  useEffect(() => {
    simRef.current.sys = patient.systolicMmHg;
    simRef.current.dia = patient.diastolicMmHg;
    simRef.current.bpm = patient.pulseRestBpm;
  }, [patient]);

  // Continuous physics & Korotkoff acoustic loop
  useEffect(() => {
    if (!isActive) return;
    let animId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      const sim = simRef.current;

      // Deflate pressure according to valve setting
      if (sim.pressure > 0 && sim.valve !== 'closed') {
        const rate = sim.valve === 'slow' ? 2.6 : 14;
        sim.pressure = Math.max(0, sim.pressure - rate * dt);
        setCuffPressure(Math.round(sim.pressure));
      }

      // Korotkoff sound timing at patient heart rate
      const beatPeriod = 60 / sim.bpm;
      sim.beatAccum += dt;
      if (sim.beatAccum >= beatPeriod) {
        sim.beatAccum -= beatPeriod;
        if (sim.pressure <= sim.sys && sim.pressure >= sim.dia && sim.pressure > 10) {
          // Inside Korotkoff window!
          const mid = (sim.sys + sim.dia) / 2;
          const distFromMid = Math.abs(sim.pressure - mid) / Math.max(1, (sim.sys - sim.dia) / 2);
          const strength = 1.0 - distFromMid * 0.45;
          setKorotkoffPulse(1);
          if (sim.stethoscope) {
            labAudio.playKorotkoff(strength);
          }
        }
      }

      setKorotkoffPulse((p) => (p > 0 ? Math.max(0, p - dt * 4.5) : 0));

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [isActive]);

  const pumpCuff = () => {
    labAudio.playPump();
    const next = Math.min(220, simRef.current.pressure + 16);
    simRef.current.pressure = next;
    setCuffPressure(Math.round(next));
  };

  // Spacebar pumps cuff
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !submitted) {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        pumpCuff();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [submitted, isActive]);

  // Gauge needle angle: 0 mmHg -> -135 deg, 240 mmHg -> +135 deg
  const needleAngle = -135 + (cuffPressure / 240) * 270;

  const isInKorotkoffRange =
    cuffPressure <= patient.systolicMmHg && cuffPressure >= patient.diastolicMmHg && cuffPressure > 10;

  let acousticStateText = 'Тишина · Свободен кръвоток';
  if (cuffPressure > patient.systolicMmHg) {
    acousticStateText = 'Тишина · Артерията е напълно притисната';
  } else if (isInKorotkoffRange) {
    acousticStateText = '● Чуват се тонове на Коротков!';
  }

  const canSubmit = markedSys !== null && markedDia !== null && bpCategoryIdx !== null;

  const handleSubmit = () => {
    if (markedSys === null || markedDia === null) return;
    const sysDiff = Math.abs(markedSys - patient.systolicMmHg);
    const diaDiff = Math.abs(markedDia - patient.diastolicMmHg);

    let sysPts = 0;
    if (sysDiff <= 5) sysPts = 35;
    else if (sysDiff <= 10) sysPts = 22;
    else if (sysDiff <= 18) sysPts = 10;

    let diaPts = 0;
    if (diaDiff <= 5) diaPts = 35;
    else if (diaDiff <= 10) diaPts = 22;
    else if (diaDiff <= 18) diaPts = 10;

    const catPts = bpCategoryIdx === patient.correctBpCategoryIdx ? 30 : 0;
    const total = Math.min(100, sysPts + diaPts + catPts);

    labAudio.playComplete();
    setSubmitted(true);
    onComplete({
      completed: true,
      score: total,
      summary: `Измерено АН: ${markedSys}/${markedDia} mmHg (реално ${patient.systolicMmHg}/${patient.diastolicMmHg})`,
      recordedValue: `${markedSys}/${markedDia} mmHg`,
    });
  };

  return (
    <div className="grid h-full grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Aneroid Manometer, Bulb Pump & Stethoscope Acoustic Monitor */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D141D] p-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-base font-bold text-white">
              Механичен сфигмоманометър и стетоскоп
            </h2>
            <p className="text-xs text-slate-400">
              Напомпайте маншета над 160 mmHg, отворете клапана на „Бавно“ и уловете началото и края на тоновете.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              labAudio.playClick();
              setStethoscopeOn((s) => !s);
            }}
            className={`flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${
              stethoscopeOn
                ? 'border-cyan-500 bg-cyan-950/50 text-cyan-300'
                : 'border-slate-700 bg-[#131E2C] text-slate-400'
            }`}
          >
            <Stethoscope className="h-3.5 w-3.5" />
            <span>{stethoscopeOn ? 'Стетоскоп: На лакътната свивка' : 'Стетоскоп: Свален'}</span>
          </button>
        </div>

        {/* Center Instrument Bench: Analog Gauge + Acoustic Bar */}
        <div className="grid flex-1 grid-cols-1 items-center gap-6 py-2 sm:grid-cols-2">
          {/* Custom SVG Aneroid Pressure Dial */}
          <div className="flex flex-col items-center">
            <svg viewBox="0 0 240 240" className="h-56 w-56 md:h-64 md:w-64" role="img" aria-label="Анероиден манометър">
              {/* Outer brushed steel bezel */}
              <circle cx="120" cy="120" r="110" fill="#111827" stroke="#334155" strokeWidth="4" />
              <circle cx="120" cy="120" r="98" fill="#090E15" stroke="#1E293B" strokeWidth="2" />

              {/* Scale ticks 0 to 240 mmHg */}
              {Array.from({ length: 25 }).map((_, idx) => {
                const val = idx * 10;
                const deg = -135 + (val / 240) * 270;
                const rad = ((deg - 90) * Math.PI) / 180;
                const isMajor = val % 20 === 0;
                const rOuter = 90;
                const rInner = isMajor ? 77 : 83;
                const x1 = 120 + Math.cos(rad) * rInner;
                const y1 = 120 + Math.sin(rad) * rInner;
                const x2 = 120 + Math.cos(rad) * rOuter;
                const y2 = 120 + Math.sin(rad) * rOuter;

                const tx = 120 + Math.cos(rad) * 63;
                const ty = 120 + Math.sin(rad) * 63 + 4;

                return (
                  <g key={val}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={val >= 140 ? '#FB7185' : '#94A3B8'}
                      strokeWidth={isMajor ? 2 : 1}
                    />
                    {isMajor && (
                      <text
                        x={tx}
                        y={ty}
                        textAnchor="middle"
                        fill="#CBD5E1"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {val}
                      </text>
                    )}
                  </g>
                );
              })}

              <text
                x="120"
                y="165"
                textAnchor="middle"
                fill="#64748B"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                mmHg
              </text>

              {/* Rotating Needle */}
              <g transform={`rotate(${needleAngle} 120 120)`}>
                <line
                  x1="120"
                  y1="132"
                  x2="120"
                  y2="34"
                  stroke="#E11D48"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <circle cx="120" cy="120" r="7" fill="#E2E8F0" />
                <circle cx="120" cy="120" r="3" fill="#0F172A" />
              </g>
            </svg>

            <div className="mt-1 font-mono-tabular text-2xl font-bold text-white">
              {cuffPressure} <span className="text-xs font-normal text-slate-400">mmHg</span>
            </div>
          </div>

          {/* Right side of bench: Acoustic Stethoscope Monitor & Pump Controls */}
          <div className="flex flex-col gap-3">
            {/* Stethoscope Acoustic Indicator */}
            <div className="rounded-lg border border-slate-800 bg-[#090E15] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Акустичен канал (Коротков)</span>
                </span>
              </div>

              {/* Acoustic Pulse Bars */}
              <div className="my-3 flex h-12 items-center justify-center gap-1.5">
                {[0.35, 0.65, 1, 0.85, 0.5, 0.9, 0.6, 0.3].map((mult, idx) => {
                  const hPx =
                    korotkoffPulse > 0.05 && stethoscopeOn
                      ? Math.max(6, Math.round(korotkoffPulse * 42 * mult))
                      : 6;
                  return (
                    <div
                      key={idx}
                      className={`w-2 rounded-full transition-all duration-75 ${
                        korotkoffPulse > 0.1 && stethoscopeOn ? 'bg-rose-500' : 'bg-slate-800'
                      }`}
                      style={{ height: `${hPx}px` }}
                    />
                  );
                })}
              </div>

              <div
                className={`text-center text-xs font-semibold ${
                  isInKorotkoffRange && stethoscopeOn ? 'text-rose-400' : 'text-slate-400'
                }`}
              >
                {stethoscopeOn ? acousticStateText : 'Поставете стетоскопа за аускултация'}
              </div>
            </div>

            {/* Rubber Bulb Pump */}
            <button
              type="button"
              disabled={submitted}
              onClick={pumpCuff}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 text-sm font-semibold text-white transition-transform duration-100 hover:bg-rose-500 active:scale-[0.98] disabled:bg-slate-800 disabled:text-slate-500"
            >
              <ArrowUpCircle className="h-4 w-4" />
              <span>Помпай маншета (+16 mmHg · Space)</span>
            </button>

            {/* Deflation Valve Selector */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-300">Клапан за изпускане</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { key: 'closed', label: 'Затворен' },
                    { key: 'slow', label: 'Бавно (2.5/s)' },
                    { key: 'fast', label: 'Бързо' },
                  ] as const
                ).map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => {
                      labAudio.playClick();
                      setValve(v.key);
                    }}
                    className={`h-10 rounded-md border px-2 text-xs font-medium transition-colors ${
                      valve === v.key
                        ? 'border-cyan-500 bg-cyan-950/50 text-white'
                        : 'border-slate-800 bg-[#121C28] text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Recording Systolic / Diastolic & Classification */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D141D] p-4 lg:col-span-5">
        <div className="flex flex-col gap-4">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="font-display text-base font-bold text-white">
              Отчитане на артериалното налягане
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Фиксирайте стойностите в момента на поява и изчезване на звуците, докато налягането спада.
            </p>
          </div>

          {/* Mark Systolic & Diastolic */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-800 bg-[#0A1018] p-3">
              <div className="text-xs text-slate-400">Систолно (горна граница)</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-white">
                {markedSys !== null ? markedSys : '—'}{' '}
                <span className="text-xs font-normal text-slate-400">mmHg</span>
              </div>
              <button
                type="button"
                disabled={submitted || cuffPressure === 0}
                onClick={() => {
                  labAudio.playClick();
                  setMarkedSys(cuffPressure);
                }}
                className="mt-2.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-md border border-rose-600/70 bg-rose-950/40 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-900/50 disabled:opacity-40"
              >
                <Gauge className="h-3.5 w-3.5" />
                <span>Маркирай I тон</span>
              </button>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0A1018] p-3">
              <div className="text-xs text-slate-400">Диастолно (долна граница)</div>
              <div className="mt-1 font-mono-tabular text-2xl font-bold text-white">
                {markedDia !== null ? markedDia : '—'}{' '}
                <span className="text-xs font-normal text-slate-400">mmHg</span>
              </div>
              <button
                type="button"
                disabled={submitted || cuffPressure === 0}
                onClick={() => {
                  labAudio.playClick();
                  setMarkedDia(cuffPressure);
                }}
                className="mt-2.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-md border border-cyan-600/70 bg-cyan-950/40 px-3 text-xs font-semibold text-cyan-200 hover:bg-cyan-900/50 disabled:opacity-40"
              >
                <Gauge className="h-3.5 w-3.5" />
                <span>Маркирай изчезване</span>
              </button>
            </div>
          </div>

          {/* Clinical Classification */}
          <div className="border-t border-slate-800 pt-3">
            <div className="text-xs font-semibold text-rose-400">
              Класификация на измереното кръвно налягане
            </div>
            <p className="mt-1 text-sm font-medium text-slate-100">
              Към коя категория спада измереното налягане на {patient.name}?
            </p>
            <div className="mt-2 flex flex-col gap-1.5">
              {patient.bpCategoryOptions.map((opt, idx) => {
                const active = bpCategoryIdx === idx;
                const isCorrect = idx === patient.correctBpCategoryIdx;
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
                      setBpCategoryIdx(idx);
                    }}
                    className={`min-h-[42px] rounded-lg border px-3 py-2 text-left text-xs leading-snug transition-colors ${cls}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          {submitted && (
            <div className="rounded-lg border border-slate-700 bg-[#101925] p-3 text-xs text-slate-200">
              Реални стойности на пациента:{' '}
              <span className="font-mono-tabular font-bold text-emerald-400">
                {patient.systolicMmHg}/{patient.diastolicMmHg} mmHg
              </span>{' '}
              ({patient.bpCategoryLabel})
            </div>
          )}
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
                  ? 'Потвърди измерването на АН'
                  : 'Маркирайте систолно, диастолно и изберете категория'}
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
              <span>Към Станция 5: Сърдечен цикъл и ЕКГ</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
