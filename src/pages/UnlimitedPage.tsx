import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { prewarmSongAudio } from '../components/game/AudioSnippetPlayer.tsx';
import { SonglessBoard } from '../components/game/SonglessBoard.tsx';
import { useSongless } from '../context/SonglessContext.tsx';
import {
  DIFFICULTY_CONFIGS,
  MAX_ATTEMPTS,
  type GameStatus,
  type GenreCategory,
  type GuessAttempt,
  type NepaliSong,
  type UnlimitedDifficulty,
} from '../types/songless.ts';
import { evaluateSmartInput, getPointsForAttempt } from '../utils/gameHelpers.ts';

const GENRES: GenreCategory[] = [
  'All',
  'Indie & Acoustic',
  'Rock & Folk',
  'Pop & Evergreen',
  'Hip-Hop & Rap',
];

const DIFFICULTIES: UnlimitedDifficulty[] = ['easy', 'medium', 'hard'];

export function UnlimitedPage() {
  const { catalog, stats, recordUnlimitedRound } = useSongless();
  const playedIdsRef = useRef<Set<string>>(new Set());

  const [genre, setGenre] = useState<GenreCategory>('All');
  const [difficulty, setDifficulty] = useState<UnlimitedDifficulty>('medium');
  const [currentSong, setCurrentSong] = useState<NepaliSong | null>(null);
  const [attempts, setAttempts] = useState<GuessAttempt[]>([]);
  const [status, setStatus] = useState<GameStatus>('playing');
  const [roundScore, setRoundScore] = useState(0);

  const [sessionScore, setSessionScore] = useState(0);
  const [sessionStreak, setSessionStreak] = useState(0);
  const [poolCycledNote, setPoolCycledNote] = useState(false);

  const diffConfig = DIFFICULTY_CONFIGS[difficulty];

  const genrePool = useMemo(() => {
    return genre === 'All'
      ? catalog
      : catalog.filter((s) => s.genre === genre);
  }, [catalog, genre]);

  const pickNonRepeatingSong = useCallback(
    (pool: NepaliSong[], previousId?: string): NepaliSong | null => {
      if (pool.length === 0) return null;

      let unplayed = pool.filter(
        (s) => !playedIdsRef.current.has(s.id) && s.id !== previousId,
      );

      if (unplayed.length === 0) {
        for (const s of pool) {
          playedIdsRef.current.delete(s.id);
        }
        unplayed =
          pool.length > 1 && previousId
            ? pool.filter((s) => s.id !== previousId)
            : pool;
        if (pool.length > 1) {
          setPoolCycledNote(true);
        }
      } else {
        setPoolCycledNote(false);
      }

      const chosen =
        unplayed[Math.floor(Math.random() * unplayed.length)] ?? null;
      if (chosen) {
        playedIdsRef.current.add(chosen.id);
      }
      return chosen;
    },
    [],
  );

  const startNextRound = useCallback(
    (pool: NepaliSong[], previousId?: string) => {
      const next = pickNonRepeatingSong(pool, previousId);
      setCurrentSong(next);
      setAttempts([]);
      setStatus('playing');
      setRoundScore(0);
    },
    [pickNonRepeatingSong],
  );

  useEffect(() => {
    if (!currentSong && genrePool.length > 0) {
      startNextRound(genrePool);
    }
  }, [currentSong, genrePool, startNextRound]);

  useEffect(() => {
    if (!currentSong) return;
    const maxSnippet = diffConfig.durationsSec[diffConfig.durationsSec.length - 1] ?? 15;
    prewarmSongAudio(currentSong, maxSnippet);
  }, [currentSong, diffConfig]);

  const handleGenreChange = (nextGenre: GenreCategory) => {
    setGenre(nextGenre);
    const nextPool =
      nextGenre === 'All'
        ? catalog
        : catalog.filter((s) => s.genre === nextGenre);
    startNextRound(nextPool, currentSong?.id);
  };

  const handleDifficultyChange = (nextDiff: UnlimitedDifficulty) => {
    if (nextDiff === difficulty) return;
    setDifficulty(nextDiff);
    if (status === 'playing' && attempts.length === 0) {
      return;
    }
    startNextRound(genrePool, currentSong?.id);
  };

  const finalizeRound = (won: boolean, attemptsUsed: number, earned: number) => {
    const nextRunScore = won ? sessionScore + earned : 0;
    const nextRunStreak = won ? sessionStreak + 1 : 0;
    setRoundScore(earned);
    setSessionScore(nextRunScore);
    setSessionStreak(nextRunStreak);
    void recordUnlimitedRound(won, attemptsUsed, nextRunScore, nextRunStreak);
  };

  const handleSubmitGuess = (
    rawInput: string,
    selectedSong?: NepaliSong | null,
  ) => {
    if (!currentSong || status !== 'playing') return;

    const evaluation = evaluateSmartInput(
      rawInput,
      currentSong,
      catalog,
      selectedSong,
    );
    const attemptIdx = attempts.length;
    const nextAttempts: GuessAttempt[] = [
      ...attempts,
      {
        type: 'guess',
        ...(evaluation.matchedSong
          ? {
              songId: evaluation.matchedSong.id,
              title: evaluation.matchedSong.title,
              artist: evaluation.matchedSong.artist,
            }
          : { rawInput: rawInput.trim().slice(0, 120) }),
        match: evaluation.match,
      },
    ];
    setAttempts(nextAttempts);

    if (evaluation.match === 'exact') {
      const earned = getPointsForAttempt(attemptIdx, diffConfig.pointsByStep);
      setStatus('won');
      finalizeRound(true, nextAttempts.length, earned);
    } else if (nextAttempts.length >= MAX_ATTEMPTS) {
      setStatus('lost');
      finalizeRound(false, nextAttempts.length, 0);
    }
  };

  const handleSkip = () => {
    if (!currentSong || status !== 'playing') return;
    const nextAttempts: GuessAttempt[] = [
      ...attempts,
      { type: 'skip', match: 'none' },
    ];
    setAttempts(nextAttempts);
    if (nextAttempts.length >= MAX_ATTEMPTS) {
      setStatus('lost');
      finalizeRound(false, nextAttempts.length, 0);
    }
  };

  const handleGiveUp = () => {
    if (!currentSong || status !== 'playing') return;
    const nextAttempts: GuessAttempt[] = [
      ...attempts,
      { type: 'skip', match: 'none' },
    ];
    setAttempts(nextAttempts);
    setStatus('lost');
    finalizeRound(false, nextAttempts.length, 0);
  };

  const playedCount = genrePool.filter((s) =>
    playedIdsRef.current.has(s.id),
  ).length;

  return (
    <main className="max-w-3xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-24 sm:pb-28 space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#222A24] pb-3.5 sm:pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#EDF2EE]">
            Unlimited Mode
          </h1>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#94A097]">
            <span className="font-mono tabular-nums text-[#3CE07E]">
              Run {sessionScore} pts
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Streak {sessionStreak}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              High Score {Math.max(stats.unlimitedBestScore, sessionScore)} pts
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Track {playedCount}/{genrePool.length}
            </span>
          </div>
        </div>
      </div>

      {/* Difficulty & Genre Controls */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
          <div
            role="radiogroup"
            aria-label="Difficulty"
            className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-[#151A16] border border-[#262F28] rounded-xl"
          >
            {DIFFICULTIES.map((d) => {
              const cfg = DIFFICULTY_CONFIGS[d];
              const active = difficulty === d;
              return (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => handleDifficultyChange(d)}
                  className={`min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2AC769] text-[#07110A] font-semibold'
                      : 'text-[#BAC6BD] hover:text-[#EDF2EE]'
                  }`}
                >
                  {cfg.label}
                </button>
              );
            })}
          </div>
          <span className="text-xs text-[#94A097]">{diffConfig.description}</span>
        </div>

        <div
          role="tablist"
          aria-label="Nepali music genre filter"
          className="-mx-3.5 px-3.5 sm:mx-0 sm:px-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
        >
          {GENRES.map((g) => {
            const active = g === genre;
            return (
              <button
                key={g}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleGenreChange(g)}
                className={`min-h-[42px] sm:min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'bg-[#EDF2EE] text-[#0A0D0B] font-semibold'
                    : 'bg-[#151A16] text-[#C8D3CA] border border-[#262F28] hover:bg-[#1C221D]'
                }`}
              >
                {g}
              </button>
            );
          })}
        </div>
      </div>

      {poolCycledNote && (
        <div className="text-xs text-[#94A097] bg-[#151A16] border border-[#262F28] rounded-xl px-3.5 py-2">
          You played every track in this category. Catalog reshuffled for fresh rounds.
        </div>
      )}

      {currentSong ? (
        <SonglessBoard
          song={currentSong}
          catalog={genrePool}
          attempts={attempts}
          status={status}
          scoreEarned={roundScore}
          mode="unlimited"
          durations={diffConfig.durationsSec}
          pointsByStep={diffConfig.pointsByStep}
          difficultyLabel={diffConfig.label}
          onSubmitGuess={handleSubmitGuess}
          onSkip={handleSkip}
          onGiveUp={handleGiveUp}
          onNextSong={() => startNextRound(genrePool, currentSong.id)}
        />
      ) : (
        <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-8 text-center text-sm text-[#94A097]">
          No tracks found in this genre.
        </div>
      )}
    </main>
  );
}
