import { useEffect, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import BattingTable from './BattingTable.jsx';
import BowlingTable from './BowlingTable.jsx';
import EmptyState from '../common/EmptyState.jsx';
import { buildPlayerMap } from '../../utils/matchHelpers.js';

export default function Scorecard({ match }) {
  const state = match?.state;
  const inningsList = [];

  if (state?.completedInnings?.length) {
    inningsList.push(...state.completedInnings);
  }
  if (state?.currentInnings && state.status !== 'completed') {
    inningsList.push(state.currentInnings);
  }

  const defaultIndex = Math.max(0, inningsList.length - 1);
  const [selectedIndex, setSelectedIndex] = useState(defaultIndex);

  useEffect(() => {
    setSelectedIndex(Math.max(0, inningsList.length - 1));
  }, [inningsList.length, match?.matchId, match?.cycleId]);

  if (!state || inningsList.length === 0) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="Scorecard not available yet"
        description="Batting and bowling figures will appear once the first ball is bowled."
      />
    );
  }

  const activeInnings = inningsList[Math.min(selectedIndex, inningsList.length - 1)];
  const playerMap = buildPlayerMap(state);

  if (activeInnings.totalDeliveries === 0 && inningsList.length === 1) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="Waiting for first delivery"
        description={`${activeInnings.battingTeamName} are scheduled to bat first. Player figures will appear here once play starts.`}
      />
    );
  }

  return (
    <div className="space-y-4">
      {inningsList.length > 1 && (
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="Select innings scorecard"
        >
          {inningsList.map((inn, idx) => {
            const selected = idx === selectedIndex;
            return (
              <button
                key={inn.inningsNumber}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setSelectedIndex(idx)}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                  selected
                    ? 'border-[#10B981] bg-[#10B981]/15 text-[#F8FAFC]'
                    : 'border-[#1E2D42] bg-[#111C2B] text-[#94A3B8] hover:border-[#2A3E59] hover:text-[#F8FAFC]'
                }`}
              >
                <span>
                  {inn.inningsNumber === 1 ? '1st Inn' : '2nd Inn'}: {inn.battingTeamCode}
                </span>
                <span className="tabular-nums text-[#94A3B8]">
                  {inn.totalRuns}/{inn.wickets}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-[#1E2D42] bg-[#111C2B]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2D42] px-4 py-3">
          <h2 className="text-sm font-semibold text-[#F8FAFC]">
            {activeInnings.battingTeamName} Batting
          </h2>
          <span className="tabular-nums text-xs text-[#94A3B8]">
            RR {activeInnings.runRate.toFixed(2)}
          </span>
        </div>
        <BattingTable innings={activeInnings} playerMap={playerMap} />
      </div>

      <div className="overflow-hidden rounded-xl border border-[#1E2D42] bg-[#111C2B]">
        <div className="border-b border-[#1E2D42] px-4 py-3">
          <h2 className="text-sm font-semibold text-[#F8FAFC]">
            {activeInnings.bowlingTeamName} Bowling
          </h2>
        </div>
        <BowlingTable innings={activeInnings} />
      </div>
    </div>
  );
}
