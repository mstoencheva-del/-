import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Възникна неочаквана грешка.',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      let displayDetail = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed.error) {
          displayDetail = `${parsed.error}${parsed.path ? ` (${parsed.operationType}: ${parsed.path})` : ''}`;
        }
      } catch {
        // Keep raw message if not JSON
      }

      return (
        <div className="flex min-h-dvh w-full items-center justify-center bg-[#070B10] p-6 text-slate-100">
          <div className="w-full max-w-lg rounded-xl border border-rose-500/40 bg-[#0E1621] p-6">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h1 className="font-display text-lg font-bold text-white">
                Грешка при връзка със системата за отчитане
              </h1>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Проверете дали сте влезли с потвърден училищен профил в домейна{' '}
              <span className="font-mono-tabular text-cyan-400">@pghtt.net</span> и презаредете
              страницата.
            </p>
            <div className="mt-3 rounded-lg border border-slate-800 bg-[#080D14] p-3 font-mono-tabular text-xs text-slate-400 break-words">
              {displayDetail}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 flex h-11 items-center justify-center gap-2 rounded-lg bg-cyan-600 px-5 text-sm font-semibold text-white hover:bg-cyan-500"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Презареди приложението</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
