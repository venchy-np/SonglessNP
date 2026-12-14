import { LogIn, User as UserIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useSongless } from '../../context/SonglessContext.tsx';
import {
  BrandPulseIcon,
  NepaliMomoIcon,
  PartyIcon,
  RanksIcon,
  TodayIcon,
  UnlimitedIcon,
} from '../icons/SonglessIcons.tsx';

export function emitGameplayActive(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('songless:gameplay-active'));
  }
}

const GAME_ROUTES = new Set(['/', '/daily', '/unlimited', '/party']);

export function TopBar() {
  const { user, isAdmin, isHowToPlayOpen, isProfileOpen, setProfileOpen } = useSongless();
  const { pathname } = useLocation();
  const isGameRoute = GAME_ROUTES.has(pathname);

  const [barsHidden, setBarsHidden] = useState(false);
  const lastScrollYRef = useRef(0);
  const touchStartYRef = useRef<number | null>(null);

  // Reset visibility when switching routes
  useEffect(() => {
    setBarsHidden(false);
    lastScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
  }, [pathname]);

  // Keep chrome visible while modals are open
  useEffect(() => {
    if (isHowToPlayOpen || isProfileOpen) {
      setBarsHidden(false);
    }
  }, [isHowToPlayOpen, isProfileOpen]);

  useEffect(() => {
    if (!isGameRoute) {
      setBarsHidden(false);
      return;
    }

    lastScrollYRef.current = window.scrollY;

    const onGameplayActive = () => {
      if (!isHowToPlayOpen && !isProfileOpen) {
        setBarsHidden(true);
      }
    };

    const onScroll = () => {
      const currentY = window.scrollY;
      const delta = currentY - lastScrollYRef.current;

      if (currentY <= 8 && delta < 0) {
        setBarsHidden(false);
      } else if (delta > 6 && currentY > 24) {
        setBarsHidden(true);
      } else if (delta < -6) {
        setBarsHidden(false);
      }

      lastScrollYRef.current = currentY;
    };

    const onWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[role="listbox"]')) return;

      if (e.deltaY < -8) {
        setBarsHidden(false);
      } else if (e.deltaY > 10) {
        setBarsHidden(true);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[role="listbox"]')) {
        touchStartYRef.current = null;
        return;
      }
      touchStartYRef.current = e.touches[0]?.clientY ?? null;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchStartYRef.current === null) return;
      const currentY = e.touches[0]?.clientY;
      if (typeof currentY !== 'number') return;

      const delta = currentY - touchStartYRef.current;
      // Finger drags down (scrolling up for navbar/tabbar) -> reveal
      if (delta > 20) {
        setBarsHidden(false);
        touchStartYRef.current = currentY;
      } else if (delta < -20) {
        // Finger drags up (scrolling down into game) -> fade out
        setBarsHidden(true);
        touchStartYRef.current = currentY;
      }
    };

    const onTouchEnd = () => {
      touchStartYRef.current = null;
    };

    window.addEventListener('songless:gameplay-active', onGameplayActive);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('songless:gameplay-active', onGameplayActive);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [isGameRoute, isHowToPlayOpen, isProfileOpen]);

  const effectiveHidden = isGameRoute && barsHidden && !isHowToPlayOpen && !isProfileOpen;

  const dockItemClass = ({ isActive }: { isActive: boolean }) =>
    `min-h-[44px] sm:min-h-[40px] px-1 sm:px-3.5 py-1 sm:py-1.5 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 text-[10px] sm:text-xs leading-tight font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
      isActive
        ? 'bg-[#222923] text-[#EDF2EE]'
        : 'text-[#94A097] hover:text-[#EDF2EE] hover:bg-[#1B211C]'
    }`;

  return (
    <>
      <header
        aria-hidden={effectiveHidden}
        onFocus={() => setBarsHidden(false)}
        className={`sticky top-0 z-30 bg-[#0E120F] border-b border-[#222A24] transition-[opacity,transform] duration-300 ease-out ${
          effectiveHidden
            ? 'opacity-0 -translate-y-2 pointer-events-none'
            : 'opacity-100 translate-y-0 pointer-events-auto'
        }`}
      >
        <div className="max-w-4xl mx-auto px-3.5 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-3">
          <NavLink
            to="/"
            tabIndex={effectiveHidden ? -1 : undefined}
            className="flex items-center gap-2 text-lg sm:text-xl font-bold tracking-tight text-[#EDF2EE] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2AC769] rounded-lg"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <BrandPulseIcon className="w-5 h-5 sm:w-6 sm:h-6 text-[#2AC769] shrink-0" />
            <span>SonglessNP</span>
          </NavLink>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <NavLink
                to="/admin"
                tabIndex={effectiveHidden ? -1 : undefined}
                className={({ isActive }) =>
                  `min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 flex items-center border transition-colors ${
                    isActive
                      ? 'bg-[#2AC769] text-[#07110A] border-[#2AC769]'
                      : 'bg-[#151A16] hover:bg-[#1C221D] text-[#3CE07E] border-[#29322B]'
                  }`
                }
              >
                Studio
              </NavLink>
            )}
            <a
              href="https://buymemomo.com/venchy"
              target="_blank"
              rel="noopener noreferrer"
              tabIndex={effectiveHidden ? -1 : undefined}
              title="Support on BuyMeMomo"
              aria-label="Buy me a Nepali momo"
              className="min-h-[40px] min-w-[40px] p-2 rounded-full bg-[#151A16] hover:bg-[#1C221D] border border-[#29322B] flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2AC769]"
            >
              <NepaliMomoIcon className="w-5 h-5 shrink-0" />
            </a>

            <button
              type="button"
              tabIndex={effectiveHidden ? -1 : undefined}
              onClick={() => setProfileOpen(true)}
              aria-label={user ? `Profile: ${user.displayName}` : 'Sign In'}
              className="min-h-[40px] px-3 sm:px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 flex items-center gap-2 bg-[#151A16] hover:bg-[#1C221D] text-[#EDF2EE] border border-[#29322B] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2AC769]"
            >
              {user ? (
                <>
                  {user.photoUrl ? (
                    <img
                      src={user.photoUrl}
                      alt={user.displayName}
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <UserIcon className="w-4 h-4 text-[#3CE07E] shrink-0" />
                  )}
                  <span className="max-w-[80px] sm:max-w-[130px] truncate">
                    {user.displayName}
                  </span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4 text-[#3CE07E] shrink-0" />
                  <span>Sign In</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Floating Navigation Tabbar */}
      <nav
        aria-label="Primary navigation"
        aria-hidden={effectiveHidden}
        onFocus={() => setBarsHidden(false)}
        className={`fixed bottom-2.5 sm:bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100vw-20px)] max-w-[320px] sm:w-auto sm:max-w-none transition-[opacity,transform] duration-300 ease-out ${
          effectiveHidden
            ? 'opacity-0 translate-y-4 pointer-events-none'
            : 'opacity-100 translate-y-0 pointer-events-auto'
        }`}
      >
        <div className="bg-[#151A16]/95 backdrop-blur-xl border border-[#29322B] rounded-2xl p-1 sm:p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.65)] grid grid-cols-4 sm:flex items-center gap-0.5 sm:gap-1">
          <NavLink
            to="/"
            end
            tabIndex={effectiveHidden ? -1 : undefined}
            className={dockItemClass}
          >
            {({ isActive }) => (
              <>
                <TodayIcon
                  className={`w-[18px] h-[18px] sm:w-[17px] sm:h-[17px] shrink-0 ${
                    isActive ? 'text-[#3CE07E]' : ''
                  }`}
                />
                <span>Today</span>
              </>
            )}
          </NavLink>
          <NavLink
            to="/unlimited"
            tabIndex={effectiveHidden ? -1 : undefined}
            className={dockItemClass}
          >
            {({ isActive }) => (
              <>
                <UnlimitedIcon
                  className={`w-[18px] h-[18px] sm:w-[17px] sm:h-[17px] shrink-0 ${
                    isActive ? 'text-[#3CE07E]' : ''
                  }`}
                />
                <span>Unlimited</span>
              </>
            )}
          </NavLink>
          <NavLink
            to="/party"
            tabIndex={effectiveHidden ? -1 : undefined}
            className={dockItemClass}
          >
            {({ isActive }) => (
              <>
                <PartyIcon
                  className={`w-[18px] h-[18px] sm:w-[17px] sm:h-[17px] shrink-0 ${
                    isActive ? 'text-[#3CE07E]' : ''
                  }`}
                />
                <span>Party</span>
              </>
            )}
          </NavLink>
          <NavLink
            to="/leaderboard"
            tabIndex={effectiveHidden ? -1 : undefined}
            className={dockItemClass}
          >
            {({ isActive }) => (
              <>
                <RanksIcon
                  className={`w-[18px] h-[18px] sm:w-[17px] sm:h-[17px] shrink-0 ${
                    isActive ? 'text-[#3CE07E]' : ''
                  }`}
                />
                <span>Ranks</span>
              </>
            )}
          </NavLink>
        </div>
      </nav>
    </>
  );
}
