import { RefreshCw, User as UserIcon } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { RanksIcon } from '../components/icons/SonglessIcons.tsx';
import { useSongless } from '../context/SonglessContext.tsx';
import { backend } from '../services/backend/index.ts';
import type { LeaderboardEntry } from '../types/songless.ts';

export function LeaderboardPage() {
  const { user, setProfileOpen } = useSongless();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await backend.leaderboard.getTopLeaderboard(50);
      setEntries(rows);
    } catch {
      setError('Unable to load leaderboard right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  return (
    <main className="max-w-4xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-24 sm:pb-28 space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#222A24] pb-3.5 sm:pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#EDF2EE]">
            Leaderboard
          </h1>
          <p className="text-xs sm:text-sm text-[#94A097]">
            Top SonglessNP daily points, best 5-song scores, and streaks.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadBoard()}
          className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium bg-[#151A16] hover:bg-[#1C221D] text-[#EDF2EE] border border-[#273029] flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {!user && (
        <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-[#C8D3CA]">
            Sign in with Google to save your daily points and streak to the rankings.
          </div>
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] whitespace-nowrap cursor-pointer"
          >
            Sign In
          </button>
        </div>
      )}

      {error ? (
        <div className="bg-[#151A16] border border-rose-500/30 rounded-xl p-6 text-sm text-rose-300">
          {error}
        </div>
      ) : loading ? (
        <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-8 text-center text-sm text-[#94A097]">
          Loading rankings...
        </div>
      ) : entries.length === 0 ? (
        <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-8 text-center space-y-2">
          <RanksIcon className="w-6 h-6 text-[#727F75] mx-auto" />
          <div className="text-sm font-medium text-[#EDF2EE]">
            No ranked players yet
          </div>
          <p className="text-xs text-[#94A097]">
            Complete Today&apos;s Challenge while signed in to claim the first spot.
          </p>
        </div>
      ) : (
        <div className="bg-[#151A16] border border-[#262F28] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#242D26] text-xs font-medium text-[#94A097]">
                  <th className="py-3 px-3 sm:px-4 w-10 sm:w-14">#</th>
                  <th className="py-3 px-2 sm:px-4">Player</th>
                  <th className="py-3 px-3 sm:px-4 text-right">Pts</th>
                  <th className="py-3 px-3 sm:px-4 text-right hidden xs:table-cell sm:table-cell">Best</th>
                  <th className="py-3 px-3 sm:px-4 text-right">Streak</th>
                  <th className="py-3 px-4 text-right hidden md:table-cell">Won</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#202721] text-sm">
                {entries.map((entry, idx) => {
                  const isMe = user?.uid === entry.uid;
                  return (
                    <tr
                      key={entry.uid}
                      className={
                        isMe ? 'bg-[#2AC769]/10' : 'hover:bg-[#1C221D]/70'
                      }
                    >
                      <td className="py-3 px-3 sm:px-4 font-mono tabular-nums text-xs text-[#94A097]">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-2 sm:px-4 max-w-[140px] sm:max-w-none">
                        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                          {entry.photoUrl ? (
                            <img
                              src={entry.photoUrl}
                              alt={entry.displayName}
                              referrerPolicy="no-referrer"
                              className="w-6 h-6 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <div className="w-6 h-6 rounded-full bg-[#1C221D] flex items-center justify-center shrink-0">
                              <UserIcon className="w-3.5 h-3.5 text-[#94A097]" />
                            </div>
                          )}
                          <span className="font-medium text-[#EDF2EE] truncate">
                            {entry.displayName}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 sm:px-4 text-right font-mono tabular-nums font-semibold text-[#EDF2EE]">
                        {entry.totalDailyPoints}
                      </td>
                      <td className="py-3 px-3 sm:px-4 text-right font-mono tabular-nums text-[#C8D3CA] hidden xs:table-cell sm:table-cell">
                        {entry.dailyBestScore}/500
                      </td>
                      <td className="py-3 px-3 sm:px-4 text-right font-mono tabular-nums text-[#3CE07E]">
                        {entry.currentStreak}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#94A097] hidden md:table-cell">
                        {entry.gamesWon}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </main>
  );
}
