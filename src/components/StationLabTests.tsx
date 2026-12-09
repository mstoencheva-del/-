import React, { useState } from 'react';
import { Droplets, CheckCircle2, ArrowRight, FlaskConical } from 'lucide-react';
import { PatientCase } from '../data/cases';
import { labAudio } from '../utils/audio';
import { StationResult } from './SummaryModal';

interface StationLabTestsProps {
  patient: PatientCase;
  savedResult: StationResult;
  onComplete: (result: StationResult) => void;
  onNextStation: () => void;
}

const BLOOD_GROUP_OPTIONS = [
  '0 (I) Rh-',
  '0 (I) Rh+',
  'A (II) Rh-',
  'A (II) Rh+',
  'B (III) Rh-',
  'B (III) Rh+',
  'AB (IV) Rh-',
  'AB (IV) Rh+',
];

export const StationLabTests: React.FC<StationLabTestsProps> = ({
  patient,
  savedResult,
  onComplete,
  onNextStation,
}) => {
  // Part A: Blood Typing Plate
  const [reagentsAdded, setReagentsAdded] = useState<{
    antiA: boolean;
    antiB: boolean;
    antiD: boolean;
  }>({ antiA: false, antiB: false, antiD: false });
  const [mixed, setMixed] = useState<boolean>(false);
  const [selectedBloodGroup, setSelectedBloodGroup] = useState<string>('');
  const [selectedDonorIdx, setSelectedDonorIdx] = useState<number | null>(null);

  // Part B: Biomarker classification ('low' | 'normal' | 'high')
  const [flaggedMarkers, setFlaggedMarkers] = useState<Record<string, 'low' | 'normal' | 'high'>>(
    {},
  );
  const [labDiagIdx, setLabDiagIdx] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState<boolean>(savedResult.completed);

  const allReagentsAdded = reagentsAdded.antiA && reagentsAdded.antiB && reagentsAdded.antiD;
  const allMarkersClassified = Object.keys(flaggedMarkers).length === patient.biomarkers.length;

  const canSubmit =
    mixed &&
    selectedBloodGroup !== '' &&
    selectedDonorIdx !== null &&
    allMarkersClassified &&
    labDiagIdx !== null;

  const handleDropReagent = (well: 'antiA' | 'antiB' | 'antiD') => {
    labAudio.playClick();
    setReagentsAdded((prev) => ({ ...prev, [well]: true }));
  };

  const handleMixPlate = () => {
    labAudio.playSuccess();
    setMixed(true);
  };

  const handleSubmit = () => {
    let score = 0;

    // 25 pts for correct Blood Group
    if (selectedBloodGroup === patient.bloodGroup.label) score += 25;
    // 15 pts for correct compatible donor
    const chosenDonor =
      selectedDonorIdx !== null ? patient.bloodGroup.donorOptions[selectedDonorIdx] : '';
    if (chosenDonor === patient.bloodGroup.correctDonorOption) score += 15;

    // 40 pts for classifying biomarkers accurately
    let correctMarkers = 0;
    patient.biomarkers.forEach((b) => {
      if (flaggedMarkers[b.id] === b.status) correctMarkers++;
    });
    score += Math.round((correctMarkers / patient.biomarkers.length) * 40);

    // 20 pts for clinical diagnosis
    if (labDiagIdx === patient.correctLabDiagnosisIdx) score += 20;

    labAudio.playComplete();
    setSubmitted(true);
    onComplete({
      completed: true,
      score: Math.min(100, score),
      summary: `Кръвна група: ${selectedBloodGroup} · Верни биомаркери: ${correctMarkers}/${patient.biomarkers.length}`,
      recordedValue: selectedBloodGroup,
    });
  };

  const renderWell = (
    key: 'antiA' | 'antiB' | 'antiD',
    title: string,
    serumColor: string,
    reacts: boolean,
  ) => {
    const added = reagentsAdded[key];
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-slate-800 bg-[#0B1119] p-3">
        <div className="text-xs font-semibold text-slate-200">{title}</div>
        {/* Petri / Plate Well */}
        <div className="relative flex h-24 w-24 items-center justify-center rounded-full border-2 border-slate-700 bg-[#F8FAFC] shadow-inner">
          {/* Patient blood drop */}
          <div className="absolute h-14 w-14 rounded-full bg-rose-700/90" />

          {/* Reagent drop overlay before mixing */}
          {added && !mixed && (
            <div
              className="absolute top-3 right-4 h-6 w-6 rounded-full border border-white/50 transition-transform duration-150"
              style={{ backgroundColor: serumColor }}
            />
          )}

          {/* Reaction visualization after mixing */}
          {mixed && reacts && (
            <svg viewBox="0 0 80 80" className="relative z-10 h-16 w-16">
              {/* Clear serum + clumped erythrocytes (agglutination) */}
              <circle cx="40" cy="40" r="34" fill="#FDE8E8" opacity="0.85" />
              <circle cx="24" cy="26" r="6" fill="#991B1B" />
              <circle cx="31" cy="22" r="4.5" fill="#7F1D1D" />
              <circle cx="52" cy="28" r="7" fill="#991B1B" />
              <circle cx="57" cy="35" r="4" fill="#7F1D1D" />
              <circle cx="29" cy="51" r="6.5" fill="#991B1B" />
              <circle cx="45" cy="54" r="5.5" fill="#7F1D1D" />
              <circle cx="40" cy="39" r="5" fill="#991B1B" />
            </svg>
          )}

          {mixed && !reacts && (
            <div className="relative z-10 h-16 w-16 rounded-full bg-rose-700 transition-opacity duration-200" />
          )}
        </div>

        {!added ? (
          <button
            type="button"
            onClick={() => handleDropReagent(key)}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-[#15202E] px-2 text-xs font-medium text-cyan-300 hover:border-cyan-500 hover:text-white"
          >
            <Droplets className="h-3.5 w-3.5" />
            <span>Накапи</span>
          </button>
        ) : (
          <span className="font-mono-tabular text-xs font-medium text-slate-300">
            {mixed
              ? reacts
                ? '▲ Аглутинация (+)'
                : '● Без слепване (-)'
              : 'Готово за разклащане'}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="grid h-full grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Blood Typing Slide & Donor Selection */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D141D] p-4 lg:col-span-5">
        <div className="flex flex-col gap-4">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="font-display text-base font-bold text-white">
              Определяне на кръвна група (AB0 и Rh)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Накапете тест-серумите върху кръвните капки, разклатете плочката и отчетете аглутинацията.
            </p>
          </div>

          {/* 3-Well Agglutination Plate */}
          <div className="grid grid-cols-3 gap-2.5">
            {renderWell('antiA', 'Анти-A', '#2563EB', patient.bloodGroup.antiAReacts)}
            {renderWell('antiB', 'Анти-B', '#EAB308', patient.bloodGroup.antiBReacts)}
            {renderWell('antiD', 'Анти-D (Rh)', '#E2E8F0', patient.bloodGroup.antiDReacts)}
          </div>

          <button
            type="button"
            disabled={!allReagentsAdded || mixed}
            onClick={handleMixPlate}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-cyan-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
          >
            <FlaskConical className="h-4 w-4" />
            <span>
              {mixed
                ? 'Реакцията е отчетена'
                : allReagentsAdded
                  ? 'Разклати плочката и отчети'
                  : 'Първо накапете и трите реагента'}
            </span>
          </button>

          {/* Blood Group Selection Grid */}
          <div className="border-t border-slate-800 pt-3">
            <div className="text-xs font-semibold text-slate-300">
              1. Определете кръвната група на {patient.name}:
            </div>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {BLOOD_GROUP_OPTIONS.map((bg) => {
                const active = selectedBloodGroup === bg;
                const isCorrect = bg === patient.bloodGroup.label;
                let cls = 'border-slate-800 bg-[#121C28] text-slate-300 hover:border-slate-600';
                if (submitted && isCorrect) {
                  cls = 'border-emerald-600 bg-emerald-950/40 text-emerald-200';
                } else if (submitted && active && !isCorrect) {
                  cls = 'border-rose-600 bg-rose-950/40 text-rose-200';
                } else if (active) {
                  cls = 'border-cyan-500 bg-cyan-950/50 text-white';
                }

                return (
                  <button
                    key={bg}
                    type="button"
                    disabled={!mixed || submitted}
                    onClick={() => {
                      labAudio.playClick();
                      setSelectedBloodGroup(bg);
                    }}
                    className={`h-10 rounded-md border font-mono-tabular text-xs font-semibold transition-colors disabled:opacity-50 ${cls}`}
                  >
                    {bg}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Safe Donor Selection */}
          <div className="border-t border-slate-800 pt-3">
            <div className="text-xs font-semibold text-slate-300">
              2. Кой донор е съвместим за спешно кръвопреливане?
            </div>
            <div className="mt-2 flex flex-col gap-1.5">
              {patient.bloodGroup.donorOptions.map((opt, idx) => {
                const active = selectedDonorIdx === idx;
                const isCorrect = opt === patient.bloodGroup.correctDonorOption;
                let cls = 'border-slate-800 bg-[#121C28] text-slate-300 hover:border-slate-600';
                if (submitted && isCorrect) {
                  cls = 'border-emerald-600 bg-emerald-950/40 text-emerald-200';
                } else if (submitted && active && !isCorrect) {
                  cls = 'border-rose-600 bg-rose-950/40 text-rose-200';
                } else if (active) {
                  cls = 'border-cyan-500 bg-cyan-950/50 text-white';
                }

                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={!mixed || submitted}
                    onClick={() => {
                      labAudio.playClick();
                      setSelectedDonorIdx(idx);
                    }}
                    className={`min-h-[42px] rounded-lg border px-3 py-2 text-left text-xs transition-colors disabled:opacity-50 ${cls}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Right: Complete Blood Count (ПКК) & Biochemistry Table */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D141D] p-4 lg:col-span-7">
        <div className="flex flex-col gap-3">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="font-display text-base font-bold text-white">
              Пълна кръвна картина (ПКК) и биохимия
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Сравнете резултатите с референтните стойности и класифицирайте всеки показател.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Показател</th>
                  <th className="py-2 pr-3 font-medium">Резултат</th>
                  <th className="py-2 pr-3 font-medium">Реф. граници</th>
                  <th className="py-2 font-medium text-right">Оценка</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {patient.biomarkers.map((marker) => {
                  const chosen = flaggedMarkers[marker.id];
                  return (
                    <tr key={marker.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-100">{marker.name}</div>
                        <div className="font-mono-tabular text-[11px] text-slate-400">
                          {marker.code}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono-tabular text-sm font-bold text-white">
                        {marker.value}{' '}
                        <span className="text-[11px] font-normal text-slate-400">
                          {marker.unit}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono-tabular text-slate-400">
                        {marker.refMin} – {marker.refMax} {marker.unit}
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex gap-1">
                          {(
                            [
                              { key: 'low', label: '▼ Нисък' },
                              { key: 'normal', label: '● Норма' },
                              { key: 'high', label: '▲ Висок' },
                            ] as const
                          ).map((btn) => {
                            const active = chosen === btn.key;
                            const isCorrect = marker.status === btn.key;
                            let cls =
                              'border-slate-800 bg-[#121C28] text-slate-400 hover:border-slate-600 hover:text-slate-200';
                            if (submitted && isCorrect) {
                              cls = 'border-emerald-600 bg-emerald-950/50 text-emerald-300';
                            } else if (submitted && active && !isCorrect) {
                              cls = 'border-rose-600 bg-rose-950/50 text-rose-300';
                            } else if (active) {
                              cls = 'border-cyan-500 bg-cyan-950/60 text-white';
                            }

                            return (
                              <button
                                key={btn.key}
                                type="button"
                                disabled={submitted}
                                onClick={() => {
                                  labAudio.playClick();
                                  setFlaggedMarkers((prev) => ({
                                    ...prev,
                                    [marker.id]: btn.key,
                                  }));
                                }}
                                className={`h-9 rounded border px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors ${cls}`}
                              >
                                {btn.label}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Clinical conclusion */}
          <div className="border-t border-slate-800 pt-3">
            <div className="text-xs font-semibold text-rose-400">
              3. Клинично заключение от лабораторните изследвания
            </div>
            <p className="mt-1 text-sm font-medium text-slate-100">
              {patient.labDiagnosisQuestion}
            </p>
            <div className="mt-2 flex flex-col gap-1.5">
              {patient.labDiagnosisOptions.map((opt, idx) => {
                const active = labDiagIdx === idx;
                const isCorrect = idx === patient.correctLabDiagnosisIdx;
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
                      setLabDiagIdx(idx);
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
                  ? 'Потвърди лабораторните изследвания'
                  : 'Завършете теста за кръвна група и всички показатели'}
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
              <span>Към Станция 3: Измерване на пулс</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
