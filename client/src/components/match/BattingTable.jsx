import { formatDismissalText } from '../../utils/matchHelpers.js';

function BatIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="inline-block shrink-0 text-[#10B981]"
      aria-hidden="true"
    >
      <path
        d="M11.8 2L14 4.2L6.8 11.4L4.6 9.2L11.8 2Z"
        fill="currentColor"
        fillOpacity="0.85"
      />
      <path d="M4.6 9.2L2 14L6.8 11.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export default function BattingTable({ innings, playerMap }) {
  if (!innings?.battingStats) {
    return null;
  }

  const batters = Object.values(innings.battingStats).filter(
    (b) =>
      b.ballsFaced > 0 ||
      b.runs > 0 ||
      b.isOut ||
      b.playerId === innings.strikerId ||
      b.playerId === innings.nonStrikerId
  );

  const isInProgress = innings.status === 'in_progress';

  return (
    <div className="overflow-x-auto scroll-thin">
      <table className="w-full min-w-[320px] border-collapse text-left text-xs sm:text-sm">
        <caption className="sr-only">{innings.battingTeamName} batting scorecard</caption>
        <thead>
          <tr className="border-b border-[#1E2D42] bg-[#0C1523] text-[11px] font-semibold uppercase tracking-wide text-[#94A3B8]">
            <th scope="col" className="px-3 py-2.5 sm:px-4">
              Batter
            </th>
            <th scope="col" className="px-2 py-2.5 text-right">
              R
            </th>
            <th scope="col" className="px-2 py-2.5 text-right">
              B
            </th>
            <th scope="col" className="px-2 py-2.5 text-right">
              4s
            </th>
            <th scope="col" className="px-2 py-2.5 text-right">
              6s
            </th>
            <th scope="col" className="px-3 py-2.5 text-right sm:px-4">
              SR
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#1E2D42]/70">
          {batters.map((batter) => {
            const isStriker = isInProgress && batter.playerId === innings.strikerId;
            const isNonStriker = isInProgress && batter.playerId === innings.nonStrikerId;
            const dismissalText = formatDismissalText(batter.dismissal, playerMap);

            return (
              <tr
                key={batter.playerId}
                className={isStriker ? 'bg-[#10B981]/[0.06]' : 'hover:bg-[#0C1523]/50'}
              >
                <td className="px-3 py-2.5 sm:px-4">
                  <div className="flex items-center gap-1.5 font-medium text-[#F8FAFC]">
                    <span className="truncate">{batter.name}</span>
                    {isStriker && (
                      <>
                        <BatIcon />
                        <span className="sr-only">(on strike)</span>
                      </>
                    )}
                    {isNonStriker && (
                      <span className="sr-only">(non-striker)</span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">{dismissalText}</p>
                </td>
                <td className="tabular-nums px-2 py-2.5 text-right font-bold text-[#F8FAFC]">
                  {batter.runs}
                </td>
                <td className="tabular-nums px-2 py-2.5 text-right text-[#94A3B8]">
                  {batter.ballsFaced}
                </td>
                <td className="tabular-nums px-2 py-2.5 text-right text-[#38BDF8]">
                  {batter.fours}
                </td>
                <td className="tabular-nums px-2 py-2.5 text-right text-[#A78BFA]">
                  {batter.sixes}
                </td>
                <td className="tabular-nums px-3 py-2.5 text-right text-[#94A3B8] sm:px-4">
                  {batter.strikeRate.toFixed(1)}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-[#1E2D42] bg-[#0C1523]/70 text-xs">
            <td colSpan={6} className="px-3 py-2.5 sm:px-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#94A3B8]">
                  Extras:{' '}
                  <strong className="tabular-nums text-[#FBBF24]">
                    {innings.extras?.total ?? 0}
                  </strong>{' '}
                  <span className="tabular-nums">
                    (WD {innings.extras?.wides ?? 0}, NB {innings.extras?.noBalls ?? 0})
                  </span>
                </span>
                <span className="tabular-nums font-semibold text-[#F8FAFC]">
                  Total: {innings.totalRuns}/{innings.wickets} ({innings.oversDisplay} ov)
                </span>
              </div>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
