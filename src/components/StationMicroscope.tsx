import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, ZoomIn, RotateCcw, CheckCircle2, ArrowRight, Eye } from 'lucide-react';
import { CELL_THEORY_TASKS, PatientCase } from '../data/cases';
import { labAudio } from '../utils/audio';
import { StationResult } from './SummaryModal';

type CellKind = 'rbc' | 'wbc' | 'plt';

interface SimCell {
  id: number;
  kind: CellKind;
  x: number; // -400..400 world units
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  radius: number;
  tagged: boolean;
  flashTimer: number;
}

interface StationMicroscopeProps {
  patient: PatientCase;
  savedResult: StationResult;
  onComplete: (result: StationResult) => void;
  onNextStation: () => void;
}

const CELL_LABELS: Record<CellKind, string> = {
  rbc: 'Еритроцит',
  wbc: 'Левкоцит',
  plt: 'Тромбоцит',
};

export const StationMicroscope: React.FC<StationMicroscopeProps> = ({
  patient,
  savedResult,
  onComplete,
  onNextStation,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [magnification, setMagnification] = useState<100 | 400 | 1000>(400);
  const [focus, setFocus] = useState<number>(28);
  const [selectedTool, setSelectedTool] = useState<CellKind>('rbc');
  const [taggedCounts, setTaggedCounts] = useState<Record<CellKind, number>>({
    rbc: 0,
    wbc: 0,
    plt: 0,
  });
  const [feedbackMsg, setFeedbackMsg] = useState<string>(
    'Настройте фокуса на микроскопа и маркирайте по 2 клетки от всеки вид.',
  );
  const [feedbackTone, setFeedbackTone] = useState<'neutral' | 'ok' | 'err'>('neutral');

  // Theory & diagnosis answers
  const [theoryAnswers, setTheoryAnswers] = useState<Record<string, number>>({});
  const [slideDiagIdx, setSlideDiagIdx] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState<boolean>(savedResult.completed);

  // Refs for 60fps simulation without React re-renders
  const simRef = useRef<{
    cells: SimCell[];
    panX: number;
    panY: number;
    isDragging: boolean;
    dragStartX: number;
    dragStartY: number;
    dragMoved: boolean;
    zoom: number;
    focusVal: number;
    idealFocus: number;
    anemiaMode: boolean;
    tool: CellKind;
    hoverCellId: number | null;
  }>({
    cells: [],
    panX: 0,
    panY: 0,
    isDragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragMoved: false,
    zoom: 1,
    focusVal: 28,
    idealFocus: patient.smearProfile.idealFocus,
    anemiaMode: patient.smearProfile.rbcDensity === 'low',
    tool: 'rbc',
    hoverCellId: null,
  });

  // Initialize cells when patient changes
  useEffect(() => {
    const rbcCount = patient.smearProfile.rbcDensity === 'low' ? 22 : 42;
    const wbcCount = patient.smearProfile.wbcDensity === 'elevated' ? 10 : 5;
    const pltCount = 12;

    const cells: SimCell[] = [];
    let idCounter = 1;

    const addCells = (kind: CellKind, count: number, baseR: number) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 20 + Math.random() * 240;
        cells.push({
          id: idCounter++,
          kind,
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist,
          vx: (Math.random() - 0.5) * 9,
          vy: (Math.random() - 0.5) * 9,
          angle: Math.random() * Math.PI * 2,
          vAngle: (Math.random() - 0.5) * 0.4,
          radius: baseR * (0.9 + Math.random() * 0.2),
          tagged: false,
          flashTimer: 0,
        });
      }
    };

    addCells('rbc', rbcCount, 15);
    addCells('wbc', wbcCount, 24);
    addCells('plt', pltCount, 7);

    simRef.current.cells = cells;
    simRef.current.idealFocus = patient.smearProfile.idealFocus;
    simRef.current.anemiaMode = patient.smearProfile.rbcDensity === 'low';
    simRef.current.panX = 0;
    simRef.current.panY = 0;
  }, [patient]);

  useEffect(() => {
    simRef.current.zoom = magnification === 100 ? 0.65 : magnification === 400 ? 1.05 : 1.55;
  }, [magnification]);

  useEffect(() => {
    simRef.current.focusVal = focus;
  }, [focus]);

  useEffect(() => {
    simRef.current.tool = selectedTool;
  }, [selectedTool]);

  // 60fps Canvas Render Loop
  useEffect(() => {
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
      if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
        canvas.width = Math.floor(rect.width * dpr);
        canvas.height = Math.floor(rect.height * dpr);
      }

      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const lensRadius = Math.min(w, h) * 0.44;

      const sim = simRef.current;

      // Update cell physics
      for (const cell of sim.cells) {
        cell.x += cell.vx * dt;
        cell.y += cell.vy * dt;
        cell.angle += cell.vAngle * dt;
        if (cell.flashTimer > 0) cell.flashTimer = Math.max(0, cell.flashTimer - dt);

        // Soft circular boundary wrap inside slide area (-290..290)
        if (cell.x > 290) cell.x = -290;
        if (cell.x < -290) cell.x = 290;
        if (cell.y > 290) cell.y = -290;
        if (cell.y < -290) cell.y = 290;
      }

      // Clear stage outside eyepiece
      ctx.save();
      ctx.fillStyle = '#070B10';
      ctx.fillRect(0, 0, w, h);

      // Clip to optical microscope lens circle
      ctx.beginPath();
      ctx.arc(cx, cy, lensRadius, 0, Math.PI * 2);
      ctx.clip();

      // Warm illuminated plasma background
      const bgGrad = ctx.createRadialGradient(cx, cy, lensRadius * 0.1, cx, cy, lensRadius);
      bgGrad.addColorStop(0, '#F7EFE6');
      bgGrad.addColorStop(0.75, '#EBDDD0');
      bgGrad.addColorStop(1, '#CBB6A4');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(cx - lensRadius, cy - lensRadius, lensRadius * 2, lensRadius * 2);

      // Optical focus blur calculation
      const focusDelta = Math.abs(sim.focusVal - sim.idealFocus);
      const blurPx = Math.max(0, (focusDelta - 4) * 0.24);
      ctx.filter = blurPx > 0.4 ? `blur(${blurPx.toFixed(1)}px)` : 'none';

      // Transform to world space
      ctx.save();
      ctx.translate(cx + sim.panX * dpr, cy + sim.panY * dpr);
      ctx.scale(sim.zoom * dpr, sim.zoom * dpr);

      // Draw cells sorted: platelets -> RBCs -> WBCs
      const drawOrder: CellKind[] = ['plt', 'rbc', 'wbc'];
      for (const kind of drawOrder) {
        for (const cell of sim.cells) {
          if (cell.kind !== kind) continue;
          ctx.save();
          ctx.translate(cell.x, cell.y);
          ctx.rotate(cell.angle);

          if (cell.kind === 'rbc') {
            // Erythrocyte (biconcave disc)
            const outerColor = sim.anemiaMode ? '#D96B73' : '#C82337';
            const innerColor = sim.anemiaMode ? '#F5D5D7' : '#EAA4AA';
            ctx.beginPath();
            ctx.ellipse(0, 0, cell.radius, cell.radius * 0.92, 0, 0, Math.PI * 2);
            ctx.fillStyle = outerColor;
            ctx.fill();
            ctx.lineWidth = 1.2;
            ctx.strokeStyle = '#881322';
            ctx.stroke();

            // Central pallor
            ctx.beginPath();
            ctx.ellipse(0, 0, cell.radius * 0.45, cell.radius * 0.4, 0, 0, Math.PI * 2);
            ctx.fillStyle = innerColor;
            ctx.fill();
          } else if (cell.kind === 'wbc') {
            // Leukocyte (larger pale body + purple lobed nucleus)
            ctx.beginPath();
            ctx.arc(0, 0, cell.radius, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(219, 212, 238, 0.92)';
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = '#6D4C9E';
            ctx.stroke();

            // Multi-lobed nucleus
            ctx.fillStyle = '#5B21B6';
            ctx.beginPath();
            ctx.arc(-6, -3, cell.radius * 0.32, 0, Math.PI * 2);
            ctx.arc(6, -2, cell.radius * 0.28, 0, Math.PI * 2);
            ctx.arc(0, 7, cell.radius * 0.3, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Thrombocyte (small irregular violet fragment)
            ctx.beginPath();
            ctx.moveTo(-cell.radius, -cell.radius * 0.3);
            ctx.lineTo(cell.radius * 0.4, -cell.radius * 0.9);
            ctx.lineTo(cell.radius, cell.radius * 0.4);
            ctx.lineTo(-cell.radius * 0.3, cell.radius * 0.9);
            ctx.closePath();
            ctx.fillStyle = '#7C3AED';
            ctx.fill();
            ctx.lineWidth = 1;
            ctx.strokeStyle = '#4C1D95';
            ctx.stroke();
          }

          // Tagged ring
          if (cell.tagged) {
            ctx.beginPath();
            ctx.arc(0, 0, cell.radius + 5, 0, Math.PI * 2);
            ctx.strokeStyle = '#059669';
            ctx.lineWidth = 2.2;
            ctx.stroke();
          } else if (sim.hoverCellId === cell.id) {
            ctx.beginPath();
            ctx.arc(0, 0, cell.radius + 4, 0, Math.PI * 2);
            ctx.strokeStyle = '#0284C7';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([3, 3]);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          ctx.restore();
        }
      }

      ctx.restore();
      ctx.filter = 'none';

      // Subtle optical reticle crosshair
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.lineWidth = 1 * dpr;
      ctx.beginPath();
      ctx.moveTo(cx - 18 * dpr, cy);
      ctx.lineTo(cx + 18 * dpr, cy);
      ctx.moveTo(cx, cy - 18 * dpr);
      ctx.lineTo(cx, cy + 18 * dpr);
      ctx.stroke();

      // Eyepiece vignette shadow
      const vig = ctx.createRadialGradient(cx, cy, lensRadius * 0.82, cx, cy, lensRadius);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(7,11,16,0.55)');
      ctx.fillStyle = vig;
      ctx.fillRect(cx - lensRadius, cy - lensRadius, lensRadius * 2, lensRadius * 2);

      ctx.restore();

      // Outer lens brass/steel bezel ring
      ctx.beginPath();
      ctx.arc(cx, cy, lensRadius, 0, Math.PI * 2);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3 * dpr;
      ctx.stroke();

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, []);

  const focusDiff = Math.abs(focus - patient.smearProfile.idealFocus);
  const isFocusOptimal = focusDiff <= 7;

  // Handle pointer interaction on microscope canvas
  const getWorldCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { wx: 0, wy: 0 };
    const rect = canvas.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const sim = simRef.current;
    const wx = (clientX - rect.left - cx - sim.panX) / sim.zoom;
    const wy = (clientY - rect.top - cy - sim.panY) / sim.zoom;
    return { wx, wy };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    simRef.current.isDragging = true;
    simRef.current.dragStartX = e.clientX;
    simRef.current.dragStartY = e.clientY;
    simRef.current.dragMoved = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const sim = simRef.current;
    if (sim.isDragging) {
      const dx = e.clientX - sim.dragStartX;
      const dy = e.clientY - sim.dragStartY;
      if (Math.hypot(dx, dy) > 4) {
        sim.dragMoved = true;
      }
      sim.panX = Math.max(-160, Math.min(160, sim.panX + dx));
      sim.panY = Math.max(-160, Math.min(160, sim.panY + dy));
      sim.dragStartX = e.clientX;
      sim.dragStartY = e.clientY;
      return;
    }

    const { wx, wy } = getWorldCoords(e.clientX, e.clientY);
    let foundId: number | null = null;
    for (let i = sim.cells.length - 1; i >= 0; i--) {
      const c = sim.cells[i];
      if (Math.hypot(wx - c.x, wy - c.y) <= c.radius + 6) {
        foundId = c.id;
        break;
      }
    }
    sim.hoverCellId = foundId;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const sim = simRef.current;
    const wasClick = !sim.dragMoved;
    sim.isDragging = false;
    if (!wasClick) return;

    if (!isFocusOptimal) {
      labAudio.playError();
      setFeedbackTone('err');
      setFeedbackMsg('Изображението е размазано! Настройте фокуса в оптималната зона преди маркиране.');
      return;
    }

    const { wx, wy } = getWorldCoords(e.clientX, e.clientY);
    for (let i = sim.cells.length - 1; i >= 0; i--) {
      const c = sim.cells[i];
      if (Math.hypot(wx - c.x, wy - c.y) <= c.radius + 8) {
        if (c.tagged) {
          setFeedbackTone('neutral');
          setFeedbackMsg(`Тази клетка (${CELL_LABELS[c.kind]}) вече е маркирана.`);
          return;
        }
        if (c.kind === sim.tool) {
          c.tagged = true;
          c.flashTimer = 0.6;
          labAudio.playSuccess();
          setTaggedCounts((prev) => ({
            ...prev,
            [c.kind]: prev[c.kind] + 1,
          }));
          setFeedbackTone('ok');
          setFeedbackMsg(`Вярно! Открихте ${CELL_LABELS[c.kind].toLowerCase()}.`);
        } else {
          labAudio.playError();
          setFeedbackTone('err');
          setFeedbackMsg(
            `Това е ${CELL_LABELS[c.kind].toLowerCase()}, а търсите ${CELL_LABELS[sim.tool].toLowerCase()}.`,
          );
        }
        return;
      }
    }
  };

  const rbcDone = Math.min(2, taggedCounts.rbc);
  const wbcDone = Math.min(2, taggedCounts.wbc);
  const pltDone = Math.min(2, taggedCounts.plt);
  const taggingGoalMet = rbcDone >= 2 && wbcDone >= 2 && pltDone >= 2;
  const allQuestionsAnswered =
    Object.keys(theoryAnswers).length === CELL_THEORY_TASKS.length && slideDiagIdx !== null;

  const handleFinishStation = () => {
    // Score breakdown:
    // 40 pts for tagging (up to 6 cells = ~6.67 pts each, rounded to 40)
    // 45 pts for 3 structure-function questions (15 each)
    // 15 pts for smear diagnosis
    const taggedTotal = rbcDone + wbcDone + pltDone;
    const taggingPts = Math.round((taggedTotal / 6) * 40);
    let theoryPts = 0;
    CELL_THEORY_TASKS.forEach((t) => {
      if (theoryAnswers[t.id] === t.correctIdx) theoryPts += 15;
    });
    const diagPts =
      slideDiagIdx === patient.smearProfile.correctSlideDiagnosisIdx ? 15 : 0;
    const total = Math.min(100, taggingPts + theoryPts + diagPts);

    labAudio.playComplete();
    setSubmitted(true);
    onComplete({
      completed: true,
      score: total,
      summary: `Маркирани клетки: ${taggedTotal}/6 · Теория и диагноза: ${theoryPts + diagPts}/60 т.`,
      recordedValue: `${taggedTotal}/6 клетки`,
    });
  };

  return (
    <div className="grid h-full grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Interactive Optical Microscope Viewport */}
      <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0D141D] p-4 lg:col-span-7">
        {/* Instrument top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-base font-bold text-white">
              Оптичен микроскоп — Кръвна натривка
            </h2>
            <p className="text-xs text-slate-400">
              Фокусирайте препарата, изберете инструмент и кликнете върху клетките в зрителното поле.
            </p>
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#090E15] p-1">
            {([100, 400, 1000] as const).map((mag) => (
              <button
                key={mag}
                type="button"
                onClick={() => {
                  labAudio.playClick();
                  setMagnification(mag);
                }}
                className={`h-9 rounded-md px-3 font-mono-tabular text-xs font-semibold transition-colors ${
                  magnification === mag
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {mag}×
              </button>
            ))}
          </div>
        </div>

        {/* Canvas Viewport */}
        <div className="relative my-3 flex-1 min-h-[300px] overflow-hidden rounded-lg border border-slate-800 bg-[#070B10]">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              simRef.current.isDragging = false;
              simRef.current.hoverCellId = null;
            }}
            className="h-full w-full cursor-crosshair touch-none"
          />

          {/* Low-occlusion corner status */}
          <div className="pointer-events-none absolute top-3 left-3 flex flex-col gap-1 text-xs">
            <div className="font-mono-tabular text-slate-300">
              Увеличение: <span className="font-semibold text-white">{magnification}×</span>
            </div>
            <div
              className={`font-mono-tabular font-semibold ${
                isFocusOptimal ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {isFocusOptimal ? '● Фокус: Оптимален' : '▲ Фокус: Изисква настройка'}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              labAudio.playClick();
              simRef.current.panX = 0;
              simRef.current.panY = 0;
            }}
            title="Центрирай препарата"
            className="absolute bottom-3 right-3 flex h-9 items-center gap-1.5 rounded-md border border-slate-700 bg-[#0F1722]/90 px-3 text-xs text-slate-300 hover:border-slate-500 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Центрирай</span>
          </button>
        </div>

        {/* Microscope Fine Focus & Cell Tagging Controls */}
        <div className="grid grid-cols-1 gap-3 border-t border-slate-800 pt-3 sm:grid-cols-2">
          {/* Focus Ring */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="microscope-focus" className="flex items-center gap-1.5 font-medium text-slate-300">
                <Eye className="h-3.5 w-3.5 text-cyan-400" />
                <span>Винт за фин фокус</span>
              </label>
              <span className="font-mono-tabular text-cyan-400">{focus} µm</span>
            </div>
            <input
              id="microscope-focus"
              type="range"
              min={0}
              max={100}
              value={focus}
              onChange={(e) => setFocus(Number(e.target.value))}
              className="lab-slider w-full"
            />
          </div>

          {/* Cell Tool Selector */}
          <div className="flex flex-col gap-1.5">
            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <Crosshair className="h-3.5 w-3.5 text-rose-400" />
              <span>Инструмент за маркиране (по 2 от вид)</span>
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['rbc', 'wbc', 'plt'] as const).map((kind) => {
                const count = Math.min(2, taggedCounts[kind]);
                const active = selectedTool === kind;
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => {
                      labAudio.playClick();
                      setSelectedTool(kind);
                    }}
                    className={`flex h-10 flex-col items-center justify-center rounded-md border px-2 text-xs transition-colors ${
                      active
                        ? 'border-cyan-500 bg-cyan-950/50 text-white'
                        : 'border-slate-800 bg-[#111A26] text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <span className="font-medium leading-tight">{CELL_LABELS[kind]}</span>
                    <span
                      className={`font-mono-tabular text-[11px] ${
                        count >= 2 ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      {count}/2
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Feedback line */}
        <div
          className={`mt-2.5 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
            feedbackTone === 'ok'
              ? 'border-emerald-800/70 bg-emerald-950/30 text-emerald-300'
              : feedbackTone === 'err'
                ? 'border-rose-800/70 bg-rose-950/30 text-rose-300'
                : 'border-slate-800 bg-[#101823] text-slate-300'
          }`}
        >
          <ZoomIn className="h-3.5 w-3.5 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      </div>

      {/* Right: Structure-Function Questions & Slide Evaluation */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D141D] p-4 lg:col-span-5 overflow-y-auto">
        <div className="flex flex-col gap-4">
          <div>
            <h3 className="font-display text-sm font-bold text-white">
              Задачи за кръвните клетки и натривката
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Отговорете на въпросите за структурата и функцията на клетките, след което оценете препарата.
            </p>
          </div>

          {CELL_THEORY_TASKS.map((task, idx) => {
            const chosen = theoryAnswers[task.id];
            return (
              <div key={task.id} className="border-t border-slate-800 pt-3">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-semibold text-cyan-400">
                    {idx + 1}. {task.cellName}
                  </span>
                  <span>{task.latinName}</span>
                </div>
                <p className="mt-1 text-sm font-medium text-slate-100">{task.question}</p>
                <div className="mt-2 flex flex-col gap-1.5">
                  {task.options.map((opt, optIdx) => {
                    const isSelected = chosen === optIdx;
                    const showResult = submitted;
                    const isCorrect = optIdx === task.correctIdx;

                    let btnStyle =
                      'border-slate-800 bg-[#121C28] text-slate-300 hover:border-slate-600';
                    if (showResult && isCorrect) {
                      btnStyle = 'border-emerald-600 bg-emerald-950/40 text-emerald-200';
                    } else if (showResult && isSelected && !isCorrect) {
                      btnStyle = 'border-rose-600 bg-rose-950/40 text-rose-200';
                    } else if (isSelected) {
                      btnStyle = 'border-cyan-500 bg-cyan-950/40 text-white';
                    }

                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={submitted}
                        onClick={() => {
                          labAudio.playClick();
                          setTheoryAnswers((prev) => ({ ...prev, [task.id]: optIdx }));
                        }}
                        className={`min-h-[42px] rounded-lg border px-3 py-2 text-left text-xs leading-snug transition-colors ${btnStyle}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Patient slide evaluation */}
          <div className="border-t border-slate-800 pt-3">
            <div className="text-xs font-semibold text-rose-400">
              4. Микроскопска оценка ({patient.code})
            </div>
            <p className="mt-1 text-sm font-medium text-slate-100">
              {patient.smearProfile.slideDiagnosisQuestion}
            </p>
            <div className="mt-2 flex flex-col gap-1.5">
              {patient.smearProfile.slideDiagnosisOptions.map((opt, idx) => {
                const isSelected = slideDiagIdx === idx;
                const isCorrect = idx === patient.smearProfile.correctSlideDiagnosisIdx;
                let btnStyle =
                  'border-slate-800 bg-[#121C28] text-slate-300 hover:border-slate-600';
                if (submitted && isCorrect) {
                  btnStyle = 'border-emerald-600 bg-emerald-950/40 text-emerald-200';
                } else if (submitted && isSelected && !isCorrect) {
                  btnStyle = 'border-rose-600 bg-rose-950/40 text-rose-200';
                } else if (isSelected) {
                  btnStyle = 'border-cyan-500 bg-cyan-950/40 text-white';
                }

                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={submitted}
                    onClick={() => {
                      labAudio.playClick();
                      setSlideDiagIdx(idx);
                    }}
                    className={`min-h-[42px] rounded-lg border px-3 py-2 text-left text-xs leading-snug transition-colors ${btnStyle}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Submit / Next */}
        <div className="border-t border-slate-800 pt-3">
          {!submitted ? (
            <button
              type="button"
              disabled={!taggingGoalMet || !allQuestionsAnswered}
              onClick={handleFinishStation}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {!taggingGoalMet
                  ? `Маркирайте клетките (${rbcDone + wbcDone + pltDone}/6)`
                  : !allQuestionsAnswered
                    ? 'Отговорете на всички въпроси'
                    : 'Потвърди микроскопията'}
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
              <span>Към Станция 2: Изследвания</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
