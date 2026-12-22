import { useMemo, useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import EmptyState from '../common/EmptyState.jsx';
import { buildPlayerMap, getDeliveryDisplay } from '../../utils/matchHelpers.js';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'boundaries', label: 'Boundaries' },
  { id: 'wickets', label: 'Wickets' },
];

export default function CommentaryFeed({ balls = [], match }) {
  const [filter, setFilter] = useState('all');
  const playerMap = useMemo(() => buildPlayerMap(match?.state), [match?.state]);

  const filteredBalls = useMemo(() => {
    const ordered = [...balls].sort((a, b) => b.seq - a.seq);
    if (filter === 'boundaries') {
      return ordered.filter((b) => b.batRuns === 4 || b.batRuns === 6);
    }
    if (filter === 'wickets') {
      return ordered.filter((b) => b.isWicket || b.type === 'wicket');
    }
    return ordered;
  }, [balls, filter]);

  if (!balls.length) {
    return (
      <EmptyState
        icon={MessageSquareText}
        title="No ball-by-ball commentary yet"
        description="Deliveries, boundaries, wickets, and over summaries will appear here as play progresses."
      />
    );
  }

  return (
    <section
      aria-label="Ball-by-ball commentary"
      className="rounded-xl border border-[#1E2D42] bg-[#111C2B]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2D42] px-4 py-3">
        <h2 className="text-sm font-semibold text-[#F8FAFC]">Ball-by-Ball Commentary</h2>

        <div className="flex items-center gap-1.5" role="group" aria-label="Filter commentary">
          {FILTERS.map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(item.id)}
                className={`inline-flex min-h-[32px] items-center rounded-md border px-2.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#10B981] bg-[#10B981]/15 text-[#6EE7B7]'
                    : 'border-[#1E2D42] bg-[#0C1523] text-[#94A3B8] hover:border-[#2A3E59] hover:text-[#F8FAFC]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {filteredBalls.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-[#A3B1C6]">
          No {filter} recorded yet. Try switching back to All deliveries.
        </div>
      ) : (
        <ul
          tabIndex={0}
          aria-label="Delivery commentary list"
          className="scroll-thin divide-y divide-[#1E2D42]/70 lg:max-h-[540px] lg:overflow-y-auto"
        >
          {filteredBalls.map((ball) => {
            const display = getDeliveryDisplay(ball);
            const batterName = playerMap[ball.batterId]?.name || ball.batterId;
            const bowlerName = playerMap[ball.bowlerId]?.name || ball.bowlerId;
            const teamCode =
              ball.inningsNumber === 1
                ? match?.state?.completedInnings?.[0]?.battingTeamCode ||
                  match?.state?.currentInnings?.battingTeamCode
                : match?.state?.currentInnings?.battingTeamCode;

            return (
              <li key={`${ball.cycleId}-${ball.seq}`}>
                {ball.isOverComplete && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2D42]/60 bg-[#0C1523] px-4 py-2 text-xs">
                    <span className="font-semibold text-[#F8FAFC]">
                      End of Over {ball.overNumber}{' '}
                      <span className="font-normal text-[#94A3B8]">
                        (Innings {ball.inningsNumber})
                      </span>
                    </span>
                    <span className="tabular-nums text-[#94A3B8]">
                      Over:{' '}
                      <strong className="text-[#F8FAFC]">
                        {ball.completedOverRuns ?? ball.overRuns} runs
                      </strong>{' '}
                      · {teamCode} {ball.scoreAfter}/{ball.wicketsAfter}
                    </span>
                  </div>
                )}

                <div className="flex items-start gap-3 px-4 py-3 hover:bg-[#0C1523]/40">
                  <div className="flex w-11 shrink-0 flex-col items-center gap-1 pt-0.5">
                    <span className="tabular-nums text-[11px] font-semibold text-[#94A3B8]">
                      {ball.isLegalDelivery ? ball.oversAfter : `${ball.overNumber - 1}.•`}
                    </span>
                    <span
                      className={`tabular-nums flex h-8 min-w-[32px] items-center justify-center rounded-full border px-1.5 text-[11px] font-bold ${display.className}`}
                      aria-label={display.textLabel}
                      title={display.textLabel}
                    >
                      {display.label}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <p className="font-medium text-[#F8FAFC]">
                        {bowlerName} to {batterName}
                      </p>
                      <span className="tabular-nums text-[11px] font-medium text-[#A3B1C6]">
                        {ball.scoreAfter}/{ball.wicketsAfter}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
                      {ball.commentary || `${display.textLabel}.`}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
