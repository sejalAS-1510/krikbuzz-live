import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Lock, Target } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';

const BUCKETS = [
  { id: '0-5', label: '0–5 runs', description: 'Tight over' },
  { id: '6-10', label: '6–10 runs', description: 'Par scoring' },
  { id: '11+', label: '11+ runs', description: 'Big over' },
];

export default function PredictionCard({ match, available = true }) {
  const { isAuthenticated } = useAuth();
  const innings = match?.state?.currentInnings;
  const isCompleted = match?.state?.status === 'completed';
  const maxOvers = match?.state?.config?.oversPerInnings || 5;

  const upcomingOver = innings
    ? Math.min(maxOvers, innings.currentOverDeliveries?.length > 0 ? innings.currentOverNumber + 1 : innings.currentOverNumber)
    : 1;

  const [selectedBucket, setSelectedBucket] = useState(null);
  const [lockedBucket, setLockedBucket] = useState(null);
  const [previewResult, setPreviewResult] = useState(null); // null | 'exact' | 'near'

  useEffect(() => {
    setSelectedBucket(null);
    setLockedBucket(null);
    setPreviewResult(null);
  }, [upcomingOver, match?.state?.status]);

  const handleLock = () => {
    if (!selectedBucket) return;
    setLockedBucket(selectedBucket);
    setPreviewResult(null);
  };

  const handleReset = () => {
    setLockedBucket(null);
    setSelectedBucket(null);
    setPreviewResult(null);
  };

  if (!available) {
    return (
      <section
        aria-label="Predict next over"
        className="rounded-xl border border-[#1E2D42] bg-[#111C2B] p-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]">
              <Target className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">Predict Next Over</h2>
              <p className="text-[11px] text-[#A3B1C6]">Coming soon</p>
            </div>
          </div>
          <span className="rounded bg-[#0C1523] px-2 py-0.5 text-[10px] font-medium text-[#A3B1C6]">
            +10 exact · +3 near
          </span>
        </div>
        <p className="mt-3 rounded-lg border border-[#1E2D42] bg-[#0C1523] px-3 py-3 text-xs leading-relaxed text-[#A3B1C6]">
          Over predictions and automatic scoring will be enabled once the predictions service is connected.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Predict next over"
      className="rounded-xl border border-[#1E2D42] bg-[#111C2B] p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]">
            <Target className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">Predict Next Over</h2>
            <p className="text-[11px] text-[#94A3B8]">
              {isCompleted ? 'Match completed' : `Upcoming: Over ${upcomingOver}`}
            </p>
          </div>
        </div>
        <span className="rounded bg-[#0C1523] px-2 py-0.5 text-[10px] font-medium text-[#94A3B8]">
          +10 exact · +3 near
        </span>
      </div>

      {isCompleted ? (
        <p className="mt-4 rounded-lg border border-[#1E2D42] bg-[#0C1523] px-3 py-3 text-xs text-[#94A3B8]">
          Over predictions are closed because this match has finished.
        </p>
      ) : (
        <>
          <div
            className="mt-3.5 grid grid-cols-3 gap-2"
            role="radiogroup"
            aria-label={`Runs scored in Over ${upcomingOver}`}
          >
            {BUCKETS.map((bucket) => {
              const isSelected = (lockedBucket || selectedBucket) === bucket.id;
              const disabled = !isAuthenticated || Boolean(lockedBucket);

              return (
                <button
                  key={bucket.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={disabled}
                  onClick={() => setSelectedBucket(bucket.id)}
                  className={`flex min-h-[58px] flex-col items-center justify-center rounded-lg border px-2 py-2 text-center transition-colors ${
                    isSelected
                      ? 'border-[#10B981] bg-[#10B981]/15 text-[#F8FAFC]'
                      : 'border-[#1E2D42] bg-[#0C1523] text-[#F8FAFC] hover:border-[#2A3E59]'
                  } ${disabled ? 'cursor-not-allowed opacity-70' : ''}`}
                >
                  <span className="tabular-nums text-xs font-bold">{bucket.label}</span>
                  <span className="mt-0.5 text-[10px] text-[#94A3B8]">{bucket.description}</span>
                </button>
              );
            })}
          </div>

          {!isAuthenticated ? (
            <div className="mt-3.5 flex items-center justify-between gap-3 rounded-lg border border-[#1E2D42] bg-[#0C1523] px-3 py-2.5">
              <p className="text-xs text-[#94A3B8]">Sign in to lock your over prediction.</p>
              <Link
                to="/login"
                className="inline-flex min-h-[34px] shrink-0 items-center rounded-md bg-[#10B981] px-3 text-xs font-semibold text-[#080F1A] transition-colors hover:bg-[#059669] hover:text-[#F8FAFC]"
              >
                Log in
              </Link>
            </div>
          ) : !lockedBucket ? (
            <button
              type="button"
              onClick={handleLock}
              disabled={!selectedBucket}
              className="mt-3.5 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#10B981] px-4 text-xs font-semibold text-[#080F1A] transition-colors hover:bg-[#059669] hover:text-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Lock Prediction
            </button>
          ) : (
            <div className="mt-3.5 space-y-2.5">
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-lg border border-[#10B981]/35 bg-[#10B981]/10 px-3 py-2 text-xs"
              >
                <span className="flex items-center gap-1.5 font-medium text-[#6EE7B7]">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Locked: {lockedBucket} runs (local preview)
                </span>
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-[11px] font-medium text-[#94A3B8] underline hover:text-[#F8FAFC]"
                >
                  Change
                </button>
              </div>

              {previewResult === 'exact' && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-lg border border-[#10B981]/50 bg-[#10B981]/15 px-3 py-2 text-xs text-[#6EE7B7]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Exact match preview: <strong>+10 points</strong>
                  </span>
                </div>
              )}

              {previewResult === 'near' && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-lg border border-[#FBBF24]/45 bg-[#FBBF24]/10 px-3 py-2 text-xs text-[#FDE68A]"
                >
                  <Target className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Adjacent bucket preview: <strong>+3 points</strong>
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] text-[#94A3B8]">
                <span>Preview state:</span>
                <button
                  type="button"
                  onClick={() => setPreviewResult('exact')}
                  className="rounded border border-[#1E2D42] bg-[#0C1523] px-2 py-0.5 hover:border-[#10B981] hover:text-[#6EE7B7]"
                >
                  Correct (+10)
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewResult('near')}
                  className="rounded border border-[#1E2D42] bg-[#0C1523] px-2 py-0.5 hover:border-[#FBBF24] hover:text-[#FDE68A]"
                >
                  Adjacent (+3)
                </button>
              </div>
            </div>
          )}

          <p className="mt-2.5 text-[11px] text-[#94A3B8]">
            Scoring: +10 exact bucket, +3 adjacent bucket. Local preview only — not submitted to server.
          </p>
        </>
      )}
    </section>
  );
}
