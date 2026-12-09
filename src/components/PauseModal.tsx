import React from 'react';
import { Play, RotateCcw, LogOut } from 'lucide-react';
import { labAudio } from '../utils/audio';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onExitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRestart,
  onExitToTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-700 bg-[#0F1722] p-6 text-slate-100">
        <h2 id="pause-title" className="font-display text-xl font-bold text-white">
          Упражнението е на пауза
        </h2>
        <p className="mt-1.5 text-sm text-slate-400">
          Можете да продължите от текущата станция, да започнете отначало или да смените пациента.
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => {
              labAudio.playClick();
              onResume();
            }}
            className="flex h-11 items-center justify-center gap-2 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-cyan-500"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Продължи работата</span>
          </button>

          <button
            type="button"
            onClick={() => {
              labAudio.playClick();
              onRestart();
            }}
            className="flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#15202E] px-4 text-sm font-medium text-slate-200 transition-colors hover:bg-[#1D2B3D]"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Започни същия случай отначало</span>
          </button>

          <button
            type="button"
            onClick={() => {
              labAudio.playClick();
              onExitToTitle();
            }}
            className="flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-800 bg-transparent px-4 text-sm font-medium text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-200"
          >
            <LogOut className="h-4 w-4" />
            <span>Избери друг пациент</span>
          </button>
        </div>
      </div>
    </div>
  );
};
