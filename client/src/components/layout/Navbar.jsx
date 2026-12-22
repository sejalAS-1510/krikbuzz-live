import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, Loader2, LogOut, Menu, X } from 'lucide-react';
import Logo from '../Logo.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { getUserInitials } from '../../utils/validation.js';

export default function Navbar() {
  const { user, isAuthenticated, loading, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();

  const closeAll = () => {
    setMobileMenuOpen(false);
    setProfileOpen(false);
  };

  useEffect(() => {
    if (!profileOpen) return undefined;

    const handleClickOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setProfileOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileOpen]);

  const handleLogout = () => {
    logout();
    closeAll();
    navigate('/', { replace: true });
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#1E2D42] bg-[#080F1A]/95 backdrop-blur-sm">
      <nav
        aria-label="Primary navigation"
        className="mx-auto flex h-[60px] w-full max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6"
      >
        <div className="flex items-center gap-6">
          <Link to="/" onClick={closeAll} className="rounded-md py-1 pr-1">
            <Logo />
          </Link>

          <Link
            to="/"
            aria-current={location.pathname === '/' ? 'page' : undefined}
            className={`hidden items-center rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors sm:inline-flex ${
              location.pathname === '/'
                ? 'bg-[#111C2B] text-[#F8FAFC]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Match Centre
          </Link>
        </div>

        {/* Desktop right actions */}
        <div className="hidden items-center gap-2.5 sm:flex">
          {loading && (
            <span
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#1E2D42] bg-[#111C2B] px-3 text-xs text-[#94A3B8]"
              aria-live="polite"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#10B981]" aria-hidden="true" />
              Checking session
            </span>
          )}

          {!loading && isAuthenticated && (
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((prev) => !prev)}
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                aria-label="Open account menu"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#1E2D42] bg-[#111C2B] pl-2 pr-2.5 text-sm font-medium text-[#F8FAFC] transition-colors hover:border-[#2A3E59]"
              >
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#10B981]/15 text-xs font-semibold text-[#10B981]"
                  aria-hidden="true"
                >
                  {getUserInitials(user.name)}
                </span>
                <span className="max-w-[140px] truncate">{user.name}</span>
                <ChevronDown
                  className={`h-4 w-4 text-[#94A3B8] transition-transform ${
                    profileOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  aria-label="Account actions"
                  className="absolute right-0 mt-2 w-56 rounded-xl border border-[#1E2D42] bg-[#111C2B] p-1.5 shadow-xl"
                >
                  <div className="border-b border-[#1E2D42] px-3 py-2">
                    <p className="truncate text-sm font-semibold text-[#F8FAFC]">{user.name}</p>
                    <p className="truncate text-xs text-[#94A3B8]">{user.email}</p>
                    <p className="mt-1 inline-block rounded bg-[#0C1523] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#10B981]">
                      {user.role}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="mt-1 flex min-h-[40px] w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium text-[#F8FAFC] transition-colors hover:bg-[#0C1523]"
                  >
                    <LogOut className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                    Log out
                  </button>
                </div>
              )}
            </div>
          )}

          {!loading && !isAuthenticated && (
            <>
              <Link
                to="/login"
                aria-current={location.pathname === '/login' ? 'page' : undefined}
                className={`inline-flex min-h-[38px] items-center rounded-lg border px-3.5 text-sm font-medium transition-colors ${
                  location.pathname === '/login'
                    ? 'border-[#10B981] bg-[#111C2B] text-[#F8FAFC]'
                    : 'border-[#1E2D42] text-[#F8FAFC] hover:border-[#2A3E59] hover:bg-[#111C2B]'
                }`}
              >
                Log in
              </Link>
              <Link
                to="/signup"
                aria-current={location.pathname === '/signup' ? 'page' : undefined}
                className="inline-flex min-h-[38px] items-center rounded-lg bg-[#10B981] px-3.5 text-sm font-semibold text-[#080F1A] transition-colors hover:bg-[#059669] hover:text-[#F8FAFC]"
              >
                Sign up
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-nav-panel"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#1E2D42] bg-[#111C2B] text-[#F8FAFC] transition-colors hover:border-[#2A3E59] sm:hidden"
        >
          {mobileMenuOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </nav>

      {/* Mobile menu panel */}
      {mobileMenuOpen && (
        <div
          id="mobile-nav-panel"
          className="border-t border-[#1E2D42] bg-[#111C2B] px-4 py-3 sm:hidden"
        >
          <Link
            to="/"
            onClick={closeAll}
            aria-current={location.pathname === '/' ? 'page' : undefined}
            className="mb-3 flex min-h-[44px] items-center rounded-lg border border-[#1E2D42] bg-[#0C1523] px-3.5 text-sm font-medium text-[#F8FAFC]"
          >
            Match Centre
          </Link>

          {loading && (
            <div className="flex min-h-[44px] items-center gap-2 text-sm text-[#94A3B8]">
              <Loader2 className="h-4 w-4 animate-spin text-[#10B981]" aria-hidden="true" />
              Checking session
            </div>
          )}

          {!loading && isAuthenticated && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-3 rounded-lg border border-[#1E2D42] bg-[#0C1523] px-3 py-2.5">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#10B981]/15 text-xs font-semibold text-[#10B981]"
                  aria-hidden="true"
                >
                  {getUserInitials(user.name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#F8FAFC]">{user.name}</p>
                  <p className="truncate text-xs text-[#94A3B8]">{user.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#1E2D42] bg-[#080F1A] px-4 text-sm font-medium text-[#F8FAFC]"
              >
                <LogOut className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                Log out
              </button>
            </div>
          )}

          {!loading && !isAuthenticated && (
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                to="/login"
                onClick={closeAll}
                className="flex min-h-[44px] items-center justify-center rounded-lg border border-[#1E2D42] bg-[#080F1A] px-3 text-sm font-medium text-[#F8FAFC]"
              >
                Log in
              </Link>
              <Link
                to="/signup"
                onClick={closeAll}
                className="flex min-h-[44px] items-center justify-center rounded-lg bg-[#10B981] px-3 text-sm font-semibold text-[#080F1A]"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
