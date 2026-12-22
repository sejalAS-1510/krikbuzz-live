import { WifiOff } from 'lucide-react';
import { getTeamColor } from '../../utils/matchHelpers.js';

export default function StickyScoreBar({
  match,
  visible = false,
  isPreview = false,
  connectionLost = false,
  connectionStatus = null,
}) {
  const state = match?.state;
  const innings = state?.currentInnings;

  if (!state || !innings) {
    return null;
  }

  const battingCode = innings.battingTeamCode;
  const battingColor = getTeamColor(battingCode);
  const isCompleted = state.status === 'completed';
  const isChase = innings.inningsNumber === 2 && state.target !== null;
  const effectiveStatus = connectionLost ? 'offline' : connectionStatus;

  const rightSummary = (() => {
    if (isCompleted && state.result?.summary) {
      return state.result.summary;
    }
    if (isChase) {
      return `Need ${innings.remainingRuns} off ${innings.remainingLegalBalls}`;
    }
    if (innings.totalDeliveries === 0) {
      return 'Pre-match';
    }
    return `CRR ${innings.runRate.toFixed(2)}`;
  })();

  return (
    <div
      data-testid="sticky-score-bar"
      aria-hidden={!visible}
      className={`fixed inset-x-0 top-[61px] z-20 border-b border-[#1E2D42] bg-[#0C1523]/95 backdrop-blur-sm transition-opacity duration-150 ${
        visible ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      <div className="mx-auto flex h-11 w-full max-w-[1400px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: battingColor }}
            aria-hidden="true"
          />
          <span className="text-xs font-bold tracking-wide text-[#F8FAFC] sm:text-sm">
            {battingCode}
          </span>
          <span className="tabular-nums text-sm font-extrabold text-[#F8FAFC] sm:text-base">
            {innings.totalRuns}
            <span className="text-[#A3B1C6]">/{innings.wickets}</span>
          </span>
          <span className="tabular-nums text-xs text-[#CBD5E1]">({innings.oversDisplay})</span>
          {(effectiveStatus === 'offline' || effectiveStatus === 'reconnecting') && (
            <WifiOff
              className="h-3.5 w-3.5 shrink-0 text-[#FBBF24]"
              aria-label={effectiveStatus === 'offline' ? 'Offline' : 'Reconnecting'}
            />
          )}
        </div>

        <div className="flex min-w-0 items-center gap-2">
          {effectiveStatus === 'live' && !isPreview && (
            <span className="hidden items-center gap-1 rounded border border-[#10B981]/45 bg-[#10B981]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#6EE7B7] sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
              Live
            </span>
          )}
          {isPreview && (
            <span className="hidden rounded border border-[#10B981]/35 bg-[#10B981]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#6EE7B7] sm:inline-flex">
              Preview
            </span>
          )}
          <span
            className={`tabular-nums truncate text-xs font-semibold sm:text-[13px] ${
              isChase && !isCompleted ? 'text-[#6EE7B7]' : 'text-[#F8FAFC]'
            }`}
          >
            {rightSummary}
          </span>
        </div>
      </div>
    </div>
  );
}
