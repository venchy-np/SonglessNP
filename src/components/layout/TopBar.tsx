import { LogIn, User as UserIcon } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useSongless } from '../../context/SonglessContext.tsx';
import {
  BrandPulseIcon,
  NepaliMomoIcon,
  PartyIcon,
  RanksIcon,
  TodayIcon,
  UnlimitedIcon,
} from '../icons/SonglessIcons.tsx';

export function TopBar() {
  const { user, isAdmin, setProfileOpen } = useSongless();

  const dockItemClass = ({ isActive }: { isActive: boolean }) =>
    `min-h-[44px] sm:min-h-[40px] px-1 sm:px-3.5 py-1 sm:py-1.5 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 text-[10px] sm:text-xs leading-tight font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
      isActive
        ? 'bg-[#222923] text-[#EDF2EE]'
        : 'text-[#94A097] hover:text-[#EDF2EE] hover:bg-[#1B211C]'
    }`;

  return (
    <>
      <header className="sticky top-0 z-30 bg-[#0E120F]/90 backdrop-blur-md border-b border-[#222A24]">
        <div className="max-w-4xl mx-auto px-3.5 sm:px-6 h-12 sm:h-14 flex items-center justify-between gap-3">
          <NavLink
            to="/"
            className="flex items-center gap-2 text-base sm:text-lg font-bold tracking-tight text-[#EDF2EE] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2AC769] rounded-lg"
          >
            <BrandPulseIcon className="w-5 h-5 sm:w-6 sm:h-6 text-[#2AC769] shrink-0" />
            <span>SonglessNP</span>
          </NavLink>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 flex items-center border transition-colors ${
                    isActive
                      ? 'bg-[#2AC769] text-[#07110A] border-[#2AC769]'
                      : 'bg-[#151A16] hover:bg-[#1C221D] text-[#3CE07E] border-[#2AC769]/35'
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
              title="Support on BuyMeMomo"
              aria-label="Buy me a Nepali momo"
              className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] p-2 rounded-xl bg-[#151A16] hover:bg-[#1C221D] border border-[#273029] flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2AC769]"
            >
              <NepaliMomoIcon className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
            </a>

            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              aria-label={user ? `Profile: ${user.displayName}` : 'Sign In'}
              className="min-h-[44px] sm:min-h-[40px] px-3 sm:px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 flex items-center gap-2 bg-[#151A16] hover:bg-[#1C221D] text-[#EDF2EE] border border-[#273029] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2AC769]"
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
        className="fixed bottom-2.5 sm:bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100vw-20px)] max-w-[320px] sm:w-auto sm:max-w-none"
      >
        <div className="bg-[#151A16]/95 backdrop-blur-xl border border-[#29322B] rounded-2xl p-1 sm:p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.65)] grid grid-cols-4 sm:flex items-center gap-0.5 sm:gap-1">
          <NavLink to="/" end className={dockItemClass}>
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
          <NavLink to="/unlimited" className={dockItemClass}>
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
          <NavLink to="/party" className={dockItemClass}>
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
          <NavLink to="/leaderboard" className={dockItemClass}>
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
