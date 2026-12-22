import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, MessageCircle, Send } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { getUserInitials } from '../../utils/validation.js';
import EmptyState from '../common/EmptyState.jsx';

export default function FanChat({ initialMessages = [], error = '', available = true }) {
  const { user, isAuthenticated } = useAuth();
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    setMessages(initialMessages);
  }, [initialMessages]);

  const handleSend = (event) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !isAuthenticated) return;

    const now = new Date();
    const timestamp = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    setMessages((prev) => [
      ...prev,
      {
        id: `local-${now.getTime()}`,
        userId: user.id,
        username: user.name,
        initials: getUserInitials(user.name),
        timestamp,
        text,
      },
    ]);
    setDraft('');
  };

  return (
    <section
      aria-label="Fan chat"
      className="flex flex-col rounded-xl border border-[#1E2D42] bg-[#111C2B]"
    >
      <div className="flex items-center justify-between border-b border-[#1E2D42] px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#F8FAFC]">Fan Chat</h2>
        </div>
        <span className="tabular-nums text-[11px] text-[#94A3B8]">{messages.length} msgs</span>
      </div>

      {error ? (
        <div
          role="alert"
          className="m-4 flex items-start gap-2 rounded-lg border border-[#F43F5E]/35 bg-[#F43F5E]/10 px-3 py-2.5 text-xs text-[#FDA4AF]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : messages.length === 0 ? (
        <div className="p-4">
          <EmptyState
            icon={MessageCircle}
            title="No messages yet"
            description="Start the conversation once fan chat goes live."
          />
        </div>
      ) : (
        <ul className="scroll-thin max-h-64 space-y-3 overflow-y-auto px-4 py-3">
          {messages.map((msg) => (
            <li key={msg.id} className="flex items-start gap-2.5">
              <span
                className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#1E2D42] bg-[#0C1523] text-[10px] font-semibold text-[#F8FAFC]"
                aria-hidden="true"
              >
                {msg.initials}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-[#F8FAFC]">
                    {msg.username}
                  </span>
                  <span className="tabular-nums shrink-0 text-[10px] text-[#94A3B8]">
                    {msg.timestamp}
                  </span>
                </div>
                <p className="mt-0.5 break-words text-xs leading-relaxed text-[#94A3B8]">
                  {msg.text}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="border-t border-[#1E2D42] p-3">
        {!available ? (
          <p className="text-center text-xs text-[#A3B1C6]">
            Fan chat is coming soon — real-time messaging is not enabled yet.
          </p>
        ) : isAuthenticated ? (
          <>
            <form onSubmit={handleSend} className="flex items-center gap-2">
              <label htmlFor="fan-chat-input" className="sr-only">
                Write a chat message
              </label>
              <input
                id="fan-chat-input"
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={240}
                placeholder="Share your match take..."
                className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-[#1E2D42] bg-[#0C1523] px-3 text-xs text-[#F8FAFC] placeholder-[#94A3B8]/70 focus:border-[#10B981] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label="Send chat message"
                className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg bg-[#10B981] text-[#080F1A] transition-colors hover:bg-[#059669] hover:text-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
            <p className="mt-1.5 text-[10px] text-[#94A3B8]">
              Local preview only — messages are not persisted or broadcast.
            </p>
          </>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[#94A3B8]">Log in to join the fan chat.</p>
            <Link
              to="/login"
              className="inline-flex min-h-[34px] shrink-0 items-center rounded-md border border-[#1E2D42] bg-[#0C1523] px-3 text-xs font-semibold text-[#F8FAFC] transition-colors hover:border-[#10B981] hover:text-[#10B981]"
            >
              Log in
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
