import { Trophy, WifiOff } from 'lucide-react';
import { getMatchSituation, getTeamColor } from '../../utils/matchHelpers.js';

function TeamCrest({ code, color, size = 40 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <path
        d="M20 3L34 8.5V19.5C34 27.6 28.2 33.9 20 37C11.8 33.9 6 27.6 6 19.5V8.5L20 3Z"
        fill="#0C1523"
        stroke={color}
        strokeWidth="2"
      />
      <path
        d="M20 7.5L30 11.5V19.3C30 25.1 25.8 29.7 20 32.1C14.2 29.7 10 25.1 10 19.3V11.5L20 7.5Z"
        fill={color}
        fillOpacity="0.14"
      />
      <text
        x="20"
        y="22.5"
        textAnchor="middle"
        fill="#F8FAFC"
        fontSize="10.5"
        fontWeight="700"
        letterSpacing="0.04em"
        fontFamily="Inter, ui-sans-serif, system-ui, sans-serif"
      >
        {code}
      </text>
    </svg>
  );
}

export default function MatchScoreboard({
  match,
  isPreview = false,
  connectionLost = false,
  connectionStatus = null,
  scorePulse = false,
}) {
  const state = match?.state;
  const innings = state?.currentInnings;

  if (!state || !innings) {
    return null;
  }

  const battingCode = innings.battingTeamCode;
  const bowlingCode = innings.bowlingTeamCode;
  const battingColor = getTeamColor(battingCode);
  const bowlingColor = getTeamColor(bowlingCode);
  const firstInnings = state.completedInnings?.[0] || null;
  const isCompleted = state.status === 'completed';
  const isChase = innings.inningsNumber === 2 && state.target !== null;
  const situation = getMatchSituation(match);
  const effectiveStatus = connectionLost ? 'offline' : connectionStatus;

  return (
    <section
      aria-label="Match scoreboard"
      className={`relative overflow-hidden rounded-2xl border bg-[#111C2B] motion-safe:transition-colors motion-safe:duration-300 ${
        scorePulse ? 'border-[#10B981]/60' : 'border-[#1E2D42]'
      }`}
    >
      {/* Subtle stadium crease and arc background geometry */}
      <svg
        viewBox="0 0 1200 260"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06]"
        aria-hidden="true"
      >
        <ellipse cx="600" cy="240" rx="520" ry="200" stroke="#10B981" strokeWidth="1.5" />
        <ellipse cx="600" cy="240" rx="340" ry="130" stroke="#94A3B8" strokeWidth="1" strokeDasharray="6 6" />
        <rect x="572" y="135" width="56" height="120" stroke="#94A3B8" strokeWidth="1" />
      </svg>

      <div className="relative z-10 p-4 sm:p-6">
        {/* Top meta bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center rounded-md border border-[#2A3E59] bg-[#0C1523] px-2 py-0.5 font-semibold tracking-wide text-[#F8FAFC]">
              {state.format || 'T5'}
            </span>
            <span className="text-[#A3B1C6]">
              {isCompleted
                ? 'Final Result'
                : innings.inningsNumber === 1
                  ? '1st Innings'
                  : '2nd Innings · Chase'}
            </span>
            <span className="hidden text-[#2A3E59] sm:inline" aria-hidden="true">
              •
            </span>
            <span className="hidden text-[#A3B1C6] sm:inline">
              {state.config.oversPerInnings} overs / side
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {effectiveStatus === 'live' && !isPreview && (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/50 bg-[#10B981]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#6EE7B7]"
                aria-label="Live stream connected"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full bg-[#10B981] motion-safe:animate-pulse"
                  aria-hidden="true"
                />
                Live
              </span>
            )}
            {effectiveStatus === 'connecting' && !isPreview && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2A3E59] bg-[#0C1523] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#CBD5E1]">
                Connecting
              </span>
            )}
            {effectiveStatus === 'reconnecting' && !isPreview && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FBBF24]/45 bg-[#FBBF24]/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#FDE68A]">
                <WifiOff className="h-3 w-3" aria-hidden="true" />
                Reconnecting
              </span>
            )}
            {effectiveStatus === 'offline' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#FDE68A]">
                <WifiOff className="h-3 w-3" aria-hidden="true" />
                Offline
              </span>
            )}
            {isPreview && (
              <span className="inline-flex items-center rounded-full border border-[#10B981]/40 bg-[#10B981]/10 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#6EE7B7]">
                Preview data
              </span>
            )}
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                isCompleted
                  ? 'border-[#2A3E59] bg-[#0C1523] text-[#F8FAFC]'
                  : 'border-[#2A3E59] bg-[#0C1523] text-[#A3B1C6]'
              }`}
            >
              {isCompleted ? 'Completed' : innings.totalDeliveries === 0 ? 'Scheduled' : 'In Progress'}
            </span>
          </div>
        </div>

        {/* Main score grid */}
        <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] md:items-center">
          {/* Active batting team */}
          <div
            className="rounded-xl border bg-[#0C1523]/90 p-4"
            style={{ borderColor: `${battingColor}55` }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <TeamCrest code={battingCode} color={battingColor} size={44} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="truncate text-base font-bold text-[#F8FAFC] sm:text-lg">
                      {innings.battingTeamName}
                    </h1>
                    {!isCompleted && (
                      <span
                        className="inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#F8FAFC]"
                        style={{ backgroundColor: `${battingColor}33`, color: '#F8FAFC' }}
                      >
                        Batting
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#94A3B8]">{battingCode}</p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <p className="tabular-nums text-3xl font-extrabold tracking-tight text-[#F8FAFC] sm:text-4xl">
                  {innings.totalRuns}
                  <span className="text-[#94A3B8]">/{innings.wickets}</span>
                </p>
                <p className="tabular-nums text-xs font-medium text-[#94A3B8]">
                  ({innings.oversDisplay} / {state.config.oversPerInnings}.0 ov)
                </p>
              </div>
            </div>
          </div>

          {/* Opponent / 1st innings summary */}
          <div className="rounded-xl border border-[#1E2D42] bg-[#0C1523]/60 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <TeamCrest code={bowlingCode} color={bowlingColor} size={40} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#F8FAFC]">
                    {innings.bowlingTeamName}
                  </p>
                  <p className="text-xs text-[#94A3B8]">
                    {firstInnings ? '1st Innings total' : 'Bowling'}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                {firstInnings ? (
                  <>
                    <p className="tabular-nums text-xl font-bold text-[#F8FAFC]">
                      {firstInnings.totalRuns}
                      <span className="text-[#94A3B8]">/{firstInnings.wickets}</span>
                    </p>
                    <p className="tabular-nums text-xs text-[#94A3B8]">
                      ({firstInnings.oversDisplay} ov)
                    </p>
                  </>
                ) : (
                  <p className="text-xs font-medium text-[#94A3B8]">Yet to bat</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Situation + key metrics strip */}
        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-[#2A3E59]/80 bg-[#0C1523] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]" aria-live="polite">
            {isCompleted && <Trophy className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />}
            <span>{situation}</span>
          </p>

          <dl className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs sm:text-[13px]">
            <div className="flex items-baseline gap-1.5 rounded-md border border-[#1E2D42] bg-[#111C2B] px-2.5 py-1">
              <dt className="font-medium text-[#CBD5E1]">CRR</dt>
              <dd className="tabular-nums font-bold text-[#F8FAFC]">
                {innings.runRate.toFixed(2)}
              </dd>
            </div>
            {isChase && (
              <>
                <div className="flex items-baseline gap-1.5 rounded-md border border-[#1E2D42] bg-[#111C2B] px-2.5 py-1">
                  <dt className="font-medium text-[#CBD5E1]">Target</dt>
                  <dd className="tabular-nums font-bold text-[#F8FAFC]">{state.target}</dd>
                </div>
                {!isCompleted && (
                  <>
                    <div className="flex items-baseline gap-1.5 rounded-md border border-[#FBBF24]/35 bg-[#FBBF24]/10 px-2.5 py-1">
                      <dt className="font-medium text-[#FDE68A]">RRR</dt>
                      <dd className="tabular-nums font-bold text-[#FDE68A]">
                        {innings.requiredRunRate.toFixed(2)}
                      </dd>
                    </div>
                    <div className="flex items-baseline gap-1.5 rounded-md border border-[#10B981]/40 bg-[#10B981]/10 px-2.5 py-1">
                      <dt className="font-medium text-[#6EE7B7]">Need</dt>
                      <dd className="tabular-nums font-bold text-[#F8FAFC]">
                        {innings.remainingRuns}{' '}
                        <span className="font-medium text-[#CBD5E1]">off</span>{' '}
                        {innings.remainingLegalBalls}
                      </dd>
                    </div>
                  </>
                )}
              </>
            )}
          </dl>
        </div>
      </div>
    </section>
  );
}
