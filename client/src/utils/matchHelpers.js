export const TEAM_COLORS = Object.freeze({
  MUM: '#3B82F6',
  DEL: '#EF4444',
});

export const getTeamColor = (teamCode) => TEAM_COLORS[teamCode] || '#10B981';

export const buildPlayerMap = (matchState) => {
  const map = {};
  if (!matchState?.teams) {
    return map;
  }
  for (const team of Object.values(matchState.teams)) {
    for (const player of team.players || []) {
      map[player.id] = { ...player, teamCode: team.code, teamName: team.name };
    }
  }
  return map;
};

export const getDeliveryDisplay = (ball) => {
  if (!ball) {
    return {
      label: '·',
      textLabel: 'Upcoming ball',
      className: 'border-[#1E2D42] bg-[#0C1523] text-[#94A3B8]',
      category: 'empty',
    };
  }

  if (ball.type === 'wicket' || ball.isWicket) {
    return {
      label: 'W',
      textLabel: 'Wicket',
      className: 'border-[#F43F5E]/60 bg-[#F43F5E]/20 text-[#FDA4AF]',
      category: 'wicket',
    };
  }

  if (ball.type === 'wide') {
    return {
      label: 'WD',
      textLabel: 'Wide, 1 extra run',
      className: 'border-[#FBBF24]/50 bg-[#FBBF24]/15 text-[#FDE68A]',
      category: 'extra',
    };
  }

  if (ball.type === 'no_ball') {
    const label = ball.batRuns > 0 ? `NB+${ball.batRuns}` : 'NB';
    return {
      label,
      textLabel: ball.batRuns > 0 ? `No-ball plus ${ball.batRuns} bat run(s)` : 'No-ball, 1 extra run',
      className: 'border-[#FBBF24]/50 bg-[#FBBF24]/15 text-[#FDE68A]',
      category: 'extra',
    };
  }

  if (ball.batRuns === 6) {
    return {
      label: '6',
      textLabel: 'Six runs',
      className: 'border-[#A78BFA]/60 bg-[#A78BFA]/20 text-[#DDD6FE]',
      category: 'boundary',
    };
  }

  if (ball.batRuns === 4) {
    return {
      label: '4',
      textLabel: 'Four runs',
      className: 'border-[#38BDF8]/60 bg-[#38BDF8]/20 text-[#BAE6FD]',
      category: 'boundary',
    };
  }

  if (ball.type === 'dot' || ball.batRuns === 0) {
    return {
      label: '0',
      textLabel: 'Dot ball',
      className: 'border-[#2A3E59] bg-[#0C1523] text-[#94A3B8]',
      category: 'dot',
    };
  }

  return {
    label: String(ball.batRuns),
    textLabel: `${ball.batRuns} ${ball.batRuns === 1 ? 'run' : 'runs'}`,
    className: 'border-[#10B981]/40 bg-[#10B981]/10 text-[#6EE7B7]',
    category: 'runs',
  };
};

export const formatDismissalText = (dismissal, playerMap) => {
  if (!dismissal) {
    return 'not out';
  }
  const bowlerName = playerMap[dismissal.bowlerId]?.name || dismissal.bowlerId;
  if (dismissal.type === 'caught') {
    const fielderName = dismissal.fielderId ? playerMap[dismissal.fielderId]?.name : null;
    return fielderName ? `c ${fielderName} b ${bowlerName}` : `c & b ${bowlerName}`;
  }
  return `b ${bowlerName}`;
};

export const getMatchSituation = (match) => {
  const state = match?.state;
  const innings = state?.currentInnings;
  if (!state || !innings) {
    return 'Match data is not available yet.';
  }

  if (state.status === 'completed' && state.result?.summary) {
    return state.result.summary;
  }

  if (innings.totalDeliveries === 0 && innings.inningsNumber === 1) {
    return `${innings.battingTeamName} to bat first against ${innings.bowlingTeamName}.`;
  }

  if (innings.inningsNumber === 2 && innings.remainingRuns !== null) {
    const runWord = innings.remainingRuns === 1 ? 'run' : 'runs';
    const ballWord = innings.remainingLegalBalls === 1 ? 'ball' : 'balls';
    return `${innings.battingTeamName} need ${innings.remainingRuns} ${runWord} from ${innings.remainingLegalBalls} ${ballWord}.`;
  }

  const maxLegalBalls = state.config.oversPerInnings * state.config.ballsPerOver;
  const ballsLeft = Math.max(0, maxLegalBalls - innings.legalBalls);
  return `1st innings in progress — ${ballsLeft} legal ${ballsLeft === 1 ? 'ball' : 'balls'} remaining.`;
};

/**
 * Generates deterministic sample answers strictly from the current match state.
 * Never calls an external LLM or invents facts outside the scorecard.
 */
export const buildSampleAskAnswer = (question, match) => {
  const q = (question || '').trim().toLowerCase();
  const state = match?.state;
  const innings = state?.currentInnings;

  if (!state || !innings) {
    return {
      text: 'No scorecard data is loaded yet to answer that question.',
      source: 'No match state available',
    };
  }

  const allInnings = [
    ...(state.completedInnings || []),
    ...(state.status !== 'completed' ? [innings] : []),
  ];

  // Top scorer across available innings
  if (q.includes('top scorer') || q.includes('most runs') || q.includes('highest')) {
    let best = null;
    for (const inn of allInnings) {
      for (const b of Object.values(inn.battingStats || {})) {
        if (b.ballsFaced === 0 && b.runs === 0) continue;
        if (!best || b.runs > best.runs || (b.runs === best.runs && b.ballsFaced < best.ballsFaced)) {
          best = { ...b, teamCode: inn.battingTeamCode };
        }
      }
    }
    if (!best) {
      return {
        text: 'No batter has scored any runs yet in this match.',
        source: 'Sample answer from preview scorecard',
      };
    }
    return {
      text: `${best.name} (${best.teamCode}) is the top scorer with ${best.runs} runs off ${best.ballsFaced} balls (${best.fours} fours, ${best.sixes} sixes, SR ${best.strikeRate.toFixed(2)}).`,
      source: 'Sample answer from preview scorecard',
    };
  }

  // Runs needed / chase equation
  if (q.includes('needed') || q.includes('need') || q.includes('target') || q.includes('win')) {
    if (state.status === 'completed' && state.result?.summary) {
      return {
        text: `The match is complete: ${state.result.summary}.`,
        source: 'Sample answer from preview scorecard',
      };
    }
    if (innings.inningsNumber === 2 && state.target !== null) {
      return {
        text: `${innings.battingTeamName} need ${innings.remainingRuns} runs from ${innings.remainingLegalBalls} legal balls to reach the target of ${state.target} (required run rate ${innings.requiredRunRate.toFixed(2)}).`,
        source: 'Sample answer from preview scorecard',
      };
    }
    return {
      text: `The target has not been set yet. ${innings.battingTeamName} are on ${innings.totalRuns}/${innings.wickets} after ${innings.oversDisplay} overs in the 1st innings.`,
      source: 'Sample answer from preview scorecard',
    };
  }

  // Most wickets
  if (q.includes('wicket')) {
    let best = null;
    for (const inn of allInnings) {
      for (const bw of Object.values(inn.bowlingStats || {})) {
        if (bw.wickets === 0) continue;
        if (!best || bw.wickets > best.wickets || (bw.wickets === best.wickets && bw.runsConceded < best.runsConceded)) {
          best = { ...bw, teamCode: inn.bowlingTeamCode };
        }
      }
    }
    if (!best) {
      return {
        text: 'No wickets have fallen yet in this match.',
        source: 'Sample answer from preview scorecard',
      };
    }
    return {
      text: `${best.name} (${best.teamCode}) leads the wicket chart with ${best.wickets} ${best.wickets === 1 ? 'wicket' : 'wickets'} for ${best.runsConceded} runs in ${best.overs} overs (econ ${best.economyRate.toFixed(2)}).`,
      source: 'Sample answer from preview scorecard',
    };
  }

  // Default concise scorecard summary
  return {
    text: `${getMatchSituation(match)} Current score: ${innings.battingTeamCode} ${innings.totalRuns}/${innings.wickets} (${innings.oversDisplay} overs, RR ${innings.runRate.toFixed(2)}). Try asking who is the top scorer, how many runs are needed, or who took the most wickets.`,
    source: 'Sample answer from preview scorecard',
  };
};

/**
 * Generates deterministic factual ball-by-ball text strictly from persisted
 * delivery fields and team rosters. Never invents stats or poses as AI commentary.
 */
export const formatBallCommentary = (ball, playerMap = {}) => {
  if (!ball) {
    return '';
  }

  const batter = playerMap[ball.batterId]?.name || ball.batterId;
  const bowler = playerMap[ball.bowlerId]?.name || ball.bowlerId;
  const freeHitTag = ball.isFreeHit ? ' (Free hit)' : '';

  if (ball.type === 'wide') {
    return `Wide ball from ${bowler} — 1 extra run.${freeHitTag}`;
  }

  if (ball.type === 'no_ball') {
    const batPart =
      ball.batRuns > 0
        ? ` ${batter} scores ${ball.batRuns} ${ball.batRuns === 1 ? 'run' : 'runs'}.`
        : '';
    return `No-ball by ${bowler} (1 extra).${batPart} Free hit next.`;
  }

  if (ball.type === 'wicket' || ball.isWicket) {
    const fielderName = ball.dismissal?.fielderId
      ? playerMap[ball.dismissal.fielderId]?.name || ball.dismissal.fielderId
      : null;
    if (ball.dismissal?.type === 'caught') {
      return `Wicket! ${batter} caught${fielderName ? ` by ${fielderName}` : ''} off ${bowler}.`;
    }
    return `Wicket! ${batter} bowled by ${bowler}.`;
  }

  if (ball.type === 'dot' || ball.batRuns === 0) {
    return `Dot ball — ${bowler} to ${batter}.${freeHitTag}`;
  }

  if (ball.batRuns === 4) {
    return `FOUR! ${batter} hits 4 runs off ${bowler}.${freeHitTag}`;
  }

  if (ball.batRuns === 6) {
    return `SIX! ${batter} hits 6 runs off ${bowler}.${freeHitTag}`;
  }

  return `${batter} scores ${ball.batRuns} ${ball.batRuns === 1 ? 'run' : 'runs'} off ${bowler}.${freeHitTag}`;
};
