import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DailyFinalResultsCard } from '../components/game/DailyFinalResultsCard.tsx';
import { SonglessBoard } from '../components/game/SonglessBoard.tsx';
import {
  PartyIcon,
  RanksIcon,
  UnlimitedIcon,
} from '../components/icons/SonglessIcons.tsx';
import { useSongless } from '../context/SonglessContext.tsx';
import {
  DAILY_DURATIONS_SEC,
  DAILY_POINTS_BY_STEP,
  DAILY_SONG_COUNT,
} from '../types/songless.ts';

export function HomePage() {
  const {
    catalog,
    catalogLoading,
    dailyDateKey,
    dailySongs,
    dailyRoundIndex,
    dailyRounds,
    dailyTotalScore,
    dailyCompleted,
    dailyShowFinalResults,
    setDailyShowFinalResults,
    selectDailyRound,
    stats,
    setHowToPlayOpen,
    submitDailyGuess,
    skipDailyAttempt,
    giveUpDailyRound,
    advanceDailyRound,
  } = useSongless();

  const activeSong = dailySongs[dailyRoundIndex] ?? null;
  const activeRound = dailyRounds[dailyRoundIndex] ?? null;

  return (
    <main className="max-w-3xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-24 sm:pb-28 space-y-7 sm:space-y-8">
      <section aria-labelledby="daily-challenge-heading" className="space-y-4 sm:space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#222A24] pb-3.5 sm:pb-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2.5">
              <h1
                id="daily-challenge-heading"
                className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#EDF2EE]"
              >
                Today&apos;s Challenge
              </h1>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold tracking-wide uppercase bg-[#2AC769]/15 text-[#3CE07E] border border-[#2AC769]/35">
                Hard Mode · 0.5s
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#94A097]">
              <span>5 Nepali Songs</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#3CE07E]">Starts at 0.5s</span>
              {dailyDateKey && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{dailyDateKey}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#3CE07E]">
                {dailyTotalScore}/500 pts
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Streak {stats.currentStreak}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setHowToPlayOpen(true)}
            className="min-h-[36px] flex items-center text-xs font-medium text-[#94A097] hover:text-[#3CE07E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            How to Play
          </button>
        </div>

        {/* 5-Song Progress Bar */}
        {dailySongs.length === DAILY_SONG_COUNT && (
          <div className="flex items-center justify-between gap-2">
            <div className="grid grid-cols-5 gap-1.5 flex-1">
              {dailyRounds.map((round, idx) => {
                const isCurrent = !dailyShowFinalResults && idx === dailyRoundIndex;
                let style =
                  'bg-[#151A16] border-[#252E27] text-[#727F75]';
                if (round.status === 'won') {
                  style =
                    'bg-[#2AC769]/12 border-[#2AC769]/45 text-[#3CE07E]';
                } else if (round.status === 'lost') {
                  style = 'bg-rose-500/12 border-rose-500/35 text-rose-300';
                }
                if (isCurrent) {
                  style += ' ring-1 ring-[#2AC769] text-[#EDF2EE]';
                }

                const canSwitch =
                  round.status !== 'playing' || idx === dailyRoundIndex;

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!canSwitch}
                    onClick={() => selectDailyRound(idx)}
                    className={`min-h-[44px] sm:min-h-[38px] px-1.5 sm:px-2 rounded-xl border text-xs font-mono tabular-nums flex items-center justify-center gap-1 transition-colors ${style} ${
                      canSwitch ? 'cursor-pointer' : 'cursor-default opacity-70'
                    }`}
                  >
                    <span>#{idx + 1}</span>
                    {round.status !== 'playing' && (
                      <span className="hidden sm:inline text-[10px]">
                        · {round.score}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {dailyCompleted && !dailyShowFinalResults && (
              <button
                type="button"
                onClick={() => setDailyShowFinalResults(true)}
                className="min-h-[44px] sm:min-h-[38px] px-3.5 rounded-xl bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Summary
              </button>
            )}
          </div>
        )}

        {catalogLoading && dailySongs.length === 0 ? (
          <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-8 text-center text-sm text-[#94A097]">
            Loading today&apos;s 5 Nepali tracks...
          </div>
        ) : dailyShowFinalResults && dailySongs.length === DAILY_SONG_COUNT ? (
          <DailyFinalResultsCard
            dateKey={dailyDateKey}
            songs={dailySongs}
            rounds={dailyRounds}
            totalScore={dailyTotalScore}
            streak={stats.currentStreak}
            onReviewRound={(idx) => selectDailyRound(idx)}
          />
        ) : activeSong && activeRound ? (
          <SonglessBoard
            song={activeSong}
            catalog={catalog}
            attempts={activeRound.attempts}
            status={activeRound.status}
            scoreEarned={activeRound.score}
            mode="daily"
            durations={DAILY_DURATIONS_SEC}
            pointsByStep={DAILY_POINTS_BY_STEP}
            dailyRoundNumber={dailyRoundIndex + 1}
            dailyTotalRounds={DAILY_SONG_COUNT}
            onSubmitGuess={(raw, sel) => void submitDailyGuess(raw, sel)}
            onSkip={() => void skipDailyAttempt()}
            onGiveUp={() => void giveUpDailyRound()}
            onNextSong={advanceDailyRound}
          />
        ) : (
          <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-8 text-center text-sm text-[#94A097]">
            Catalog unavailable right now.
          </div>
        )}
      </section>

      {/* Clean Secondary Modes Strip */}
      <section
        aria-label="Other game modes"
        className="pt-4 border-t border-[#222A24] grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3"
      >
        <Link
          to="/unlimited"
          className="group min-h-[56px] bg-[#151A16] hover:bg-[#1B211C] border border-[#262F28] rounded-xl p-3.5 sm:p-4 flex items-center justify-between gap-3 transition-colors duration-150"
        >
          <div className="flex items-center gap-3 min-w-0">
            <UnlimitedIcon className="w-5 h-5 text-[#2AC769] shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#EDF2EE]">Unlimited</div>
              <div className="text-xs text-[#94A097] truncate">
                Easy, Medium &amp; Hard
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#727F75] group-hover:text-[#EDF2EE] transition-colors shrink-0" />
        </Link>

        <Link
          to="/party"
          className="group min-h-[56px] bg-[#151A16] hover:bg-[#1B211C] border border-[#262F28] rounded-xl p-3.5 sm:p-4 flex items-center justify-between gap-3 transition-colors duration-150"
        >
          <div className="flex items-center gap-3 min-w-0">
            <PartyIcon className="w-5 h-5 text-[#2AC769] shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#EDF2EE]">Party Mode</div>
              <div className="text-xs text-[#94A097] truncate">
                Up to 10 players live
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#727F75] group-hover:text-[#EDF2EE] transition-colors shrink-0" />
        </Link>

        <Link
          to="/leaderboard"
          className="group min-h-[56px] bg-[#151A16] hover:bg-[#1B211C] border border-[#262F28] rounded-xl p-3.5 sm:p-4 flex items-center justify-between gap-3 transition-colors duration-150"
        >
          <div className="flex items-center gap-3 min-w-0">
            <RanksIcon className="w-5 h-5 text-[#2AC769] shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#EDF2EE]">Leaderboard</div>
              <div className="text-xs text-[#94A097] truncate">
                Daily points &amp; streaks
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#727F75] group-hover:text-[#EDF2EE] transition-colors shrink-0" />
        </Link>
      </section>
    </main>
  );
}
