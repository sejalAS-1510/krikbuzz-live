import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ClipboardList,
  MessageCircle,
  MessageSquareText,
  Radio,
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
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import { useAuth } from '../hooks/useAuth.js';

const IS_DEV_PREVIEW = import.meta.env.DEV;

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
  const scoreboardRef = useRef(null);

  // Dev-only preview module state (dynamically loaded so production builds omit mock scores)
  const [previewModule, setPreviewModule] = useState(null);
  const [previewKey, setPreviewKey] = useState('secondInningsChase');
  const [previewLoading, setPreviewLoading] = useState(IS_DEV_PREVIEW);

  useEffect(() => {
    if (!IS_DEV_PREVIEW) {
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

  const isLoadingView = IS_DEV_PREVIEW && (previewLoading || previewKey === 'loading');
  const isErrorView = IS_DEV_PREVIEW && previewKey === 'error';
  const isConnectionLost = IS_DEV_PREVIEW && previewKey === 'connectionLost';

  const activeFixture = (() => {
    if (!IS_DEV_PREVIEW || !previewModule) return null;
    if (previewKey === 'connectionLost') {
      return previewModule.MOCK_FIXTURES.secondInningsChase;
    }
    return previewModule.MOCK_FIXTURES[previewKey] || previewModule.MOCK_FIXTURES.secondInningsChase;
  })();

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
  }, [activeFixture?.id, isLoadingView, isErrorView]);

  const leaderboardEntries = (() => {
    if (!IS_DEV_PREVIEW || !previewModule || previewKey === 'empty') return [];
    return previewModule.MOCK_LEADERBOARD || [];
  })();

  const chatMessages = (() => {
    if (!IS_DEV_PREVIEW || !previewModule || previewKey === 'empty') return [];
    return previewModule.MOCK_CHAT_MESSAGES || [];
  })();

  return (
    <div className="flex min-h-screen flex-col bg-[#080F1A] text-[#F8FAFC]">
      <Navbar />

      {IS_DEV_PREVIEW && !isLoadingView && !isErrorView && activeFixture && (
        <StickyScoreBar
          match={activeFixture.match}
          visible={!scoreboardInView}
          isPreview
          connectionLost={isConnectionLost}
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
                className="inline-flex min-h-[36px] items-center rounded-lg px-3 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                Clear session
              </button>
            </div>
          </div>
        )}

        {/* Development-only fixture switcher (never rendered in production builds) */}
        {IS_DEV_PREVIEW && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#2A3E59] bg-[#0C1523] px-3 py-2 text-xs">
            <span className="font-medium text-[#94A3B8]">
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
                      : 'border-[#1E2D42] bg-[#111C2B] text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Production build without live feed connected yet */}
        {!IS_DEV_PREVIEW && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]">
            <div className="space-y-5">
              <EmptyState
                icon={Radio}
                title="Live match feed not connected yet"
                description="Krikbuzz Live is ready for live match API and WebSocket integration. Preview mock scores are intentionally excluded from production builds."
              />
            </div>
            <div className="space-y-5">
              <Leaderboard entries={[]} />
              <AskMatch match={null} unavailable />
              <FanChat initialMessages={[]} />
            </div>
          </div>
        )}

        {/* Dev preview states */}
        {IS_DEV_PREVIEW && isLoadingView && <LoadingSkeleton />}

        {IS_DEV_PREVIEW && isErrorView && (
          <ErrorState
            title="Unable to load match feed"
            description="Preview error state: verify your connection or retry loading the match centre."
            onRetry={() => setPreviewKey('secondInningsChase')}
          />
        )}

        {IS_DEV_PREVIEW && !isLoadingView && !isErrorView && activeFixture && (
          <div className="space-y-5">
            {isConnectionLost && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-4 py-2.5 text-xs text-[#FDE68A]"
              >
                <span className="flex items-center gap-2 font-medium">
                  <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Connection lost — displaying the last received preview snapshot.
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewKey('secondInningsChase')}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-[#FBBF24]/40 bg-[#080F1A] px-2.5 font-semibold hover:bg-[#111C2B]"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Reconnect
                </button>
              </div>
            )}

            {/* Full-width primary scoreboard */}
            <div ref={scoreboardRef}>
              <MatchScoreboard
                match={activeFixture.match}
                isPreview
                connectionLost={isConnectionLost}
              />
            </div>

            {/* Compact active batters and current bowler summary */}
            <ActivePlayersBar match={activeFixture.match} />

            {/* Two-column desktop layout (65% main / 35% sidebar) */}
            <div className="hidden gap-5 lg:grid lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] lg:items-start">
              <div className="min-w-0 space-y-4">
                <CurrentOver match={activeFixture.match} />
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
                    <CommentaryFeed balls={activeFixture.balls} match={activeFixture.match} />
                  ) : (
                    <Scorecard match={activeFixture.match} />
                  )}
                </div>
              </div>

              <aside className="min-w-0 space-y-4" aria-label="Match sidebar">
                <PredictionCard match={activeFixture.match} />
                <Leaderboard entries={leaderboardEntries} />
                <AskMatch match={activeFixture.match} unavailable={isConnectionLost} />
                <FanChat
                  initialMessages={chatMessages}
                  error={isConnectionLost ? 'Chat temporarily paused while offline.' : ''}
                />
              </aside>
            </div>

            {/* Mobile-first layout (< lg): CurrentOver immediately accessible + scrollable tabs */}
            <div className="space-y-4 lg:hidden">
              <CurrentOver match={activeFixture.match} />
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
                  <CommentaryFeed balls={activeFixture.balls} match={activeFixture.match} />
                )}
                {mobileTab === 'scorecard' && <Scorecard match={activeFixture.match} />}
                {mobileTab === 'predict' && (
                  <div className="space-y-4">
                    <PredictionCard match={activeFixture.match} />
                    <Leaderboard entries={leaderboardEntries} />
                  </div>
                )}
                {mobileTab === 'ai' && (
                  <AskMatch match={activeFixture.match} unavailable={isConnectionLost} />
                )}
                {mobileTab === 'chat' && (
                  <FanChat
                    initialMessages={chatMessages}
                    error={isConnectionLost ? 'Chat temporarily paused while offline.' : ''}
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-[#1E2D42] bg-[#080F1A]">
        <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-[#94A3B8] sm:px-6">
          <span>Krikbuzz Live</span>
          <span>Mobile-first cricket match centre</span>
        </div>
      </footer>
    </div>
  );
}
