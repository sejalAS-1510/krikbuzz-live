import { getDeliveryDisplay } from '../../utils/matchHelpers.js';

export default function CurrentOver({ match }) {
  const innings = match?.state?.currentInnings;
  const ballsPerOver = match?.state?.config?.ballsPerOver || 6;

  if (!innings) {
    return null;
  }

  const deliveries = innings.currentOverDeliveries || [];
  const isCompleted = match.state.status === 'completed';
  const legalInThisOver = deliveries.filter((d) => d.isLegalDelivery).length;
  const remainingSlots = isCompleted ? 0 : Math.max(0, ballsPerOver - legalInThisOver);

  return (
    <section
      aria-label={`Over ${innings.currentOverNumber} deliveries`}
      className="rounded-xl border border-[#1E2D42] bg-[#111C2B] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
            {isCompleted ? `Final Over (${innings.currentOverNumber})` : `This Over · Over ${innings.currentOverNumber}`}
          </h2>
          {innings.freeHit && !isCompleted && (
            <span className="inline-flex items-center rounded border border-[#FBBF24]/50 bg-[#FBBF24]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#FDE68A]">
              Free Hit
            </span>
          )}
        </div>
        <p className="tabular-nums text-xs font-semibold text-[#F8FAFC]">
          {innings.currentOverRuns}{' '}
          <span className="font-normal text-[#94A3B8]">
            {innings.currentOverRuns === 1 ? 'run' : 'runs'}
          </span>
        </p>
      </div>

      <div className="scroll-thin mt-3 flex items-center gap-2.5 overflow-x-auto pb-1">
        {deliveries.length === 0 && remainingSlots > 0 && (
          <span className="sr-only">No deliveries bowled yet in this over.</span>
        )}

        {deliveries.map((ball, index) => {
          const display = getDeliveryDisplay(ball);
          return (
            <div
              key={`${ball.overNumber}-${index}-${ball.type}`}
              className="flex shrink-0 flex-col items-center gap-1"
            >
              <span
                className={`tabular-nums flex h-10 min-w-[40px] items-center justify-center rounded-full border px-2 text-xs font-bold ${display.className}`}
                title={display.textLabel}
                aria-label={display.textLabel}
              >
                {display.label}
              </span>
              <span className="text-[10px] text-[#94A3B8]">
                {ball.isLegalDelivery ? 'Ball' : ball.type === 'wide' ? 'Extra' : 'NB'}
              </span>
            </div>
          );
        })}

        {Array.from({ length: remainingSlots }).map((_, idx) => (
          <div
            key={`slot-${idx}`}
            className="flex shrink-0 flex-col items-center gap-1"
            aria-hidden="true"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-[#2A3E59] bg-[#0C1523] text-xs text-[#94A3B8]/60">
              ·
            </span>
            <span className="text-[10px] text-[#94A3B8]/40">&nbsp;</span>
          </div>
        ))}
      </div>
    </section>
  );
}
