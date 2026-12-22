import { useState } from 'react';
import { AlertCircle, Loader2, Send, Sparkles } from 'lucide-react';
import { buildSampleAskAnswer } from '../../utils/matchHelpers.js';

const SUGGESTIONS = [
  'Who is the top scorer?',
  'How many runs are needed?',
  'Who took the most wickets?',
];

export default function AskMatch({
  match,
  unavailable = false,
  unavailableMessage = 'AI match Q&A is coming soon — live LLM integration is not enabled yet.',
}) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || unavailable || loading) return;

    setLoading(true);
    setAnswer(null);

    // Local preview computation from the mock scorecard only (no external LLM call)
    window.setTimeout(() => {
      setAnswer(buildSampleAskAnswer(trimmed, match));
      setLoading(false);
    }, 250);
  };

  return (
    <section
      aria-label="Ask the Match AI assistant"
      className="rounded-xl border border-[#1E2D42] bg-[#111C2B] p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#A78BFA]/35 bg-[#A78BFA]/10 text-[#C4B5FD]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <h2 className="text-sm font-semibold text-[#F8FAFC]">Ask the Match</h2>
        </div>
        <span className="rounded bg-[#0C1523] px-2 py-0.5 text-[10px] font-medium text-[#94A3B8]">
          Sample AI
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Suggested questions">
        {SUGGESTIONS.map((item) => (
          <button
            key={item}
            type="button"
            disabled={unavailable}
            onClick={() => setQuestion(item)}
            className="rounded-md border border-[#1E2D42] bg-[#0C1523] px-2.5 py-1 text-[11px] font-medium text-[#94A3B8] transition-colors hover:border-[#2A3E59] hover:text-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {item}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="mt-3 flex items-center gap-2">
        <label htmlFor="ask-match-input" className="sr-only">
          Ask a question about this match
        </label>
        <input
          id="ask-match-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={unavailable}
          placeholder="Ask about score, batters, or bowlers..."
          className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[#1E2D42] bg-[#0C1523] px-3 text-xs text-[#F8FAFC] placeholder-[#94A3B8]/70 focus:border-[#10B981] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={unavailable || loading || !question.trim()}
          aria-label="Send question"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#10B981] text-[#080F1A] transition-colors hover:bg-[#059669] hover:text-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </form>

      {unavailable && (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-lg border border-[#FBBF24]/35 bg-[#FBBF24]/10 px-3 py-2 text-xs text-[#FDE68A]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{unavailableMessage}</span>
        </div>
      )}

      {loading && (
        <p
          role="status"
          aria-live="polite"
          className="mt-3 flex items-center gap-2 rounded-lg border border-[#1E2D42] bg-[#0C1523] px-3 py-2.5 text-xs text-[#94A3B8]"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#10B981]" aria-hidden="true" />
          Checking preview scorecard...
        </p>
      )}

      {answer && !loading && (
        <div
          role="status"
          aria-live="polite"
          className="mt-3 rounded-lg border border-[#1E2D42] bg-[#0C1523] px-3 py-2.5"
        >
          <p className="text-xs leading-relaxed text-[#F8FAFC]">{answer.text}</p>
          <p className="mt-1.5 text-[10px] font-medium text-[#94A3B8]">{answer.source}</p>
        </div>
      )}
    </section>
  );
}
