import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ClipboardList,
  MessageCircle,
  MessageSquareText,
  RefreshCw,
  Sparkles,
  Target,
  WifiOff,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar.jsx';
import MatchScoreboard from '../components/match/MatchScoreboard.jsx';
import StickyScoreBar from '../components/match/StickyScoreBar.jsx';
import ActivePlayersBar from '../components/match/ActivePlayersBar.jsx';
import CurrentOver from '../components/match/CurrentOver.jsx';
import MatchTabs from '../components/match/MatchTabs.jsx';
import Scorecard from '../components/match/Scorecard.jsx';
import CommentaryFeed from '../components/match/CommentaryFeed.jsx';
import PredictionCard from '../components/predictions/PredictionCard.jsx';
import Leaderboard from '../components/predictions/Leaderboard.jsx';
import AskMatch from '../components/ai/AskMatch.jsx';
import FanChat from '../components/chat/FanChat.jsx';
import LoadingSkeleton from '../components/common/LoadingSkeleton.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useLiveMatch } from '../hooks/useLiveMatch.js';

const IS_EXPLICIT_DEV_PREVIEW =
  import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('preview') === 'mock';

const DESKTOP_TABS = [
  { id: 'commentary', label: 'Commentary', icon: MessageSquareText },
  { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
];

const MOBILE_TABS = [
  { id: 'commentary', label: 'Commentary', icon: MessageSquareText },
  { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
  { id: 'predict', label: 'Predict', icon: Target },
  { id: 'ai', label: 'Ask AI', icon: Sparkles },
  { id: 'chat', label: 'Chat', icon: MessageCircle },
];

const PREVIEW_OPTIONS = [
  { id: 'secondInningsChase', label: 'Chase' },
  { id: 'firstInnings', label: '1st Inn' },
  { id: 'completed', label: 'Completed' },
  { id: 'empty', label: 'Empty' },
  { id: 'loading', label: 'Loading' },
  { id: 'connectionLost', label: 'Offline' },
  { id: 'error', label: 'Error' },
];

export default function MatchCentrePage() {
  const { isAuthenticated, sessionError, retrySession, logout } = useAuth();
  const [desktopTab, setDesktopTab] = useState('commentary');
  const [mobileTab, setMobileTab] = useState('commentary');
  const [scoreboardInView, setScoreboardInView] = useState(true);
  const [scorePulse, setScorePulse] = useState(false);
  const scoreboardRef = useRef(null);

  // Real live match data (default in both development and production)
  const live = useLiveMatch('demo', { enabled: !IS_EXPLICIT_DEV_PREVIEW });

  // Explicit opt-in dev preview mode (?preview=mock in dev only; tree-shaken in prod)
  const [previewModule, setPreviewModule] = useState(null);
  const [previewKey, setPreviewKey] = useState('secondInningsChase');
  const [previewLoading, setPreviewLoading] = useState(IS_EXPLICIT_DEV_PREVIEW);

  useEffect(() => {
    if (!IS_EXPLICIT_DEV_PREVIEW) {
      return undefined;
    }

    let cancelled = false;
    import('../mocks/matchData.js')
      .then((mod) => {
        if (!cancelled) {
          setPreviewModule(mod);
          setPreviewLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!live.lastScoreChangeAt) {
      return undefined;
    }
    setScorePulse(true);
    const timer = window.setTimeout(() => setScorePulse(false), 600);
    return () => window.clearTimeout(timer);
  }, [live.lastScoreChangeAt]);

  const previewFixture = (() => {
    if (!IS_EXPLICIT_DEV_PREVIEW || !previewModule) return null;
    if (previewKey === 'connectionLost') {
      return previewModule.MOCK_FIXTURES.secondInningsChase;
    }
    return previewModule.MOCK_FIXTURES[previewKey] || previewModule.MOCK_FIXTURES.secondInningsChase;
  })();

  const activeMatch = IS_EXPLICIT_DEV_PREVIEW ? previewFixture?.match || null : live.match;
  const activeBalls = IS_EXPLICIT_DEV_PREVIEW ? previewFixture?.balls || [] : live.balls;
  const isLoading = IS_EXPLICIT_DEV_PREVIEW
    ? previewLoading || previewKey === 'loading'
    : live.loading;
  const isError = IS_EXPLICIT_DEV_PREVIEW
    ? previewKey === 'error'
    : Boolean(live.error) && !live.match;
  const connectionStatus = IS_EXPLICIT_DEV_PREVIEW
    ? previewKey === 'connectionLost'
      ? 'offline'
      : 'live'
    : live.connectionStatus;
  const isDisconnected =
    Boolean(activeMatch) &&
    (connectionStatus === 'offline' || connectionStatus === 'reconnecting');

  useEffect(() => {
    const node = scoreboardRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setScoreboardInView(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setScoreboardInView(entry.isIntersecting);
      },
      {
        rootMargin: '-61px 0px 0px 0px',
        threshold: 0,
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [activeMatch?.matchId, isLoading, isError]);

  const leaderboardEntries =
    IS_EXPLICIT_DEV_PREVIEW && previewModule && previewKey !== 'empty'
      ? previewModule.MOCK_LEADERBOARD || []
      : [];

  const chatMessages =
    IS_EXPLICIT_DEV_PREVIEW && previewModule && previewKey !== 'empty'
      ? previewModule.MOCK_CHAT_MESSAGES || []
      : [];

  const handleRetry = () => {
    if (IS_EXPLICIT_DEV_PREVIEW) {
      setPreviewKey('secondInningsChase');
    } else {
      live.retry();
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#080F1A] text-[#F8FAFC]">
      <Navbar />

      {!isLoading && !isError && activeMatch && (
        <StickyScoreBar
          match={activeMatch}
          visible={!scoreboardInView}
          isPreview={IS_EXPLICIT_DEV_PREVIEW}
          connectionStatus={connectionStatus}
        />
      )}

      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-4 sm:px-6 sm:py-5">
        {sessionError && !isAuthenticated && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FBBF24]/35 bg-[#FBBF24]/10 px-4 py-3 text-sm text-[#FDE68A]"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
              <span>{sessionError}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={retrySession}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#FBBF24]/40 bg-[#080F1A] px-3 text-xs font-semibold text-[#FDE68A] hover:bg-[#111C2B]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
              <button
                type="button"
                onClick={logout}
                className="inline-flex min-h-[36px] items-center rounded-lg px-3 text-xs font-medium text-[#A3B1C6] hover:text-[#F8FAFC]"
              >
                Clear session
              </button>
            </div>
          </div>
        )}

        {/* Opt-in dev-only fixture switcher (?preview=mock in development only) */}
        {IS_EXPLICIT_DEV_PREVIEW && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#2A3E59] bg-[#0C1523] px-3 py-2 text-xs">
            <span className="font-medium text-[#A3B1C6]">
              Dev preview mode <span className="text-[#10B981]">(mock fixtures only)</span>
            </span>
            <div
              className="scroll-thin flex items-center gap-1 overflow-x-auto"
              role="group"
              aria-label="Preview match state"
            >
              {PREVIEW_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={previewKey === opt.id}
                  onClick={() => setPreviewKey(opt.id)}
                  className={`shrink-0 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                    previewKey === opt.id
                      ? 'border-[#10B981] bg-[#10B981]/15 text-[#6EE7B7]'
                      : 'border-[#1E2D42] bg-[#111C2B] text-[#A3B1C6] hover:text-[#F8FAFC]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {isLoading && <LoadingSkeleton />}

        {isError && (
          <ErrorState
            title="Unable to load live match"
            description={
              IS_EXPLICIT_DEV_PREVIEW
                ? 'Preview error state: verify your connection or retry loading the match centre.'
                : live.error || 'Could not reach the match service right now.'
            }
            onRetry={handleRetry}
          />
        )}

        {!isLoading && !isError && activeMatch && (
          <div className="space-y-5">
            {isDisconnected && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-4 py-2.5 text-xs text-[#FDE68A]"
              >
                <span className="flex items-center gap-2 font-medium">
                  <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {connectionStatus === 'offline'
                    ? 'You appear to be offline — showing the last received scoreboard.'
                    : `Reconnecting to live feed${
                        !IS_EXPLICIT_DEV_PREVIEW && live.reconnectAttempt > 0
                          ? ` (attempt ${live.reconnectAttempt})`
                          : ''
                      } — showing the last received scoreboard.`}
                </span>
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-[#FBBF24]/40 bg-[#080F1A] px-2.5 font-semibold hover:bg-[#111C2B]"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Retry now
                </button>
              </div>
            )}

            {/* Full-width primary scoreboard */}
            <div ref={scoreboardRef}>
              <MatchScoreboard
                match={activeMatch}
                isPreview={IS_EXPLICIT_DEV_PREVIEW}
                connectionStatus={connectionStatus}
                scorePulse={scorePulse}
              />
            </div>

            {/* Compact active batters and current bowler summary */}
            <ActivePlayersBar match={activeMatch} />

            {/* Two-column desktop layout (65% main / 35% sidebar) */}
            <div className="hidden gap-5 lg:grid lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] lg:items-start">
              <div className="min-w-0 space-y-4">
                <CurrentOver match={activeMatch} />
                <MatchTabs
                  tabs={DESKTOP_TABS}
                  activeTab={desktopTab}
                  onChange={setDesktopTab}
                  ariaLabel="Match details tabs"
                  idPrefix="desktop"
                />
                <div
                  role="tabpanel"
                  id={`desktop-panel-${desktopTab}`}
                  aria-labelledby={`desktop-tab-${desktopTab}`}
                >
                  {desktopTab === 'commentary' ? (
                    <CommentaryFeed balls={activeBalls} match={activeMatch} />
                  ) : (
                    <Scorecard match={activeMatch} />
                  )}
                </div>
              </div>

              <aside className="min-w-0 space-y-4" aria-label="Match sidebar">
                <PredictionCard match={activeMatch} available={IS_EXPLICIT_DEV_PREVIEW} />
                <Leaderboard entries={leaderboardEntries} />
                <AskMatch
                  match={activeMatch}
                  unavailable={!IS_EXPLICIT_DEV_PREVIEW || isDisconnected}
                  unavailableMessage={
                    !IS_EXPLICIT_DEV_PREVIEW
                      ? 'AI match Q&A is coming soon — live LLM backend is not enabled yet.'
                      : 'Match Q&A is paused while offline.'
                  }
                />
                <FanChat
                  initialMessages={chatMessages}
                  available={IS_EXPLICIT_DEV_PREVIEW}
                  error={
                    IS_EXPLICIT_DEV_PREVIEW && isDisconnected
                      ? 'Chat temporarily paused while offline.'
                      : ''
                  }
                />
              </aside>
            </div>

            {/* Mobile-first layout (< lg): CurrentOver immediately accessible + scrollable tabs */}
            <div className="space-y-4 lg:hidden">
              <CurrentOver match={activeMatch} />
              <MatchTabs
                tabs={MOBILE_TABS}
                activeTab={mobileTab}
                onChange={setMobileTab}
                ariaLabel="Mobile match centre sections"
                idPrefix="mobile"
              />
              <div
                role="tabpanel"
                id={`mobile-panel-${mobileTab}`}
                aria-labelledby={`mobile-tab-${mobileTab}`}
              >
                {mobileTab === 'commentary' && (
                  <CommentaryFeed balls={activeBalls} match={activeMatch} />
                )}
                {mobileTab === 'scorecard' && <Scorecard match={activeMatch} />}
                {mobileTab === 'predict' && (
                  <div className="space-y-4">
                    <PredictionCard match={activeMatch} available={IS_EXPLICIT_DEV_PREVIEW} />
                    <Leaderboard entries={leaderboardEntries} />
                  </div>
                )}
                {mobileTab === 'ai' && (
                  <AskMatch
                    match={activeMatch}
                    unavailable={!IS_EXPLICIT_DEV_PREVIEW || isDisconnected}
                    unavailableMessage={
                      !IS_EXPLICIT_DEV_PREVIEW
                        ? 'AI match Q&A is coming soon — live LLM backend is not enabled yet.'
                        : 'Match Q&A is paused while offline.'
                    }
                  />
                )}
                {mobileTab === 'chat' && (
                  <FanChat
                    initialMessages={chatMessages}
                    available={IS_EXPLICIT_DEV_PREVIEW}
                    error={
                      IS_EXPLICIT_DEV_PREVIEW && isDisconnected
                        ? 'Chat temporarily paused while offline.'
                        : ''
                    }
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-[#1E2D42] bg-[#080F1A]">
        <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-[#A3B1C6] sm:px-6">
          <span>Krikbuzz Live</span>
          <span>Real-time cricket match centre</span>
        </div>
      </footer>
    </div>
  );
}
