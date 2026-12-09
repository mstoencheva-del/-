import React, { useState } from 'react';
import { Save, X, UserCheck } from 'lucide-react';
import { StudentProfile } from '../utils/tracking';
import { labAudio } from '../utils/audio';

interface StudentProfileModalProps {
  profile: StudentProfile;
  onSave: (displayName: string, className: string, studentNumber: number) => Promise<void>;
  onClose: () => void;
}

export const StudentProfileModal: React.FC<StudentProfileModalProps> = ({
  profile,
  onSave,
  onClose,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [className, setClassName] = useState(profile.className || '');
  const [studentNumber, setStudentNumber] = useState(
    profile.studentNumber > 0 ? String(profile.studentNumber) : '',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setError('Моля, въведете име и фамилия.');
      return;
    }
    const parsedNum = studentNumber.trim() === '' ? 0 : Number(studentNumber);
    if (!Number.isInteger(parsedNum) || parsedNum < 0 || parsedNum > 50) {
      setError('Номерът в клас трябва да бъде число между 1 и 50.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(trimmedName.slice(0, 100), className.trim().slice(0, 20), parsedNum);
      labAudio.playSuccess();
      onClose();
    } catch {
      setError('Неуспешен запис на профила. Опитайте отново.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-700 bg-[#0E1621] p-6 text-slate-100">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <UserCheck className="h-5 w-5 text-cyan-400" />
            <h2 id="profile-modal-title" className="font-display text-lg font-bold text-white">
              Данни за ученика
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              labAudio.playClick();
              onClose();
            }}
            aria-label="Затвори"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-400">
              Училищен профил
            </label>
            <div className="mt-1 rounded-lg border border-slate-800 bg-[#090E15] px-3 py-2 font-mono-tabular text-xs text-cyan-400">
              {profile.email}
            </div>
          </div>

          <div>
            <label
              htmlFor="student-name-input"
              className="block text-xs font-medium text-slate-300"
            >
              Име и фамилия
            </label>
            <input
              id="student-name-input"
              type="text"
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="напр. Иван Петров"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B121B] px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="student-class-input"
                className="block text-xs font-medium text-slate-300"
              >
                Клас / паралелка
              </label>
              <input
                id="student-class-input"
                type="text"
                maxLength={20}
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="напр. 8А"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B121B] px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="student-num-input"
                className="block text-xs font-medium text-slate-300"
              >
                № в клас
              </label>
              <input
                id="student-num-input"
                type="number"
                min={1}
                max={50}
                value={studentNumber}
                onChange={(e) => setStudentNumber(e.target.value)}
                placeholder="1–50"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B121B] px-3 py-2.5 font-mono-tabular text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <div className="mt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => {
                labAudio.playClick();
                onClose();
              }}
              className="h-10 rounded-lg border border-slate-700 bg-[#15202E] px-4 text-xs font-medium text-slate-300 hover:bg-[#1D2B3D]"
            >
              Отказ
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex h-10 items-center gap-2 rounded-lg bg-cyan-600 px-5 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Записване...' : 'Запази данните'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
