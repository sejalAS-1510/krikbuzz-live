import { Trophy } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import EmptyState from '../common/EmptyState.jsx';

const getRankStyle = (rank) => {
  if (rank === 1) return 'border-[#FBBF24]/60 bg-[#FBBF24]/15 text-[#FDE68A]';
  if (rank === 2) return 'border-[#CBD5E1]/40 bg-[#CBD5E1]/10 text-[#E2E8F0]';
  if (rank === 3) return 'border-[#D97706]/50 bg-[#D97706]/15 text-[#FCD34D]';
  return 'border-[#1E2D42] bg-[#0C1523] text-[#94A3B8]';
};

export default function Leaderboard({ entries = [] }) {
  const { user } = useAuth();

  if (!entries.length) {
    return (
      <EmptyState
        icon={Trophy}
        title="No leaderboard rankings yet"
        description="Points appear here once fans start predicting upcoming overs."
      />
    );
  }

  return (
    <section
      aria-label="Prediction leaderboard"
      className="rounded-xl border border-[#1E2D42] bg-[#111C2B]"
    >
      <div className="flex items-center justify-between border-b border-[#1E2D42] px-4 py-3">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#F8FAFC]">Leaderboard</h2>
        </div>
        <span className="text-[11px] text-[#94A3B8]">Points</span>
      </div>

      <ol className="divide-y divide-[#1E2D42]/70">
        {entries.map((entry) => {
          const isCurrentUser = Boolean(user && entry.userId && entry.userId === user.id);

          return (
            <li
              key={entry.userId || entry.rank}
              className={`flex items-center justify-between gap-3 px-4 py-2.5 ${
                isCurrentUser ? 'bg-[#10B981]/10' : ''
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold ${getRankStyle(
                    entry.rank
                  )}`}
                  aria-label={`Rank ${entry.rank}`}
                >
                  {entry.rank}
                </span>
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#1E2D42] bg-[#0C1523] text-[10px] font-semibold text-[#F8FAFC]"
                  aria-hidden="true"
                >
                  {entry.initials}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-[#F8FAFC]">
                    {entry.name}
                    {isCurrentUser && (
                      <span className="ml-1.5 text-[10px] font-semibold text-[#10B981]">(You)</span>
                    )}
                  </p>
                </div>
              </div>

              <span className="tabular-nums shrink-0 text-xs font-bold text-[#F8FAFC]">
                {entry.points} <span className="font-normal text-[#94A3B8]">pts</span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
