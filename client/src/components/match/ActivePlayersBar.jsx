import { getTeamColor } from '../../utils/matchHelpers.js';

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
      <path d="M11.8 2L14 4.2L6.8 11.4L4.6 9.2L11.8 2Z" fill="currentColor" fillOpacity="0.9" />
      <path
        d="M4.6 9.2L2 14L6.8 11.4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function ActivePlayersBar({ match }) {
  const state = match?.state;
  const innings = state?.currentInnings;

  if (!state || !innings) {
    return null;
  }

  if (state.status === 'completed' || innings.status === 'completed') {
    return (
      <div
        aria-label="Innings complete notice"
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E2D42] bg-[#111C2B] px-4 py-2.5 text-xs text-[#CBD5E1]"
      >
        <span className="font-medium text-[#F8FAFC]">
          Innings complete — no active batters or bowler.
        </span>
        <span className="text-[#A3B1C6]">See full figures in the Scorecard tab.</span>
      </div>
    );
  }

  const striker = innings.strikerId ? innings.battingStats?.[innings.strikerId] : null;
  const nonStriker = innings.nonStrikerId ? innings.battingStats?.[innings.nonStrikerId] : null;
  const bowler = innings.bowlerId ? innings.bowlingStats?.[innings.bowlerId] : null;
  const isPreMatch = innings.totalDeliveries === 0;
  const batColor = getTeamColor(innings.battingTeamCode);
  const bowlColor = getTeamColor(innings.bowlingTeamCode);

  const renderBatter = (batter, isStriker) => {
    if (!batter) {
      return null;
    }
    return (
      <div
        className={`flex min-w-0 items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
          isStriker
            ? 'border-[#10B981]/40 bg-[#10B981]/[0.07]'
            : 'border-[#1E2D42] bg-[#0C1523]'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: batColor }}
              aria-hidden="true"
            />
            <span className="truncate text-xs font-semibold text-[#F8FAFC] sm:text-[13px]">
              {batter.name}
            </span>
            {isStriker && (
              <>
                <BatIcon />
                <span className="sr-only">(on strike)</span>
              </>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-[#A3B1C6]">
            {isPreMatch
              ? isStriker
                ? 'Opening striker'
                : 'Opening non-striker'
              : isStriker
                ? 'Striker'
                : 'Non-striker'}
          </p>
        </div>

        <div className="shrink-0 text-right tabular-nums">
          <p className="text-sm font-bold text-[#F8FAFC]">
            {batter.runs}{' '}
            <span className="text-xs font-normal text-[#A3B1C6]">({batter.ballsFaced})</span>
          </p>
          <p className="text-[11px] text-[#CBD5E1]">SR {batter.strikeRate.toFixed(1)}</p>
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label="Active batters and current bowler"
      className="rounded-xl border border-[#1E2D42] bg-[#111C2B] p-3"
    >
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {renderBatter(striker, true)}
        {renderBatter(nonStriker, false)}

        {bowler && (
          <div className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[#1E2D42] bg-[#0C1523] px-3 py-2 sm:col-span-2 lg:col-span-1">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: bowlColor }}
                  aria-hidden="true"
                />
                <span className="truncate text-xs font-semibold text-[#F8FAFC] sm:text-[13px]">
                  {bowler.name}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#A3B1C6]">
                {isPreMatch ? 'Opening bowler' : 'Current bowler'}
              </p>
            </div>

            <div className="shrink-0 text-right tabular-nums">
              <p className="text-sm font-bold text-[#F8FAFC]">
                {bowler.wickets}-{bowler.runsConceded}{' '}
                <span className="text-xs font-normal text-[#A3B1C6]">({bowler.overs} ov)</span>
              </p>
              <p className="text-[11px] text-[#CBD5E1]">Econ {bowler.economyRate.toFixed(2)}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
