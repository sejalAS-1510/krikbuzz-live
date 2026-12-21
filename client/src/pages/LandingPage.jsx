import { useCallback, useEffect, useState } from 'react';
import { Activity, AlertCircle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { fetchHealthStatus } from '../services/api.js';

export default function LandingPage() {
  const [status, setStatus] = useState('checking');
  const [errorMessage, setErrorMessage] = useState('');

  const checkBackend = useCallback(async (signal) => {
    setStatus('checking');
    setErrorMessage('');

    try {
      await fetchHealthStatus({ signal });
      setStatus('connected');
    } catch (error) {
      if (error.name === 'AbortError') {
        return;
      }
      setStatus('offline');
      setErrorMessage(error.message || 'Unable to reach backend API');
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    checkBackend(controller.signal);

    return () => controller.abort();
  }, [checkBackend]);

  return (
    <main className="min-h-screen bg-gradient-to-b from-navy-950 via-navy-900 to-navy-950 px-4 py-12 flex items-center justify-center">
      <section className="w-full max-w-lg rounded-2xl border border-navy-700/80 bg-navy-900/90 p-8 shadow-2xl shadow-black/40 backdrop-blur-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
            <Activity className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Krikbuzz Live
            </h1>
            <p className="text-sm font-medium text-emerald-400">
              Live Cricket Match Centre
            </p>
          </div>
        </div>

        <p className="mb-8 text-sm leading-relaxed text-slate-300">
          Real-time match centre foundation initialized. Live scoreboard, ball-by-ball updates,
          automated simulation, predictions, fan chat, and AI features will be added in upcoming
          milestones.
        </p>

        <div className="rounded-xl border border-navy-700 bg-navy-950/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Backend Status
              </p>
              <p className="mt-1 text-xs text-slate-500">GET /api/health</p>
            </div>

            {status === 'checking' && (
              <span className="inline-flex items-center gap-2 rounded-full bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" aria-hidden="true" />
                Checking...
              </span>
            )}

            {status === 'connected' && (
              <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-400 ring-1 ring-emerald-500/30">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Connected
              </span>
            )}

            {status === 'offline' && (
              <span className="inline-flex items-center gap-2 rounded-full bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-400 ring-1 ring-rose-500/30">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Disconnected
              </span>
            )}
          </div>

          {status === 'offline' && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-navy-800 pt-3">
              <p className="text-xs text-rose-300">{errorMessage}</p>
              <button
                type="button"
                onClick={() => checkBackend()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-navy-950 transition hover:bg-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2 focus:ring-offset-navy-950"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
