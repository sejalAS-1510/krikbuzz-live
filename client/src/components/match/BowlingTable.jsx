export default function BowlingTable({ innings }) {
  if (!innings?.bowlingStats) {
    return null;
  }

  const bowlers = Object.values(innings.bowlingStats).filter(
    (b) => b.legalBalls > 0 || b.runsConceded > 0 || b.wickets > 0 || b.playerId === innings.bowlerId
  );

  const isInProgress = innings.status === 'in_progress';

  return (
    <div className="overflow-x-auto scroll-thin">
      <table className="w-full min-w-[300px] border-collapse text-left text-xs sm:text-sm">
        <caption className="sr-only">{innings.bowlingTeamName} bowling figures</caption>
        <thead>
          <tr className="border-b border-[#1E2D42] bg-[#0C1523] text-[11px] font-semibold uppercase tracking-wide text-[#94A3B8]">
            <th scope="col" className="px-3 py-2.5 sm:px-4">
              Bowler
            </th>
            <th scope="col" className="px-2 py-2.5 text-right">
              O
            </th>
            <th scope="col" className="px-2 py-2.5 text-right">
              R
            </th>
            <th scope="col" className="px-2 py-2.5 text-right">
              W
            </th>
            <th scope="col" className="px-3 py-2.5 text-right sm:px-4">
              ECON
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#1E2D42]/70">
          {bowlers.map((bowler) => {
            const isActive = isInProgress && bowler.playerId === innings.bowlerId;

            return (
              <tr
                key={bowler.playerId}
                className={isActive ? 'bg-[#10B981]/[0.06]' : 'hover:bg-[#0C1523]/50'}
              >
                <td className="px-3 py-2.5 sm:px-4">
                  <div className="flex items-center gap-2 font-medium text-[#F8FAFC]">
                    <span className="truncate">{bowler.name}</span>
                    {isActive && (
                      <span className="inline-flex shrink-0 rounded bg-[#10B981]/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#6EE7B7]">
                        Bowling
                      </span>
                    )}
                  </div>
                </td>
                <td className="tabular-nums px-2 py-2.5 text-right text-[#94A3B8]">
                  {bowler.overs}
                </td>
                <td className="tabular-nums px-2 py-2.5 text-right text-[#F8FAFC]">
                  {bowler.runsConceded}
                </td>
                <td className="tabular-nums px-2 py-2.5 text-right font-bold text-[#F43F5E]">
                  {bowler.wickets}
                </td>
                <td className="tabular-nums px-3 py-2.5 text-right text-[#94A3B8] sm:px-4">
                  {bowler.economyRate.toFixed(2)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
