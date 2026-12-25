import { describe, expect, it, vi } from 'vitest';
import { answerMatchQuestion } from '../src/services/ai/askMatchService.js';
import {
  extractInningsFacts, generateInningsSummary, summaryOptions, validateInningsSummaryOutput,
} from '../src/services/ai/inningsSummaryService.js';
import { buildSyntheticFixtures } from '../src/scripts/verifyInningsSummary.js';

const fixtures = buildSyntheticFixtures();
const { matchDoc } = fixtures[0];
const aiClient = vi.fn(async () => ({ text: '{"intent":"unsupported"}' }));

describe('Task 29 grounding', () => {
  it.each(['Who was the top scorer yesterday?', 'How many sixes will be hit next over?'])(
    'refuses %s before classification', async (question) => {
      const result = await answerMatchQuestion(question, matchDoc, [], { aiClient });
      expect(result.intentSource).toBe('guard');
      expect(result.answer).toContain('I cannot answer');
    }
  );

  it('retains recovery for factual chase questions', async () => {
    const result = await answerMatchQuestion('How many runs are needed to win?', matchDoc, [], { aiClient });
    expect(result.intent).toBe('chase_status');
  });

  it('honors explicit counts and refuses unavailable windows', async () => {
    const balls = Array.from({ length: 6 }, (_, i) => ({
      type: 'runs', batRuns: 1, oversAfter: '0.' + (i + 1),
    }));
    const ask = (q) => answerMatchQuestion(q, matchDoc, balls, { aiClient });
    expect((await ask('Show the last 2 balls')).answer).toBe('Last 2 deliveries: 0.5: 1, 0.6: 1.');
    expect((await ask('Last 12 deliveries')).answer).toContain('unavailable');
    expect((await ask('Last 0 balls')).answer).toContain('unavailable');
  });

  it('rejects a team total assigned to the leading batter', () => {
    const facts = extractInningsFacts(matchDoc, 1, fixtures[0].balls);
    const text = JSON.stringify({
      summary: 'Kabir Mehta scored 70 runs off 12 balls.',
      highlightIds: facts.candidates.slice(0, 3).map((c) => c.id),
    });
    expect(validateInningsSummaryOutput(text, facts)).toMatchObject({
      valid: false, reason: 'ungrounded_claim',
    });
  });

  it.each(fixtures)('grounds $name with three distinct highlights', async (fixture) => {
    const facts = extractInningsFacts(fixture.matchDoc, fixture.inningsNumber, fixture.balls);
    for (const summary of summaryOptions(facts)) {
      const aiRunner = async ({ messages }) => {
        expect(messages[1].content).toContain(summary);
        return { text: JSON.stringify({
          summary, highlightIds: facts.candidates.slice(0, 3).map((c) => c.id),
        }) };
      };
      const result = await generateInningsSummary(facts, { aiRunner });
      expect(result.valid).toBe(true);
      expect(result.summary).toBe(summary);
      expect(new Set(result.highlights).size).toBe(3);
    }
  });
});
