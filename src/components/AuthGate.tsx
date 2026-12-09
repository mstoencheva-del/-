import React, { useState } from 'react';
import { LogIn, ShieldCheck, AlertCircle, Loader2 } from 'lucide-react';
import { labAudio } from '../utils/audio';

interface AuthGateProps {
  loading: boolean;
  domainError: string | null;
  onSignIn: () => Promise<void>;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  loading,
  domainError,
  onSignIn,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleLogin = async () => {
    labAudio.playClick();
    setAuthError(null);
    setSigningIn(true);
    try {
      await onSignIn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('Прозорецът за вход беше затворен преди да изберете профил.');
      } else if (msg.includes('popup-blocked')) {
        setAuthError(
          'Браузърът блокира изскачащия прозорец. Разрешете pop-up прозорците и опитайте отново.',
        );
      } else {
        setAuthError('Неуспешен вход с Google профил. Моля, опитайте отново.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="relative flex h-dvh w-full items-center overflow-hidden bg-[#070B10] text-slate-100 select-none">
      {/* Same backdrop as TitleScreen for seamless identity */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#070B10] via-[#0E1722] to-[#1A0D14]">
        <img
          src="/src/assets/images/cardio_lab_title_backdrop_1795938362861.jpg"
          alt="Медицинска лаборатория по сърдечносъдова диагностика"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-right opacity-80"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      </div>

      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(7,11,16,0.97) 0%, rgba(7,11,16,0.92) 48%, rgba(7,11,16,0.50) 80%, rgba(7,11,16,0.28) 100%)',
        }}
      />

      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col justify-between px-8 py-8 md:px-14 md:py-10">
        <div className="flex items-center gap-2.5 text-xs font-medium text-slate-400">
          <span>Паралелка 1:1</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular text-cyan-400">@pghtt.net</span>
          <span aria-hidden="true">·</span>
          <span>Електронно отчитане</span>
        </div>

        <div className="my-auto flex flex-col gap-6 py-4">
          <div>
            <svg
              viewBox="0 0 460 88"
              className="w-full max-w-[420px]"
              role="img"
              aria-label="КардиоЛаб — Вход за ученици и учители"
            >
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
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-300 md:text-base">
              Влезте с Вашия училищен Google профил в домейна{' '}
              <span className="font-mono-tabular font-semibold text-cyan-400">@pghtt.net</span>, за да
              се отчетат присъствието и резултатите Ви от 5-те лабораторни станции.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0D141D]/95 p-5 max-w-lg">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-cyan-400" />
              <div className="text-xs leading-relaxed text-slate-300">
                <div className="font-semibold text-slate-100">
                  Защитен училищен достъп 1:1
                </div>
                <p className="mt-1 text-slate-400">
                  Влизането, времето на работа и оценките по всяка станция се записват автоматично
                  към Вашия ученически профил.
                </p>
              </div>
            </div>

            {(domainError || authError) && (
              <div
                className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{domainError || authError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={loading || signingIn}
              onClick={handleLogin}
              className="mt-4 flex h-12 w-full items-center justify-center gap-2.5 rounded-lg bg-rose-600 px-6 text-sm font-semibold text-white transition-all hover:bg-rose-500 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading || signingIn ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Проверка на профила...</span>
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  <span>Вход с училищен профил (@pghtt.net)</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="text-xs text-slate-500">
          Достъпът е ограничен до потребители с потвърден профил @pghtt.net.
        </div>
      </div>
    </div>
  );
};
